/**
 * Every kind of change the app makes to the database, as offline mutations (see sync.ts).
 * Each one says how to write it (`run`) and how it looks on screen until saved (`apply`).
 * `apply` functions must be repeatable: they may run again on top of data that already
 * contains the change. New rows get their id on the device, so retrying never duplicates them.
 */
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import type { Supplier, Article, OrderEntry, EmailTemplate, StorageTypeEntry } from '@/types/nabavni';
import type { RecipeLine } from '@/lib/recipes';
import type { SalesRecipe, Packaging } from '@/lib/salesImport';
import { defineMutation } from './sync';
import { check, ensureSession } from './errors';
import { keys, type RecipesData, type SalesRecipesData } from './tables';

const ALL_ROWS = '00000000-0000-0000-0000-000000000000';

// --- list helpers (pure) -------------------------------------------------------------------------

export function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? { ...x, ...item } : x)) : [...list, item];
}
export function patchById<T extends { id: string }>(list: T[], id: string, patch: Partial<T>): T[] {
  return list.map(x => (x.id === id ? { ...x, ...patch } : x));
}
export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter(x => x.id !== id);
}
/** Puts `orderedIds` first, in that order, with their sortOrder set; the rest keep their place after. */
export function reorderList<T extends { id: string; sortOrder: number }>(list: T[], orderedIds: string[]): T[] {
  const map = new Map(list.map(x => [x.id, x]));
  const ordered = orderedIds.flatMap((id, i) => {
    const x = map.get(id);
    return x ? [{ ...x, sortOrder: i }] : [];
  });
  const ids = new Set(orderedIds);
  return [...ordered, ...list.filter(x => !ids.has(x.id))];
}

type WriteResult = Parameters<typeof check>[0];

async function write(fn: () => PromiseLike<WriteResult>) {
  await ensureSession();
  check(await fn());
}
async function writeAll(fns: (() => PromiseLike<WriteResult>)[]) {
  await ensureSession();
  const results = await Promise.all(fns.map(f => f()));
  results.forEach(check);
}

// --- suppliers ---------------------------------------------------------------------------------

function supplierRow(s: Partial<Supplier>) {
  const row: TablesUpdate<'suppliers'> = {};
  if (s.id !== undefined) row.id = s.id;
  if (s.name !== undefined) row.name = s.name;
  if (s.email !== undefined) row.email = s.email;
  if (s.phone !== undefined) row.phone = s.phone;
  if (s.contactMethod !== undefined) row.contact_method = s.contactMethod;
  if (s.sortOrder !== undefined) row.sort_order = s.sortOrder;
  if (s.category !== undefined) row.category = s.category;
  return row;
}

export const addSupplier = defineMutation<Supplier>({
  name: 'suppliers.add',
  run: s => write(() => supabase.from('suppliers').upsert({ ...supplierRow(s), id: s.id, name: s.name })),
  apply: [{ key: keys.suppliers, fn: (list: Supplier[], s) => upsertById(list, s) }],
});

export const updateSupplier = defineMutation<{ id: string; updates: Partial<Supplier> }>({
  name: 'suppliers.update',
  run: ({ id, updates }) => write(() => supabase.from('suppliers').update(supplierRow({ ...updates, id: undefined })).eq('id', id)),
  apply: [{ key: keys.suppliers, fn: (list: Supplier[], { id, updates }) => patchById(list, id, updates) }],
});

export const deleteSupplier = defineMutation<{ id: string }>({
  name: 'suppliers.delete',
  run: ({ id }) => write(() => supabase.from('suppliers').delete().eq('id', id)),
  apply: [
    { key: keys.suppliers, fn: (list: Supplier[], { id }) => removeById(list, id) },
    { key: keys.articles, fn: (list: Article[], { id }) => list.map(a => (a.supplierId === id ? { ...a, supplierId: '' } : a)) },
    { key: keys.emailTemplates, fn: (list: EmailTemplate[], { id }) => list.filter(t => t.supplierId !== id) },
  ],
});

export const reorderSuppliers = defineMutation<{ orderedIds: string[] }>({
  name: 'suppliers.reorder',
  run: ({ orderedIds }) => writeAll(orderedIds.map((id, i) => () => supabase.from('suppliers').update({ sort_order: i }).eq('id', id))),
  apply: [{ key: keys.suppliers, fn: (list: Supplier[], { orderedIds }) => reorderList(list, orderedIds) }],
});

// --- articles ----------------------------------------------------------------------------------

function articleRow(a: Partial<Article>) {
  const row: TablesUpdate<'articles'> = {};
  if (a.id !== undefined) row.id = a.id;
  if (a.name !== undefined) row.name = a.name;
  if (a.unit !== undefined) row.unit = a.unit;
  if (a.targetStock !== undefined) row.target_stock = a.targetStock;
  if (a.supplierId !== undefined) row.supplier_id = a.supplierId || null;
  if (a.supplierArticleName !== undefined) row.supplier_article_name = a.supplierArticleName;
  if (a.note !== undefined) row.note = a.note;
  if (a.storageType !== undefined) row.storage_type = a.storageType;
  if (a.sortOrder !== undefined) row.sort_order = a.sortOrder;
  if (a.storageSortOrder !== undefined) row.storage_sort_order = a.storageSortOrder;
  if (a.category !== undefined) row.category = a.category;
  return row;
}

export const addArticle = defineMutation<Article>({
  name: 'articles.add',
  run: a => write(() => supabase.from('articles').upsert({ ...articleRow(a), id: a.id, name: a.name })),
  apply: [{ key: keys.articles, fn: (list: Article[], a) => upsertById(list, a) }],
});

export const updateArticle = defineMutation<{ id: string; updates: Partial<Article> }>({
  name: 'articles.update',
  run: ({ id, updates }) => write(() => supabase.from('articles').update(articleRow({ ...updates, id: undefined })).eq('id', id)),
  apply: [{ key: keys.articles, fn: (list: Article[], { id, updates }) => patchById(list, id, updates) }],
});

export const deleteArticle = defineMutation<{ id: string }>({
  name: 'articles.delete',
  run: ({ id }) => write(() => supabase.from('articles').delete().eq('id', id)),
  apply: [
    { key: keys.articles, fn: (list: Article[], { id }) => removeById(list, id) },
    { key: keys.orders, fn: (list: OrderEntry[], { id }) => list.filter(o => o.articleId !== id) },
  ],
  invalidate: [keys.recipes, keys.salesRecipes],
});

export const reorderArticles = defineMutation<{ orderedIds: string[] }>({
  name: 'articles.reorder',
  run: ({ orderedIds }) => writeAll(orderedIds.map((id, i) => () => supabase.from('articles').update({ sort_order: i }).eq('id', id))),
  apply: [{ key: keys.articles, fn: (list: Article[], { orderedIds }) => reorderList(list, orderedIds) }],
});

export const reorderArticlesByStorage = defineMutation<{ orderedIds: string[] }>({
  name: 'articles.reorderByStorage',
  run: ({ orderedIds }) => writeAll(orderedIds.map((id, i) => () => supabase.from('articles').update({ storage_sort_order: i }).eq('id', id))),
  apply: [{
    key: keys.articles,
    fn: (list: Article[], { orderedIds }) => list.map(a => {
      const i = orderedIds.indexOf(a.id);
      return i === -1 ? a : { ...a, storageSortOrder: i };
    }),
  }],
});

// --- orders ------------------------------------------------------------------------------------

export function upsertOrder(list: OrderEntry[], entry: OrderEntry): OrderEntry[] {
  return list.some(o => o.articleId === entry.articleId)
    ? list.map(o => (o.articleId === entry.articleId ? entry : o))
    : [...list, entry];
}

export const saveOrder = defineMutation<OrderEntry>({
  name: 'orders.save',
  run: o => write(() => supabase.from('orders').upsert(
    { article_id: o.articleId, current_stock: o.currentStock, manual_order_qty: o.manualOrderQty },
    { onConflict: 'article_id' },
  )),
  apply: [{ key: keys.orders, fn: upsertOrder }],
});

export const removeOrder = defineMutation<{ articleId: string }>({
  name: 'orders.remove',
  run: ({ articleId }) => write(() => supabase.from('orders').delete().eq('article_id', articleId)),
  apply: [{ key: keys.orders, fn: (list: OrderEntry[], { articleId }) => list.filter(o => o.articleId !== articleId) }],
});

export const clearOrders = defineMutation<Record<string, never>>({
  name: 'orders.clear',
  run: () => write(() => supabase.from('orders').delete().neq('id', ALL_ROWS)),
  apply: [{ key: keys.orders, fn: () => [] }],
});

// --- email templates ---------------------------------------------------------------------------

export const saveEmailTemplate = defineMutation<EmailTemplate>({
  name: 'emailTemplates.save',
  run: t => write(() => supabase.from('email_templates').upsert({
    id: t.id, supplier_id: t.supplierId, subject_template: t.subjectTemplate, body_template: t.bodyTemplate,
  })),
  apply: [{ key: keys.emailTemplates, fn: (list: EmailTemplate[], t) => upsertById(list, t) }],
});

export const deleteEmailTemplate = defineMutation<{ supplierId: string }>({
  name: 'emailTemplates.delete',
  run: ({ supplierId }) => write(() => supabase.from('email_templates').delete().eq('supplier_id', supplierId)),
  apply: [{ key: keys.emailTemplates, fn: (list: EmailTemplate[], { supplierId }) => list.filter(t => t.supplierId !== supplierId) }],
});

// --- storage types -----------------------------------------------------------------------------

export const addStorageType = defineMutation<StorageTypeEntry>({
  name: 'storageTypes.add',
  run: t => write(() => supabase.from('storage_types').upsert({
    id: t.id, category: t.category, name: t.name, color_hue: t.colorHue, sort_order: t.sortOrder,
  })),
  apply: [{ key: keys.storageTypes, fn: (list: StorageTypeEntry[], t) => upsertById(list, t) }],
});

export const deleteStorageType = defineMutation<{ id: string }>({
  name: 'storageTypes.delete',
  run: ({ id }) => write(() => supabase.from('storage_types').delete().eq('id', id)),
  apply: [{ key: keys.storageTypes, fn: (list: StorageTypeEntry[], { id }) => removeById(list, id) }],
});

export const renameStorageType = defineMutation<{ id: string; name: string }>({
  name: 'storageTypes.rename',
  run: ({ id, name }) => write(() => supabase.from('storage_types').update({ name }).eq('id', id)),
  apply: [{ key: keys.storageTypes, fn: (list: StorageTypeEntry[], { id, name }) => patchById(list, id, { name }) }],
});

export const reorderStorageTypes = defineMutation<{ orderedIds: string[] }>({
  name: 'storageTypes.reorder',
  run: ({ orderedIds }) => writeAll(orderedIds.map((id, i) => () => supabase.from('storage_types').update({ sort_order: i }).eq('id', id))),
  apply: [{
    key: keys.storageTypes,
    fn: (list: StorageTypeEntry[], { orderedIds }) => list.map(t => {
      const i = orderedIds.indexOf(t.id);
      return i === -1 ? t : { ...t, sortOrder: i };
    }),
  }],
});

// --- article recipes (components of an article) -----------------------------------------------

const patchRecipes = (fn: (r: RecipeLine[]) => RecipeLine[]) => (d: RecipesData) => ({ ...d, recipes: fn(d.recipes) });

export const addRecipe = defineMutation<RecipeLine>({
  name: 'recipes.add',
  run: r => write(() => supabase.from('article_recipes').upsert({
    id: r.id, parent_article_id: r.parentArticleId, ingredient_article_id: r.ingredientArticleId, quantity: r.quantity,
  })),
  apply: [{ key: keys.recipes, fn: (d: RecipesData, r) => patchRecipes(list => upsertById(list, r))(d) }],
});

export const updateRecipe = defineMutation<{ id: string; quantity: number }>({
  name: 'recipes.update',
  run: ({ id, quantity }) => write(() => supabase.from('article_recipes').update({ quantity }).eq('id', id)),
  apply: [{ key: keys.recipes, fn: (d: RecipesData, { id, quantity }) => patchRecipes(list => patchById(list, id, { quantity }))(d) }],
});

export const deleteRecipe = defineMutation<{ id: string }>({
  name: 'recipes.delete',
  run: ({ id }) => write(() => supabase.from('article_recipes').delete().eq('id', id)),
  apply: [{ key: keys.recipes, fn: (d: RecipesData, { id }) => patchRecipes(list => removeById(list, id))(d) }],
});

/** Sets (not toggles) an exclusion, so replaying it is harmless. */
export const setExclusion = defineMutation<{ articleId: string; excluded: boolean }>({
  name: 'recipes.setExclusion',
  run: ({ articleId, excluded }) => write(() => excluded
    ? supabase.from('recipe_exclusions').upsert({ article_id: articleId })
    : supabase.from('recipe_exclusions').delete().eq('article_id', articleId)),
  apply: [{
    key: keys.recipes,
    fn: (d: RecipesData, { articleId, excluded }) => {
      const rest = d.exclusions.filter(id => id !== articleId);
      return { ...d, exclusions: excluded ? [...rest, articleId] : rest };
    },
  }],
});

export const clearExclusions = defineMutation<Record<string, never>>({
  name: 'recipes.clearExclusions',
  run: () => write(() => supabase.from('recipe_exclusions').delete().neq('article_id', ALL_ROWS)),
  apply: [{ key: keys.recipes, fn: (d: RecipesData) => ({ ...d, exclusions: [] }) }],
});

// --- sales recipes and packagings --------------------------------------------------------------

const patchSales = (fn: (r: SalesRecipe[]) => SalesRecipe[]) => (d: SalesRecipesData) => ({ ...d, recipes: fn(d.recipes) });
const patchPackagings = (fn: (p: Packaging[]) => Packaging[]) => (d: SalesRecipesData) => ({ ...d, packagings: fn(d.packagings) });

export const addSalesRecipe = defineMutation<SalesRecipe>({
  name: 'salesRecipes.add',
  run: r => write(() => supabase.from('sales_recipes').upsert({
    id: r.id, sales_name: r.salesName, article_id: r.articleId, factor: r.factor, unit: r.unit,
  })),
  apply: [{ key: keys.salesRecipes, fn: (d: SalesRecipesData, r) => patchSales(list => upsertById(list, r))(d) }],
});

export const updateSalesRecipe = defineMutation<{ id: string; updates: Partial<Pick<SalesRecipe, 'factor' | 'unit'>> }>({
  name: 'salesRecipes.update',
  run: ({ id, updates }) => write(() => supabase.from('sales_recipes').update(updates).eq('id', id)),
  apply: [{ key: keys.salesRecipes, fn: (d: SalesRecipesData, { id, updates }) => patchSales(list => patchById<SalesRecipe>(list, id, updates))(d) }],
});

export const renameSalesName = defineMutation<{ oldName: string; newName: string }>({
  name: 'salesRecipes.rename',
  run: ({ oldName, newName }) => write(() => supabase.from('sales_recipes').update({ sales_name: newName }).eq('sales_name', oldName)),
  apply: [{
    key: keys.salesRecipes,
    fn: (d: SalesRecipesData, { oldName, newName }) =>
      patchSales(list => list.map(r => (r.salesName === oldName ? { ...r, salesName: newName } : r)))(d),
  }],
});

export const deleteSalesRecipe = defineMutation<{ id: string }>({
  name: 'salesRecipes.delete',
  run: ({ id }) => write(() => supabase.from('sales_recipes').delete().eq('id', id)),
  apply: [{ key: keys.salesRecipes, fn: (d: SalesRecipesData, { id }) => patchSales(list => removeById(list, id))(d) }],
});

export const deleteSalesName = defineMutation<{ salesName: string }>({
  name: 'salesRecipes.deleteName',
  run: ({ salesName }) => write(() => supabase.from('sales_recipes').delete().eq('sales_name', salesName)),
  apply: [{ key: keys.salesRecipes, fn: (d: SalesRecipesData, { salesName }) => patchSales(list => list.filter(r => r.salesName !== salesName))(d) }],
});

export const setPackaging = defineMutation<Packaging>({
  name: 'packagings.set',
  run: p => write(() => supabase.from('article_packagings').upsert({ article_id: p.articleId, package_size: p.packageSize, unit: p.unit })),
  apply: [{
    key: keys.salesRecipes,
    fn: (d: SalesRecipesData, p) => patchPackagings(list => [...list.filter(x => x.articleId !== p.articleId), p])(d),
  }],
});

export const deletePackaging = defineMutation<{ articleId: string }>({
  name: 'packagings.delete',
  run: ({ articleId }) => write(() => supabase.from('article_packagings').delete().eq('article_id', articleId)),
  apply: [{ key: keys.salesRecipes, fn: (d: SalesRecipesData, { articleId }) => patchPackagings(list => list.filter(x => x.articleId !== articleId))(d) }],
});
