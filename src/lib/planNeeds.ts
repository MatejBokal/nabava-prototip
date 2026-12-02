/**
 * Turns a department's plan ("make 20 bidons of sauce") into raw materials, through all recipe
 * levels. Semi-products in stock are used first: only what is missing is made, and only that
 * needs raw materials. Pure; runs on the department's device at "Oddaj".
 */
import { round2 } from './recipes';

export interface PlanRecipe { id: string; yieldQuantity: number; currentStock: number | null }
export interface PlanLine { recipeId: string; name: string; quantity: number; unit: string; subRecipeId: string | null }
/** One planned product: the request it belongs to and how many of the recipe's units to make. */
export interface PlanItem { requestId: string; recipeId: string; quantity: number }
export interface Need { ingredientKey: string; name: string; unit: string; quantity: number }

/** "  Gorčica " and "gorčica" are the same raw material. */
export const ingredientKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** Parents before the semi-products they use; a recipe that leads back to itself is cut there. */
function topoOrder(ids: string[], subsOf: (id: string) => string[]): string[] {
  const out: string[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string) => {
    if (state.has(id)) return;
    state.set(id, 'visiting');
    for (const s of subsOf(id)) if (state.get(s) !== 'visiting') visit(s);
    state.set(id, 'done');
    out.push(id);
  };
  ids.forEach(visit);
  return out.reverse();
}

export function computePlanNeeds(recipes: PlanRecipe[], lines: PlanLine[], plan: PlanItem[]): Map<string, Need[]> {
  const byId = new Map(recipes.map(r => [r.id, r]));
  const linesOf = (id: string) => lines.filter(l => l.recipeId === id && l.quantity > 0);
  const subsOf = (id: string) => linesOf(id).flatMap(l => (l.subRecipeId && byId.has(l.subRecipeId) ? [l.subRecipeId] : []));
  const order = topoOrder([...new Set(plan.map(p => p.recipeId))].filter(id => byId.has(id)), subsOf);
  const rank = new Map(order.map((id, i) => [id, i]));

  // Units to make of each recipe, split by the request they are for.
  const planned = new Map<string, Map<string, number>>();
  const asSub = new Map<string, Map<string, number>>();
  const add = (m: Map<string, Map<string, number>>, recipeId: string, requestId: string, q: number) => {
    const per = m.get(recipeId) ?? new Map<string, number>();
    per.set(requestId, (per.get(requestId) ?? 0) + q);
    m.set(recipeId, per);
  };
  for (const p of plan) if (p.quantity > 0 && byId.has(p.recipeId)) add(planned, p.recipeId, p.requestId, p.quantity);

  const needs = new Map<string, Map<string, Need>>();
  for (const id of order) {
    const recipe = byId.get(id)!;
    // Planned units are made as asked (the plan already counts that product's stock). Units
    // needed as a semi-product come from stock first; each request makes its share of the rest.
    const sub = asSub.get(id) ?? new Map<string, number>();
    const subTotal = [...sub.values()].reduce((a, b) => a + b, 0);
    const missing = Math.max(0, subTotal - (recipe.currentStock ?? 0));
    const share = subTotal > 0 ? missing / subTotal : 0;
    const make = new Map(planned.get(id) ?? []);
    for (const [req, q] of sub) make.set(req, (make.get(req) ?? 0) + q * share);

    for (const [req, units] of make) {
      if (!(units > 0)) continue;
      const batches = units / recipe.yieldQuantity;
      for (const l of linesOf(id)) {
        const q = l.quantity * batches;
        // A semi-product further down the order is made from its own recipe; one that leads back up is bought as is.
        if (l.subRecipeId && byId.has(l.subRecipeId) && (rank.get(l.subRecipeId) ?? -1) > (rank.get(id) ?? -1)) {
          add(asSub, l.subRecipeId, req, q);
          continue;
        }
        const key = `${ingredientKey(l.name)}|${l.unit}`;
        const per = needs.get(req) ?? new Map<string, Need>();
        const n = per.get(key) ?? { ingredientKey: ingredientKey(l.name), name: l.name.trim(), unit: l.unit, quantity: 0 };
        n.quantity += q;
        per.set(key, n);
        needs.set(req, per);
      }
    }
  }
  return new Map([...needs].map(([req, per]) => [req, [...per.values()]
    .map(n => ({ ...n, quantity: round2(n.quantity) })).filter(n => n.quantity > 0)]));
}
