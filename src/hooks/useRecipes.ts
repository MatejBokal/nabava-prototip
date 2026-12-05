import { createContext, useContext, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RecipeLine, IngredientDemand } from '@/lib/recipes';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchArticles, fetchRecipes, type RecipesData } from '@/data/tables';
import * as m from '@/data/mutations';

export interface ArticleLite { id: string; name: string; unit: string; supplierId: string }

const EMPTY: RecipesData = { recipes: [], exclusions: [] };

export function useRecipes() {
  const { data = EMPTY } = useQuery({ queryKey: keys.recipes, queryFn: withPending(keys.recipes, fetchRecipes) });
  // All articles (every category), from the same cached list the order screen uses.
  const { data: allArticles } = useQuery({ queryKey: keys.articles, queryFn: withPending(keys.articles, fetchArticles) });

  const exclusions = useMemo(() => new Set(data.exclusions), [data.exclusions]);
  const articles: ArticleLite[] = useMemo(
    () => (allArticles ?? [])
      .map(a => ({ id: a.id, name: a.name, unit: a.unit, supplierId: a.supplierId }))
      .sort((a, b) => a.name.localeCompare(b.name, 'sl')),
    [allArticles],
  );

  const addRecipe = (parentArticleId: string, ingredientArticleId: string, quantity: number) =>
    m.addRecipe({ id: crypto.randomUUID(), parentArticleId, ingredientArticleId, quantity });
  const updateRecipe = (id: string, quantity: number) => m.updateRecipe({ id, quantity });
  const deleteRecipe = (id: string) => m.deleteRecipe({ id });
  const toggleExclusion = (articleId: string) => {
    const current = queryClient.getQueryData<RecipesData>(keys.recipes)?.exclusions ?? [];
    return m.setExclusion({ articleId, excluded: !current.includes(articleId) });
  };
  const clearExclusions = (articleIds: string[]) => (articleIds.length ? m.clearExclusionsFor({ articleIds }) : Promise.resolve());

  return { recipes: data.recipes, exclusions, articles, addRecipe, updateRecipe, deleteRecipe, toggleExclusion, clearExclusions };
}

export type { RecipeLine };

export interface RecipeDemandCtx {
  demand: Map<string, IngredientDemand>;
  exclusions: Set<string>;
  articleName: (id: string) => string;
  /** Name of the department that needs it; null is the buyer's own list. */
  originName: (departmentId: string | null) => string;
  toggleExclusion: (articleId: string) => void;
}
export const RecipeDemandContext = createContext<RecipeDemandCtx>({
  demand: new Map(), exclusions: new Set(), articleName: () => '', originName: () => '', toggleExclusion: () => {},
});
export const useRecipeDemand = () => useContext(RecipeDemandContext);
