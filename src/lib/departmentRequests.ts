import { explode, round2, type IngredientDemand, type RecipeLine } from './recipes';

export interface DepartmentRequest {
  id: string;
  organizationId: string;
  departmentId: string;
  articleId: string;
  /** What the department typed. */
  quantity: number;
  /** What it last submitted ("Oddaj"); only this reaches the buyer. */
  submittedQuantity: number | null;
  /** Stock the department counted (shown again in its list); not used by the buyer. */
  currentStock?: number | null;
  status: 'draft' | 'submitted' | 'ordered';
}

/** How much of one raw material of a request was already ordered. */
export interface RequestLine {
  requestId: string;
  articleId: string;
  quantity: number;
  /** Ordered in an earlier round ("Nova nabava" was pressed since); no longer asked for. */
  clearedQuantity: number;
}

const lineKey = (requestId: string, articleId: string) => `${requestId}/${articleId}`;
const indexLines = (lines: RequestLine[]) => new Map(lines.map(l => [lineKey(l.requestId, l.articleId), l]));

/** Raw materials a submitted request needs, through all recipe levels. */
export function requestNeeds(recipes: RecipeLine[], r: DepartmentRequest, excluded: Set<string>): Map<string, number> {
  const out = new Map<string, number>();
  const qty = r.status === 'draft' ? 0 : r.submittedQuantity ?? 0;
  if (qty <= 0) return out;
  explode(recipes, r.articleId, qty, excluded, (id, q, isRaw) => {
    if (isRaw) out.set(id, round2((out.get(id) ?? 0) + q));
  });
  return out;
}

/** Adds what departments still need to the demand from the buyer's own recipes. */
export function addRequestDemand(
  demand: Map<string, IngredientDemand>, recipes: RecipeLine[], requests: DepartmentRequest[],
  lines: RequestLine[], excluded: Set<string>,
): Map<string, IngredientDemand> {
  const out = new Map([...demand].map(([k, v]) => [k, { total: v.total, sources: [...v.sources] }]));
  const byKey = indexLines(lines);
  for (const r of requests) {
    for (const [articleId, need] of requestNeeds(recipes, r, excluded)) {
      const qty = round2(need - (byKey.get(lineKey(r.id, articleId))?.clearedQuantity ?? 0));
      if (qty <= 0) continue;
      const d = out.get(articleId) ?? { total: 0, sources: [] };
      d.total = round2(d.total + qty);
      d.sources.push({ parentArticleId: r.articleId, qty, departmentId: r.departmentId });
      out.set(articleId, d);
    }
  }
  return out;
}

/** Lines to record when an order with these articles goes out to a supplier. */
export function linesForSend(
  recipes: RecipeLine[], requests: DepartmentRequest[], lines: RequestLine[],
  excluded: Set<string>, articleIds: Set<string>,
): RequestLine[] {
  const byKey = indexLines(lines);
  return requests.flatMap(r => [...requestNeeds(recipes, r, excluded)].flatMap(([articleId, need]) => {
    if (!articleIds.has(articleId) || excluded.has(articleId)) return [];
    const clearedQuantity = byKey.get(lineKey(r.id, articleId))?.clearedQuantity ?? 0;
    return need > clearedQuantity ? [{ requestId: r.id, articleId, quantity: need, clearedQuantity }] : [];
  }));
}

/**
 * "Nova nabava": requests that were ordered in full go away. Of partly ordered ones the ordered
 * part (and what was in stock) is not asked for again. Anything not ordered yet stays.
 */
export function newOrderRound(
  recipes: RecipeLine[], requests: DepartmentRequest[], lines: RequestLine[], excluded: Set<string>,
): { remove: string[]; keep: RequestLine[] } {
  const byKey = indexLines(lines);
  const remove: string[] = [];
  const keep: RequestLine[] = [];
  for (const r of requests) {
    if (r.status !== 'ordered') continue;
    let complete = true;
    const done: RequestLine[] = [];
    for (const [articleId, need] of requestNeeds(recipes, r, excluded)) {
      const ordered = excluded.has(articleId) ? need : byKey.get(lineKey(r.id, articleId))?.quantity ?? 0;
      if (ordered < need) complete = false;
      if (ordered > 0) done.push({ requestId: r.id, articleId, quantity: ordered, clearedQuantity: ordered });
    }
    if (complete) remove.push(r.id);
    else keep.push(...done);
  }
  return { remove, keep };
}

/** Demand split per origin, for the note under an article. */
export function demandByOrigin(d: IngredientDemand): { departmentId: string | null; qty: number }[] {
  const out = new Map<string | null, number>();
  for (const s of d.sources) {
    const key = s.departmentId ?? null;
    out.set(key, round2((out.get(key) ?? 0) + s.qty));
  }
  return [...out].map(([departmentId, qty]) => ({ departmentId, qty }));
}
