import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Article, StorageTypeEntry } from '@/types/nabavni';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const parts: string[] = [table];
    const b: Record<string, unknown> = {};
    for (const name of ['update', 'eq', 'ilike']) b[name] = (...args: unknown[]) => { parts.push(`${name}:${JSON.stringify(args)}`); return b; };
    b.then = (ok: (v: unknown) => unknown) => { calls.push(parts.join(' ')); return Promise.resolve({ error: null, status: 204 }).then(ok); };
    return b;
  };
  return { supabase: { from: builder, auth: { getSession: async () => ({ data: { session: {} }, error: null }) } } };
});

import { queryClient } from './sync';
import { renameStorageType } from './mutations';
import { keys } from './tables';

const art = (id: string, storageType: string, category = 'hrana') => ({ id, storageType, category }) as Article;
beforeEach(() => {
  calls.length = 0;
  queryClient.clear();
  queryClient.setQueryData<StorageTypeEntry[]>(keys.storageTypes, [{ id: 's', category: 'hrana', name: 'Suho', colorHue: 1, sortOrder: 0 }]);
  queryClient.setQueryData<Article[]>(keys.articles, [art('a', 'suho'), art('b', 'Hlajeno'), art('c', 'Suho', 'pijaca')]);
});

describe('renaming a storage', () => {
  it('keeps its articles in it', async () => {
    renameStorageType({ id: 's', name: 'Suha_roba', oldName: 'Suho', category: 'hrana' });
    const list = queryClient.getQueryData<Article[]>(keys.articles)!;
    expect(list.map(a => a.storageType)).toEqual(['Suha_roba', 'Hlajeno', 'Suho']);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toBe('articles update:[{"storage_type":"Suha_roba"}] eq:["category","hrana"] ilike:["storage_type","Suho"]');
  });
  it('treats % and _ in the old name literally', async () => {
    renameStorageType({ id: 's', name: 'X', oldName: '100%_suho', category: 'hrana' });
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toContain(`ilike:${JSON.stringify(['storage_type', String.raw`100\%\_suho`])}`);
  });
  it('a change queued by an older version only renames the storage', async () => {
    renameStorageType({ id: 's', name: 'X' });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(queryClient.getQueryData<Article[]>(keys.articles)![0].storageType).toBe('suho');
  });
});
