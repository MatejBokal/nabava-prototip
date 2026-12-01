import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { SalesRecipe, Packaging, nameKey } from '@/lib/salesImport';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchSalesRecipes, type SalesRecipesData } from '@/data/tables';
import { check } from '@/data/errors';
import * as m from '@/data/mutations';

/** Recipes for the weekly sales import (`sales_recipes`) and package sizes (`article_packagings`). */
const EMPTY: SalesRecipesData = { recipes: [], packagings: [] };
const queryFn = withPending(keys.salesRecipes, fetchSalesRecipes);

/** Reload from the database; without signal, fall back to what is on the device. */
async function refresh(): Promise<SalesRecipesData> {
  try {
    return await queryClient.fetchQuery({ queryKey: keys.salesRecipes, queryFn, staleTime: 0 });
  } catch (e) {
    const cached = queryClient.getQueryData<SalesRecipesData>(keys.salesRecipes);
    if (cached) return cached;
    throw e;
  }
}

export function useSalesRecipes() {
  const { data } = useQuery({ queryKey: keys.salesRecipes, queryFn });
  const s = data ?? EMPTY;

  const addRecipe = (r: Omit<SalesRecipe, 'id'>) =>
    m.addSalesRecipe({ ...r, id: crypto.randomUUID(), salesName: r.salesName.trim() });
  const updateRecipe = (id: string, updates: Partial<Pick<SalesRecipe, 'factor' | 'unit'>>) =>
    m.updateSalesRecipe({ id, updates });
  const renameSalesName = async (oldName: string, newName: string) => {
    const clean = newName.trim();
    if (!clean || clean === oldName) return;
    return m.renameSalesName({ oldName, newName: clean });
  };
  const deleteRecipe = (id: string) => m.deleteSalesRecipe({ id });
  const deleteSalesName = (salesName: string) => m.deleteSalesName({ salesName });
  const setPackaging = (articleId: string, packageSize: number, unit: string) =>
    m.setPackaging({ articleId, packageSize, unit });
  const deletePackaging = (articleId: string) => m.deletePackaging({ articleId });

  /**
   * Saves rows from an uploaded recipe workbook. For every sales name in the file its existing
   * lines are replaced; sales names not in the file are left alone. Packagings are upserted.
   * This is a bulk import and needs a connection (it fails with a message when offline).
   */
  const saveImported = async (recipes: Omit<SalesRecipe, 'id'>[], packagings: Packaging[]) => {
    const current = await queryClient.fetchQuery({ queryKey: keys.salesRecipes, queryFn, staleTime: 0 });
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
    await queryClient.invalidateQueries({ queryKey: keys.salesRecipes });
  };

  return {
    ...s, loaded: data !== undefined, refresh,
    addRecipe, updateRecipe, renameSalesName, deleteRecipe, deleteSalesName,
    setPackaging, deletePackaging, saveImported,
  };
}
