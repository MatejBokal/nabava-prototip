import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SalesRecipe, Packaging, nameKey } from '@/lib/salesImport';

/** Recipes for the weekly sales import (`sales_recipes`) and package sizes (`article_packagings`). */
interface State { recipes: SalesRecipe[]; packagings: Packaging[]; loaded: boolean }
let state: State = { recipes: [], packagings: [], loaded: false };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach(l => l()); };
let started = false;

async function fetchAll() {
  const [r, p] = await Promise.all([
    supabase.from('sales_recipes').select('*').order('sales_name').order('created_at'),
    supabase.from('article_packagings').select('*'),
  ]);
  if (r.error) throw r.error;
  if (p.error) throw p.error;
  const recipes = (r.data ?? []).map(x => ({
    id: x.id, salesName: x.sales_name, articleId: x.article_id, factor: Number(x.factor), unit: x.unit,
  }));
  const packagings = (p.data ?? []).map(x => ({ articleId: x.article_id, packageSize: Number(x.package_size), unit: x.unit }));
  set({ recipes, packagings, loaded: true });
  return { recipes, packagings };
}

// A bulk import fires one realtime event per row; reload once after they settle, not once per row.
let refetchTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleRefetch() {
  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(() => { fetchAll().catch(console.error); }, 400);
}

function start() {
  if (started) return;
  started = true;
  fetchAll().catch(console.error);
  supabase
    .channel(`sales-recipes-${Date.now()}-${Math.random()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sales_recipes' }, scheduleRefetch)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'article_packagings' }, scheduleRefetch)
    .subscribe();
}

const check = ({ error }: { error: unknown }) => { if (error) throw error; };

export function useSalesRecipes() {
  useEffect(() => { start(); }, []);
  const s = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);

  const addRecipe = async (r: Omit<SalesRecipe, 'id'>) => {
    check(await supabase.from('sales_recipes').insert({
      sales_name: r.salesName.trim(), article_id: r.articleId, factor: r.factor, unit: r.unit,
    }));
    await fetchAll();
  };
  const updateRecipe = async (id: string, updates: Partial<Pick<SalesRecipe, 'factor' | 'unit'>>) => {
    set({ recipes: state.recipes.map(r => (r.id === id ? { ...r, ...updates } : r)) });
    check(await supabase.from('sales_recipes').update(updates).eq('id', id));
  };
  const renameSalesName = async (oldName: string, newName: string) => {
    const clean = newName.trim();
    if (!clean || clean === oldName) return;
    set({ recipes: state.recipes.map(r => (r.salesName === oldName ? { ...r, salesName: clean } : r)) });
    check(await supabase.from('sales_recipes').update({ sales_name: clean }).eq('sales_name', oldName));
  };
  const deleteRecipe = async (id: string) => {
    set({ recipes: state.recipes.filter(r => r.id !== id) });
    check(await supabase.from('sales_recipes').delete().eq('id', id));
  };
  const deleteSalesName = async (salesName: string) => {
    set({ recipes: state.recipes.filter(r => r.salesName !== salesName) });
    check(await supabase.from('sales_recipes').delete().eq('sales_name', salesName));
  };
  const setPackaging = async (articleId: string, packageSize: number, unit: string) => {
    const next = state.packagings.filter(p => p.articleId !== articleId);
    set({ packagings: [...next, { articleId, packageSize, unit }] });
    check(await supabase.from('article_packagings').upsert({ article_id: articleId, package_size: packageSize, unit }));
  };
  const deletePackaging = async (articleId: string) => {
    set({ packagings: state.packagings.filter(p => p.articleId !== articleId) });
    check(await supabase.from('article_packagings').delete().eq('article_id', articleId));
  };

  /**
   * Saves rows from an uploaded recipe workbook. For every sales name in the file its existing
   * lines are replaced; sales names not in the file are left alone. Packagings are upserted.
   */
  const saveImported = async (recipes: Omit<SalesRecipe, 'id'>[], packagings: Packaging[]) => {
    const current = await fetchAll();
    const names = new Set(recipes.map(r => nameKey(r.salesName)));
    const toDelete = current.recipes.filter(r => names.has(nameKey(r.salesName))).map(r => r.id);
    for (let i = 0; i < toDelete.length; i += 200) {
      check(await supabase.from('sales_recipes').delete().in('id', toDelete.slice(i, i + 200)));
    }
    if (recipes.length) {
      check(await supabase.from('sales_recipes').insert(recipes.map(r => ({
        sales_name: r.salesName, article_id: r.articleId, factor: r.factor, unit: r.unit,
      }))));
    }
    if (packagings.length) {
      check(await supabase.from('article_packagings').upsert(packagings.map(p => ({
        article_id: p.articleId, package_size: p.packageSize, unit: p.unit,
      }))));
    }
    await fetchAll();
  };

  return {
    ...s, refresh: fetchAll,
    addRecipe, updateRecipe, renameSalesName, deleteRecipe, deleteSalesName,
    setPackaging, deletePackaging, saveImported,
  };
}
