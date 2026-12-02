/** A department's own recipes (only the department and admins can read them). */
import { supabase } from '@/integrations/supabase/client';
import type { ImportedRecipe } from '@/lib/recipeImport';
import { defineMutation, queryClient } from './sync';
import { check, ensureSession } from './errors';

export interface Recipe {
  id: string;
  organizationId: string;
  departmentId: string;
  code: string | null;
  name: string;
  category: string;
  yieldQuantity: number;
  yieldUnit: string;
  targetStock: number | null;
  currentStock: number | null;
  note: string;
}
export interface RecipeIngredient {
  id: string;
  recipeId: string;
  departmentId: string;
  sortOrder: number;
  component: string;
  name: string;
  quantity: number;
  unit: string;
  /** Set when the line is another recipe of the department (a semi-product). */
  subRecipeId: string | null;
}
export interface RecipesData { recipes: Recipe[]; ingredients: RecipeIngredient[] }

export const recipesKey = ['department_recipes'] as const;

const num = (v: number | string | null) => (v === null ? null : Number(v));

export async function fetchDepartmentRecipes(): Promise<RecipesData> {
  const [recipes, ingredients] = await Promise.all([
    supabase.from('recipes').select('*').order('sort_order').order('name'),
    supabase.from('recipe_ingredients').select('*').order('sort_order'),
  ]);
  check(recipes);
  check(ingredients);
  return {
    recipes: (recipes.data ?? []).map(r => ({
      id: r.id, organizationId: r.organization_id, departmentId: r.department_id, code: r.code,
      name: r.name, category: r.category, yieldQuantity: Number(r.yield_quantity), yieldUnit: r.yield_unit,
      targetStock: num(r.target_stock), currentStock: num(r.current_stock), note: r.note,
    })),
    ingredients: (ingredients.data ?? []).map(i => ({
      id: i.id, recipeId: i.recipe_id, departmentId: i.department_id, sortOrder: i.sort_order,
      component: i.component, name: i.name, quantity: Number(i.quantity), unit: i.unit, subRecipeId: i.sub_recipe_id,
    })),
  };
}

const recipeRow = (r: Recipe) => ({
  id: r.id, organization_id: r.organizationId, department_id: r.departmentId, code: r.code, name: r.name,
  category: r.category, yield_quantity: r.yieldQuantity, yield_unit: r.yieldUnit,
  target_stock: r.targetStock, current_stock: r.currentStock, note: r.note,
});
const ingredientRow = (i: RecipeIngredient) => ({
  id: i.id, recipe_id: i.recipeId, department_id: i.departmentId, sort_order: i.sortOrder,
  component: i.component, name: i.name, quantity: i.quantity, unit: i.unit, sub_recipe_id: i.subRecipeId,
});
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  (list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? item : x)) : [...list, item]);

export const saveRecipe = defineMutation<Recipe>({
  name: 'recipes.save',
  run: async r => { await ensureSession(); check(await supabase.from('recipes').upsert(recipeRow(r))); },
  apply: [{ key: recipesKey, fn: (d: RecipesData, r) => ({ ...d, recipes: upsert(d.recipes, r) }) }],
});

export const deleteRecipe = defineMutation<{ id: string }>({
  name: 'recipes.delete',
  run: async ({ id }) => { await ensureSession(); check(await supabase.from('recipes').delete().eq('id', id)); },
  apply: [{
    key: recipesKey,
    fn: (d: RecipesData, { id }) => ({
      recipes: d.recipes.filter(r => r.id !== id),
      ingredients: d.ingredients.filter(i => i.recipeId !== id && i.subRecipeId !== id),
    }),
  }],
});

export const saveIngredient = defineMutation<RecipeIngredient>({
  name: 'recipeIngredients.save',
  run: async i => { await ensureSession(); check(await supabase.from('recipe_ingredients').upsert(ingredientRow(i))); },
  apply: [{ key: recipesKey, fn: (d: RecipesData, i) => ({ ...d, ingredients: upsert(d.ingredients, i) }) }],
});

export const deleteIngredient = defineMutation<{ id: string }>({
  name: 'recipeIngredients.delete',
  run: async ({ id }) => { await ensureSession(); check(await supabase.from('recipe_ingredients').delete().eq('id', id)); },
  apply: [{ key: recipesKey, fn: (d: RecipesData, { id }) => ({ ...d, ingredients: d.ingredients.filter(i => i.id !== id) }) }],
});

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Saves recipes read from the measurement workbook into a department. A recipe whose code
 * (Izdelek ID) is already there is updated and its ingredient lines replaced; others are added.
 * An ingredient named like a recipe of the department, in that recipe's unit, becomes a semi-product.
 * Needs a connection (a bulk change is not queued offline).
 */
export async function importRecipes(organizationId: string, departmentId: string, imported: ImportedRecipe[]): Promise<number> {
  await ensureSession();
  const current = await fetchDepartmentRecipes();
  const existing = current.recipes.filter(r => r.departmentId === departmentId);
  const saved = imported.map((x): Recipe => {
    const old = existing.find(r => r.code === x.code);
    return {
      id: old?.id ?? crypto.randomUUID(), organizationId, departmentId, code: x.code, name: x.name,
      category: x.category, yieldQuantity: x.yieldQuantity, yieldUnit: x.yieldUnit, note: x.note,
      // Stock and target are the department's own numbers, not in the workbook: keep them.
      targetStock: old?.targetStock ?? null, currentStock: old?.currentStock ?? null,
    };
  });
  check(await supabase.from('recipes').upsert(saved.map(recipeRow)));

  const all = [...existing.filter(r => !saved.some(s => s.id === r.id)), ...saved];
  const ids = saved.map(r => r.id);
  for (let i = 0; i < ids.length; i += 100) {
    check(await supabase.from('recipe_ingredients').delete().in('recipe_id', ids.slice(i, i + 100)));
  }
  const lines: RecipeIngredient[] = saved.flatMap((r, ri) => imported[ri].ingredients.map((x, li) => {
    const sub = all.find(o => o.id !== r.id && sameText(o.name, x.name) && sameText(o.yieldUnit, x.unit));
    return {
      id: crypto.randomUUID(), recipeId: r.id, departmentId, sortOrder: li,
      component: x.component, name: x.name, quantity: x.quantity, unit: x.unit, subRecipeId: sub?.id ?? null,
    };
  }));
  for (let i = 0; i < lines.length; i += 200) {
    check(await supabase.from('recipe_ingredients').insert(lines.slice(i, i + 200).map(ingredientRow)));
  }
  await queryClient.invalidateQueries({ queryKey: recipesKey });
  return saved.length;
}
