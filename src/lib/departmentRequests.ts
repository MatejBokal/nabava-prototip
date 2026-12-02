import { explode, round2, type IngredientDemand, type RecipeLine } from './recipes';

export interface DepartmentRequest {
  id: string;
  organizationId: string;
  departmentId: string;
  /** What is asked for: an article directly, or a product of the department's recipes (plan). */
  articleId: string | null;
  recipeId?: string | null;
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

/** Raw material a planned product needs, computed by the department at "Oddaj" (the buyer cannot read recipes). */
export interface RequestNeed { requestId: string; ingredientKey: string; name: string; unit: string; quantity: number }
/** The article a raw material means, set once by the buyer: `factor` article units per one ingredient unit. */
export interface IngredientLink { ingredientKey: string; unit: string; articleId: string; factor: number }

/** The buyer's own recipes plus, for planned products, their computed needs and the links to articles. */
export interface NeedsContext { recipes: RecipeLine[]; needs?: RequestNeed[]; links?: IngredientLink[] }
const ctxOf = (x: RecipeLine[] | NeedsContext): NeedsContext => (Array.isArray(x) ? { recipes: x } : x);
const linkKey = (ingredientKey: string, unit: string) => `${ingredientKey}|${unit}`;

const lineKey = (requestId: string, articleId: string) => `${requestId}/${articleId}`;
const indexLines = (lines: RequestLine[]) => new Map(lines.map(l => [lineKey(l.requestId, l.articleId), l]));

/**
 * Raw materials (articles) a submitted request needs, through all recipe levels. A planned
 * product counts through its computed needs and their links; a need without a link is not here
 * (see unlinkedNeeds), so its request is never taken for fully ordered.
 */
export function requestNeeds(source: RecipeLine[] | NeedsContext, r: DepartmentRequest, excluded: Set<string>): Map<string, number> {
  const { recipes, needs = [], links = [] } = ctxOf(source);
  const out = new Map<string, number>();
  const qty = r.status === 'draft' ? 0 : r.submittedQuantity ?? 0;
  if (qty <= 0) return out;
  const addArticle = (articleId: string, q: number) => explode(recipes, articleId, q, excluded, (id, x, isRaw) => {
    if (isRaw) out.set(id, round2((out.get(id) ?? 0) + x));
  });
  if (r.articleId) addArticle(r.articleId, qty);
  else {
    const byKey = new Map(links.map(l => [linkKey(l.ingredientKey, l.unit), l]));
    for (const n of needs) {
      if (n.requestId !== r.id) continue;
      const link = byKey.get(linkKey(n.ingredientKey, n.unit));
      if (link) addArticle(link.articleId, n.quantity * link.factor);
    }
  }
  return out;
}

/** What departments asked for that the buyer has not linked to an article yet. */
export function unlinkedNeeds(
  source: NeedsContext, requests: DepartmentRequest[],
): { ingredientKey: string; unit: string; name: string; quantity: number; departmentIds: string[] }[] {
  const linked = new Set((source.links ?? []).map(l => linkKey(l.ingredientKey, l.unit)));
  const open = new Map(requests.filter(r => r.status !== 'draft' && !r.articleId).map(r => [r.id, r]));
  const out = new Map<string, { ingredientKey: string; unit: string; name: string; quantity: number; departmentIds: string[] }>();
  for (const n of source.needs ?? []) {
    const r = open.get(n.requestId);
    const key = linkKey(n.ingredientKey, n.unit);
    if (!r || linked.has(key)) continue;
    const u = out.get(key) ?? { ingredientKey: n.ingredientKey, unit: n.unit, name: n.name, quantity: 0, departmentIds: [] };
    u.quantity = round2(u.quantity + n.quantity);
    if (!u.departmentIds.includes(r.departmentId)) u.departmentIds.push(r.departmentId);
    out.set(key, u);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'sl'));
}

/** Adds what departments still need to the demand from the buyer's own recipes. */
export function addRequestDemand(
  demand: Map<string, IngredientDemand>, recipes: RecipeLine[] | NeedsContext, requests: DepartmentRequest[],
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
      d.sources.push({ parentArticleId: r.articleId ?? '', qty, departmentId: r.departmentId });
      out.set(articleId, d);
    }
  }
  return out;
}

/** Lines to record when an order with these articles goes out to a supplier. */
export function linesForSend(
  recipes: RecipeLine[] | NeedsContext, requests: DepartmentRequest[], lines: RequestLine[],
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
  recipes: RecipeLine[] | NeedsContext, requests: DepartmentRequest[], lines: RequestLine[], excluded: Set<string>,
): { remove: string[]; keep: RequestLine[] } {
  const byKey = indexLines(lines);
  const { needs = [], links = [] } = ctxOf(recipes);
  const linked = new Set(links.map(l => linkKey(l.ingredientKey, l.unit)));
  const unlinked = new Set(needs.filter(n => !linked.has(linkKey(n.ingredientKey, n.unit))).map(n => n.requestId));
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
    if (unlinked.has(r.id)) complete = false; // something not linked yet cannot have been ordered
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
