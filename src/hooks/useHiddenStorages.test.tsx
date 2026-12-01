import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// Fake database that really keeps rows, and returns only the logged-in user's (like the real rule).
const db = vi.hoisted(() => ({ user: 'ana', rows: [] as { user_id: string; storage_id: string }[] }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { storageKey: 'login', getSession: async () => ({ data: { session: {} }, error: null }) },
    from: () => ({
      select: async () => ({ data: db.rows.filter(r => r.user_id === db.user), error: null }),
      upsert: async (r: { user_id: string; storage_id: string }) => { db.rows.push(r); return { error: null, status: 201 }; },
      delete: () => ({ eq: (_: string, u: string) => ({ eq: async (_c: string, s: string) => {
        db.rows = db.rows.filter(r => r.user_id !== u || r.storage_id !== s);
        return { error: null, status: 204 };
      } }) }),
    }),
  },
}));

import { queryClient } from '@/data/sync';
import { useHiddenStorages } from './useHiddenStorages';

const ID = '11111111-1111-4111-8111-111111111111';

// Newer Node versions replace jsdom's localStorage with one that is not available; use a plain one.
const method = (value: unknown) => ({ value, enumerable: false });
const storage: Record<string, string> = Object.create({}, {
  getItem: method((k: string) => storage[k] ?? null),
  setItem: method((k: string, v: string) => { storage[k] = v; }),
  removeItem: method((k: string) => { delete storage[k]; }),
  clear: method(() => Object.keys(storage).forEach(k => delete storage[k])),
});
vi.stubGlobal('localStorage', storage);

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const open = () => renderHook(() => useHiddenStorages(), { wrapper });
const login = (id: string) => { db.user = id; localStorage.setItem('login', JSON.stringify({ user: { id } })); };

beforeEach(() => { queryClient.clear(); localStorage.clear(); db.rows = []; login('ana'); });

describe('hidden storages', () => {
  it('stay hidden after the device cache is gone (new session or another device)', async () => {
    const first = open();
    act(() => first.result.current.toggle(ID));
    await waitFor(() => expect(db.rows).toHaveLength(1));
    first.unmount();
    queryClient.clear();
    localStorage.clear();
    login('ana');
    const second = open();
    await waitFor(() => expect(second.result.current.hidden.has(ID)).toBe(true));
    act(() => second.result.current.toggle(ID));
    await waitFor(() => expect(db.rows).toHaveLength(0));
    second.unmount();
  });

  it('do not apply to another user on the same device', async () => {
    db.rows = [{ user_id: 'ana', storage_id: ID }];
    const ana = open();
    await waitFor(() => expect(ana.result.current.hidden.has(ID)).toBe(true));
    ana.unmount();
    login('bor');
    const bor = open(); // cache still holds Ana's rows
    expect(bor.result.current.hidden.size).toBe(0);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(bor.result.current.hidden.size).toBe(0);
    bor.unmount();
  });

  it('takes over what was hidden on this device before', async () => {
    localStorage.setItem('nabavni-hidden-st-hrana', JSON.stringify([ID, '_other']));
    const h = open();
    await waitFor(() => expect(db.rows).toEqual([{ user_id: 'ana', storage_id: ID }]));
    expect(localStorage.getItem('nabavni-hidden-st-hrana')).toBeNull();
    h.unmount();
  });
});
