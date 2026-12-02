import { useQuery } from '@tanstack/react-query';
import { withPending } from '@/data/sync';
import { fetchDepartmentRecipes, recipesKey, type RecipesData } from '@/data/recipes';

const EMPTY: RecipesData = { recipes: [], ingredients: [] };

/** One department's recipes. Others see none: the database returns them only to the department and admins. */
export function useDepartmentRecipes(departmentId: string | undefined) {
  const { data = EMPTY } = useQuery({ queryKey: recipesKey, queryFn: withPending(recipesKey, fetchDepartmentRecipes) });
  return {
    recipes: data.recipes.filter(r => r.departmentId === departmentId),
    ingredients: data.ingredients.filter(i => i.departmentId === departmentId),
  };
}
