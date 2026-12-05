/** Query keys and loaders for every table the app reads. */
import { supabase } from '@/integrations/supabase/client';
import type { Supplier, Article, OrderEntry, EmailTemplate, Category, StorageTypeEntry } from '@/types/nabavni';
import type { RecipeLine } from '@/lib/recipes';

export const keys = {
  suppliers: ['suppliers'] as const,
  articles: ['articles'] as const,
  orders: ['orders'] as const,
  emailTemplates: ['email_templates'] as const,
  storageTypes: ['storage_types'] as const,
  recipes: ['recipes'] as const,
  hiddenStorages: ['user_hidden_storages'] as const,
};

export interface RecipesData { recipes: RecipeLine[]; exclusions: string[] }
export interface HiddenStorage { userId: string; storageId: string }

function ok<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export async function fetchSuppliers(): Promise<Supplier[]> {
  const rows = ok(await supabase.from('suppliers').select('*').order('sort_order').order('created_at'));
  return rows.map(s => ({
    id: s.id, name: s.name, email: s.email,
    phone: s.phone, contactMethod: s.contact_method as 'email' | 'sms',
    sortOrder: s.sort_order ?? 0,
    category: (s.category as Category) || 'hrana',
  }));
}

export async function fetchArticles(): Promise<Article[]> {
  const rows = ok(await supabase.from('articles').select('*').order('sort_order').order('created_at'));
  return rows.map(a => ({
    id: a.id, name: a.name, unit: a.unit,
    targetStock: a.target_stock,
    supplierId: a.supplier_id || '',
    supplierArticleName: a.supplier_article_name,
    note: a.note ?? '',
    storageType: (a.storage_type as Article['storageType']) || 'suho',
    sortOrder: a.sort_order ?? 0,
    storageSortOrder: a.storage_sort_order ?? 0,
    category: (a.category as Category) || 'hrana',
    storageId: a.storage_id,
  }));
}

export async function fetchOrders(): Promise<OrderEntry[]> {
  const rows = ok(await supabase.from('user_orders').select('*')); // only the user's own rows (RLS)
  return rows.map(o => ({
    articleId: o.article_id,
    currentStock: o.current_stock,
    manualOrderQty: o.manual_order_qty,
  }));
}

export async function fetchEmailTemplates(): Promise<EmailTemplate[]> {
  const rows = ok(await supabase.from('email_templates').select('*'));
  return rows.map(t => ({
    id: t.id,
    supplierId: t.supplier_id,
    subjectTemplate: t.subject_template,
    bodyTemplate: t.body_template,
  }));
}

export async function fetchStorageTypes(): Promise<StorageTypeEntry[]> {
  const rows = ok(await supabase.from('storage_types').select('*').order('sort_order').order('created_at'));
  return rows.map(t => ({
    id: t.id, category: t.category as Category,
    name: t.name, colorHue: t.color_hue, sortOrder: t.sort_order,
  }));
}

export async function fetchRecipes(): Promise<RecipesData> {
  const [r, e] = await Promise.all([
    supabase.from('article_recipes').select('*').order('created_at'),
    supabase.from('recipe_exclusions').select('article_id'),
  ]);
  return {
    recipes: ok(r).map(x => ({
      id: x.id, parentArticleId: x.parent_article_id, ingredientArticleId: x.ingredient_article_id, quantity: Number(x.quantity),
    })),
    exclusions: ok(e).map(x => x.article_id),
  };
}

/** Only the logged-in user's rows; the database does not return anyone else's. */
export async function fetchHiddenStorages(): Promise<HiddenStorage[]> {
  const rows = ok(await supabase.from('user_hidden_storages').select('user_id, storage_id'));
  return rows.map(r => ({ userId: r.user_id, storageId: r.storage_id }));
}
