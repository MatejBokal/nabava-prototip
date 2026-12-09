/** Inventory: shelf positions and packs, the shared count per storage, and saved inventories. */
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { parseLines, type Count, type SavedInventory, type Shelf } from '@/lib/inventory';
import { defineMutation } from './sync';
import { check, ensureSession } from './errors';

export const shelfKey = ['article_shelf'] as const;
export const countsKey = ['inventory_counts'] as const;
export const historyKey = ['inventories'] as const;

/** How many saved inventories are loaded (newest first). */
const HISTORY_LIMIT = 300;

export async function fetchShelf(): Promise<Shelf[]> {
  const { data, error } = await supabase.from('article_shelf').select('*');
  if (error) throw new Error(error.message);
  return (data ?? []).map(r => ({
    articleId: r.article_id, position: r.position, packName: r.pack_name,
    packSize: r.pack_size === null ? null : Number(r.pack_size),
  }));
}

export async function fetchCounts(): Promise<Count[]> {
  const { data, error } = await supabase.from('inventory_counts').select('storage_id, article_id, quantity');
  if (error) throw new Error(error.message);
  return (data ?? []).map(r => ({ storageId: r.storage_id, articleId: r.article_id, quantity: Number(r.quantity) }));
}

export async function fetchHistory(): Promise<SavedInventory[]> {
  const { data, error } = await supabase.from('inventories').select('*')
    .order('created_at', { ascending: false }).limit(HISTORY_LIMIT);
  if (error) throw new Error(error.message);
  return (data ?? []).map(r => ({
    id: r.id, organizationId: r.organization_id, storageId: r.storage_id, storageName: r.storage_name,
    category: r.category, createdAt: r.created_at, createdByEmail: r.created_by_email, lines: parseLines(r.lines),
  }));
}

const org = (organizationId: string | null | undefined) => (organizationId ? { organization_id: organizationId } : {});
const sameCount = (a: { storageId: string; articleId: string }, b: { storageId: string; articleId: string }) =>
  a.storageId === b.storageId && a.articleId === b.articleId;

export const saveShelf = defineMutation<Shelf & { organizationId?: string | null }>({
  name: 'inventory.saveShelf',
  run: async s => {
    await ensureSession();
    check(await supabase.from('article_shelf').upsert({
      article_id: s.articleId, position: s.position.trim(), pack_name: s.packName.trim(),
      pack_size: s.packSize, updated_at: new Date().toISOString(), ...org(s.organizationId),
    }));
  },
  apply: [{
    key: shelfKey,
    fn: (list: Shelf[], s) => {
      const row: Shelf = { articleId: s.articleId, position: s.position, packName: s.packName, packSize: s.packSize };
      return list.some(x => x.articleId === s.articleId) ? list.map(x => (x.articleId === s.articleId ? row : x)) : [...list, row];
    },
  }],
});

/** Sets (or, with null, removes) one counted quantity in the storage's shared list. */
export const setCount = defineMutation<{ storageId: string; articleId: string; quantity: number | null; organizationId?: string | null }>({
  name: 'inventory.setCount',
  run: async c => {
    await ensureSession();
    if (c.quantity === null) {
      check(await supabase.from('inventory_counts').delete().eq('storage_id', c.storageId).eq('article_id', c.articleId));
    } else {
      check(await supabase.from('inventory_counts').upsert({
        storage_id: c.storageId, article_id: c.articleId, quantity: c.quantity,
        updated_at: new Date().toISOString(), ...org(c.organizationId),
      }));
    }
  },
  apply: [{
    key: countsKey,
    fn: (list: Count[], c) => {
      const rest = list.filter(x => !sameCount(x, c));
      return c.quantity === null ? rest : [...rest, { storageId: c.storageId, articleId: c.articleId, quantity: c.quantity }];
    },
  }],
});

/**
 * "Nova inventura": saves the storage's current count to the history (when anything was
 * counted) and clears the list. The saved inventory gets its id on the device, so a retry
 * never saves it twice.
 */
export const finishInventory = defineMutation<{ inventory: SavedInventory; storageId: string }>({
  name: 'inventory.finish',
  run: async ({ inventory: i, storageId }) => {
    await ensureSession();
    if (i.lines.some(l => l.quantity !== null)) {
      check(await supabase.from('inventories').upsert({
        id: i.id, storage_id: i.storageId, storage_name: i.storageName, category: i.category,
        created_at: i.createdAt, created_by_email: i.createdByEmail, lines: i.lines as unknown as Json,
        ...org(i.organizationId),
      }, { onConflict: 'id', ignoreDuplicates: true }));
    }
    check(await supabase.from('inventory_counts').delete().eq('storage_id', storageId));
  },
  apply: [
    { key: countsKey, fn: (list: Count[], { storageId }) => list.filter(x => x.storageId !== storageId) },
    {
      key: historyKey,
      fn: (list: SavedInventory[], { inventory }) =>
        !inventory.lines.some(l => l.quantity !== null) || list.some(x => x.id === inventory.id) ? list : [inventory, ...list],
    },
  ],
});

export const deleteInventory = defineMutation<{ id: string }>({
  name: 'inventory.delete',
  run: async ({ id }) => {
    await ensureSession();
    check(await supabase.from('inventories').delete().eq('id', id));
  },
  apply: [{ key: historyKey, fn: (list: SavedInventory[], { id }) => list.filter(x => x.id !== id) }],
});
