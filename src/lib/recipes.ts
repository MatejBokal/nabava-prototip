export interface RecipeLine {
  id: string;
  parentArticleId: string;
  ingredientArticleId: string;
  quantity: number;
}

/** `departmentId` is set when the need comes from a department request, not from the buyer's own list. */
export interface DemandSource { parentArticleId: string; qty: number; departmentId?: string }
export interface IngredientDemand { total: number; sources: DemandSource[] }

/**
 * Walks `articleId` and everything it is made of, through all levels, calling `visit` with the
 * needed quantity. `isRaw` marks articles that are not made of anything else. A recipe that leads
 * back to itself (A contains B, B contains A) stops there. What is made of an excluded ("Imamo na
 * zalogi") ingredient is not needed, because the ingredient itself is in stock.
 */
export function explode(
  recipes: RecipeLine[], articleId: string, qty: number, excluded: Set<string>,
  visit: (articleId: string, qty: number, isRaw: boolean) => void, path: string[] = [],
): void {
  const here = [...path, articleId];
  const parts = recipes.filter(r => r.parentArticleId === articleId && r.quantity > 0 && !here.includes(r.ingredientArticleId));
  visit(articleId, qty, parts.length === 0);
  if (path.length > 0 && excluded.has(articleId)) return;
  for (const r of parts) explode(recipes, r.ingredientArticleId, qty * r.quantity, excluded, visit, here);
}

/** Sum ingredient needs, through all levels, from composite articles the buyer ordered. */
export function computeRecipeDemand(
  recipes: RecipeLine[],
  getParentQty: (parentArticleId: string) => number,
  excluded: Set<string> = new Set(),
): Map<string, IngredientDemand> {
  const out = new Map<string, IngredientDemand>();
  for (const parentArticleId of new Set(recipes.map(r => r.parentArticleId))) {
    const pq = getParentQty(parentArticleId);
    if (!(pq > 0)) continue;
    explode(recipes, parentArticleId, pq, excluded, (id, q) => {
      if (id === parentArticleId) return;
      const qty = round2(q);
      const d = out.get(id) ?? { total: 0, sources: [] };
      d.total = round2(d.total + qty);
      d.sources.push({ parentArticleId, qty });
      out.set(id, d);
    });
  }
  return out;
}

/** Final order quantity = manual entry + recipe demand (unless excluded). */
export function finalOrderQty(manual: number | null, demand: number, excluded: boolean): number {
  return round2((manual ?? 0) + (excluded ? 0 : demand));
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function fmtQty(n: number) {
  return String(round2(n)).replace('.', ',');
}
