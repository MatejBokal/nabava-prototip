import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { onlineManager, dehydrate, hydrate } from '@tanstack/react-query';
import type { OrderEntry } from '@/types/nabavni';

// --- fake Supabase: records writes; `net.up = false` makes every request fail like no signal ---
const net = vi.hoisted(() => ({ up: true, status: 200, calls: [] as string[] }));
vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    let op = '';
    const b: Record<string, unknown> = {};
    for (const name of ['upsert', 'update', 'delete', 'insert', 'select', 'order', 'eq', 'neq', 'in']) {
      b[name] = (...args: unknown[]) => {
        if (!op) op = `${table}.${name}:${JSON.stringify(args[0] ?? '')}`;
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => unknown) => {
      if (!net.up) return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }).then(resolve);
      net.calls.push(op);
      if (net.status >= 400) return Promise.resolve({ data: null, error: { message: 'rejected', code: '23503' }, status: net.status }).then(resolve);
      return Promise.resolve({ data: [], error: null, status: net.status }).then(resolve);
    };
    return b;
  };
  return {
    supabase: {
      from: builder,
      auth: { getSession: async () => ({ data: { session: { access_token: 'x' } }, error: null }) },
    },
  };
});

import { queryClient, withPending, resumePendingWrites, persistOptions, pendingWriteCount } from './sync';
import { saveOrder, removeOrder, clearOrders, clearOrdersFor, chunks, upsertOrder, reorderList } from './mutations';
import { keys } from './tables';
import { isTransientStatus } from './errors';
import { changesLabel } from '@/lib/changesLabel';

const order = (articleId: string, qty: number): OrderEntry => ({ articleId, currentStock: 1, manualOrderQty: qty });
const orders = () => queryClient.getQueryData<OrderEntry[]>(keys.orders);
const settle = () => new Promise(r => setTimeout(r, 0));

// The app mounts the client (via its provider); that is what resumes changes when back online.
beforeAll(() => queryClient.mount());
beforeEach(() => {
  queryClient.clear();
  net.up = true;
  net.status = 200;
  net.calls = [];
  onlineManager.setOnline(true);
  queryClient.setQueryData(keys.orders, [order('a', 1)]);
});
afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('offline queue', () => {
  it('shows changes at once and saves them in order once the signal is back', async () => {
    onlineManager.setOnline(false);
    await saveOrder(order('a', 5));
    await saveOrder(order('b', 2));
    await removeOrder({ articleId: 'a' });

    expect(orders()).toEqual([order('b', 2)]);
    await settle();
    expect(net.calls).toEqual([]);
    expect(pendingWriteCount()).toBe(3);

    onlineManager.setOnline(true);
    await vi.waitFor(() => expect(pendingWriteCount()).toBe(0));
    expect(net.calls).toEqual([
      'user_orders.upsert:{"article_id":"a","current_stock":1,"manual_order_qty":5}',
      'user_orders.upsert:{"article_id":"b","current_stock":1,"manual_order_qty":2}',
      'user_orders.delete:""',
    ]);
  });

  it('keeps retrying on a bad connection (phone says online, requests fail)', async () => {
    vi.useFakeTimers();
    net.up = false;
    await saveOrder(order('a', 7));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pendingWriteCount()).toBe(1);
    expect(orders()).toEqual([order('a', 7)]);

    net.up = true;
    await vi.advanceTimersByTimeAsync(31_000);
    expect(pendingWriteCount()).toBe(0);
    expect(net.calls).toHaveLength(1);
  });

  it('gives up on a change the database really rejects, so the queue does not get stuck', async () => {
    vi.useFakeTimers();
    net.status = 409;
    await saveOrder(order('a', 3));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(pendingWriteCount()).toBe(0);
    expect(net.calls).toHaveLength(3); // first try + 2 retries
  });

  it('re-applies unsaved changes on top of freshly loaded data', async () => {
    onlineManager.setOnline(false);
    await saveOrder(order('a', 9));
    await clearOrders({});
    await saveOrder(order('c', 4));
    const load = withPending(keys.orders, async () => [order('a', 1), order('b', 1)]);
    expect(await load()).toEqual([order('c', 4)]);
  });

  it('"Nova nabava" clears only the given articles of the user\'s own entries', async () => {
    queryClient.setQueryData(keys.orders, [order('a', 1), order('b', 2), order('c', 3)]);
    await clearOrdersFor({ articleIds: ['a', 'c'] });
    expect(orders()).toEqual([order('b', 2)]);
    await vi.waitFor(() => expect(net.calls).toEqual(['user_orders.delete:""']));
  });

  it('clears a long list in several requests', () => {
    expect(chunks(Array.from({ length: 250 }, (_, i) => i)).map(c => c.length)).toEqual([100, 100, 50]);
  });

  it('survives a restart: queued changes are stored and resume after restore', async () => {
    onlineManager.setOnline(false);
    await saveOrder(order('z', 8));
    const stored = JSON.parse(JSON.stringify(dehydrate(queryClient, persistOptions.dehydrateOptions)));
    expect(stored.mutations).toHaveLength(1);

    // "Restart": empty the cache, restore what was stored, then come back online.
    queryClient.clear();
    hydrate(queryClient, stored);
    expect(orders()).toEqual([order('a', 1), order('z', 8)]); // shown as it was before the restart
    expect(pendingWriteCount()).toBe(1);
    onlineManager.setOnline(true);
    resumePendingWrites();
    await vi.waitFor(() => expect(pendingWriteCount()).toBe(0));
    expect(net.calls).toEqual(['user_orders.upsert:{"article_id":"z","current_stock":1,"manual_order_qty":8}']);
  });

  it('restored changes resume even if they were mid-retry (not paused) when stored', async () => {
    vi.useFakeTimers();
    net.up = false;
    await saveOrder(order('q', 2));
    await vi.advanceTimersByTimeAsync(5_000);
    const stored = JSON.parse(JSON.stringify(dehydrate(queryClient, persistOptions.dehydrateOptions)));
    expect(stored.mutations[0].state.isPaused).toBe(false);
    vi.useRealTimers();

    queryClient.clear();
    net.up = true;
    hydrate(queryClient, stored);
    resumePendingWrites();
    await vi.waitFor(() => expect(pendingWriteCount()).toBe(0));
    expect(net.calls).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('apply functions are repeatable', () => {
    const once = upsertOrder([order('a', 1)], order('a', 2));
    expect(upsertOrder(once, order('a', 2))).toEqual(once);
    const list = [{ id: 'x', sortOrder: 0 }, { id: 'y', sortOrder: 1 }, { id: 'z', sortOrder: 2 }];
    const r = reorderList(list, ['z', 'x']);
    expect(r.map(i => i.id)).toEqual(['z', 'x', 'y']);
    expect(reorderList(r, ['z', 'x'])).toEqual(r);
  });

  it('tells transient failures from real rejections', () => {
    expect(isTransientStatus(0, 'TypeError: Failed to fetch')).toBe(true);
    expect(isTransientStatus(503)).toBe(true);
    expect(isTransientStatus(401)).toBe(true);
    expect(isTransientStatus(409, 'duplicate key')).toBe(false);
    expect(isTransientStatus(400, 'invalid input')).toBe(false);
  });

  it('Slovenian plural for waiting changes', () => {
    expect(changesLabel(1)).toBe('1 sprememba čaka');
    expect(changesLabel(2)).toBe('2 spremembi čakata');
    expect(changesLabel(4)).toBe('4 spremembe čakajo');
    expect(changesLabel(5)).toBe('5 sprememb čaka');
    expect(changesLabel(101)).toBe('101 sprememba čaka');
  });
});
