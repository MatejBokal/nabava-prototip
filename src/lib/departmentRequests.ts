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

/**
 * The buyer's decision on one raw material of a request: how much of `needQuantity` to order.
 * Zero means "we have it in stock". A decision made for another quantity no longer counts.
 */
export interface RequestReview { requestId: string; articleId: string; needQuantity: number; approvedQuantity: number }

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
type ReviewIndex = Map<string, RequestReview> | undefined;
const indexReviews = (reviews?: RequestReview[]): ReviewIndex =>
  reviews && new Map(reviews.map(v => [lineKey(v.requestId, v.articleId), v]));

/**
 * How much of a need the buyer wants ordered: the approved quantity, or null while it waits for
 * review. Without reviews (`undefined`) everything a department asks for counts.
 */
function approvedOf(reviews: ReviewIndex, requestId: string, articleId: string, need: number): number | null {
  if (!reviews) return need;
  const v = reviews.get(lineKey(requestId, articleId));
  return v && round2(v.needQuantity) === round2(need) ? v.approvedQuantity : null;
}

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
  lines: RequestLine[], excluded: Set<string>, reviews?: RequestReview[],
): Map<string, IngredientDemand> {
  const out = new Map([...demand].map(([k, v]) => [k, { total: v.total, sources: [...v.sources] }]));
  const byKey = indexLines(lines);
  const decided = indexReviews(reviews);
  for (const r of requests) {
    for (const [articleId, need] of requestNeeds(recipes, r, excluded)) {
      const approved = approvedOf(decided, r.id, articleId, need);
      if (approved === null) continue; // waits for the buyer's review
      const qty = round2(approved - (byKey.get(lineKey(r.id, articleId))?.clearedQuantity ?? 0));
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
  excluded: Set<string>, articleIds: Set<string>, reviews?: RequestReview[],
): RequestLine[] {
  const byKey = indexLines(lines);
  const decided = indexReviews(reviews);
  return requests.flatMap(r => [...requestNeeds(recipes, r, excluded)].flatMap(([articleId, need]) => {
    if (!articleIds.has(articleId) || excluded.has(articleId)) return [];
    const approved = approvedOf(decided, r.id, articleId, need);
    if (approved === null) return [];
    const clearedQuantity = byKey.get(lineKey(r.id, articleId))?.clearedQuantity ?? 0;
    return approved > clearedQuantity ? [{ requestId: r.id, articleId, quantity: approved, clearedQuantity }] : [];
  }));
}

/**
 * "Nova nabava": requests that were ordered in full go away. Of partly ordered ones the ordered
 * part (and what was in stock) is not asked for again. Anything not ordered yet stays.
 * Requests the buyer turned down in full ("we have it in stock") go away too: `reject` lists
 * them, as they never reached an order.
 */
export function newOrderRound(
  recipes: RecipeLine[] | NeedsContext, requests: DepartmentRequest[], lines: RequestLine[], excluded: Set<string>,
  reviews?: RequestReview[],
): { remove: string[]; keep: RequestLine[]; reject: string[] } {
  const byKey = indexLines(lines);
  const decided = indexReviews(reviews);
  const { needs = [], links = [] } = ctxOf(recipes);
  const linked = new Set(links.map(l => linkKey(l.ingredientKey, l.unit)));
  const unlinked = new Set(needs.filter(n => !linked.has(linkKey(n.ingredientKey, n.unit))).map(n => n.requestId));
  const remove: string[] = [];
  const keep: RequestLine[] = [];
  const reject: string[] = [];
  for (const r of requests) {
    if (r.status === 'submitted' && decided && !unlinked.has(r.id)) {
      const all = [...requestNeeds(recipes, r, excluded)];
      if (all.length && all.every(([articleId, need]) => approvedOf(decided, r.id, articleId, need) === 0)) {
        reject.push(r.id);
        remove.push(r.id);
      }
    }
    if (r.status !== 'ordered') continue;
    let complete = true;
    const done: RequestLine[] = [];
    for (const [articleId, need] of requestNeeds(recipes, r, excluded)) {
      // What still had to be ordered: the approved part, or all of it while not reviewed.
      const target = approvedOf(decided, r.id, articleId, need) ?? need;
      const ordered = excluded.has(articleId) ? need : byKey.get(lineKey(r.id, articleId))?.quantity ?? 0;
      if (ordered < target) complete = false;
      if (ordered > 0) done.push({ requestId: r.id, articleId, quantity: ordered, clearedQuantity: ordered });
    }
    if (unlinked.has(r.id)) complete = false; // something not linked yet cannot have been ordered
    if (complete) remove.push(r.id);
    else keep.push(...done);
  }
  return { remove, keep, reject };
}

/** One raw material a department asked for, as the buyer reviews it (requests of one department added up). */
export interface ReviewItem {
  departmentId: string;
  articleId: string;
  need: number;
  /** The requests it comes from, each with its own need. */
  parts: { requestId: string; need: number }[];
  /** What the buyer approved in total, or null while (part of it) waits for review. */
  approved: number | null;
}

/** What departments submitted and is not ordered yet, per department and article, for the buyer's review. */
export function reviewItems(
  recipes: RecipeLine[] | NeedsContext, requests: DepartmentRequest[], lines: RequestLine[],
  excluded: Set<string>, reviews: RequestReview[],
): ReviewItem[] {
  const byKey = indexLines(lines);
  const decided = indexReviews(reviews);
  const out = new Map<string, ReviewItem & { pending: boolean }>();
  for (const r of requests) {
    if (r.status === 'draft') continue;
    for (const [articleId, need] of requestNeeds(recipes, r, excluded)) {
      const line = byKey.get(lineKey(r.id, articleId));
      if (line && line.quantity > line.clearedQuantity) continue; // already in an order
      const key = `${r.departmentId}/${articleId}`;
      const item = out.get(key) ?? { departmentId: r.departmentId, articleId, need: 0, parts: [], approved: 0, pending: false };
      const approved = approvedOf(decided, r.id, articleId, need);
      item.need = round2(item.need + need);
      item.parts.push({ requestId: r.id, need });
      if (approved === null) item.pending = true;
      else item.approved = round2((item.approved ?? 0) + approved);
      out.set(key, item);
    }
  }
  return [...out.values()].map(({ pending, ...item }) => ({ ...item, approved: pending ? null : item.approved }));
}

/** The buyer's decision on an item: `quantity` to order, spread over the requests it comes from. */
export function reviewDecision(item: ReviewItem, quantity: number): RequestReview[] {
  let rest = Math.max(0, quantity);
  return item.parts.map((p, i) => {
    const approvedQuantity = round2(i === item.parts.length - 1 ? rest : Math.min(p.need, rest));
    rest = round2(rest - approvedQuantity);
    return { requestId: p.requestId, articleId: item.articleId, needQuantity: p.need, approvedQuantity };
  });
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

/** What a department sees about one submitted request: still waiting, or the buyer's decisions. */
export type ReviewStatus =
  | { kind: 'pending' }
  | { kind: 'confirmed' | 'in_stock' | 'partly'; lines: { articleId: string; need: number; approved: number }[] };

export function reviewStatus(r: DepartmentRequest, reviews: RequestReview[]): ReviewStatus | null {
  if (r.status === 'draft') return null;
  const mine = reviews.filter(v => v.requestId === r.id);
  if (mine.length === 0) return { kind: 'pending' };
  const lines = mine.map(v => ({ articleId: v.articleId, need: v.needQuantity, approved: v.approvedQuantity }));
  const kind = lines.every(l => l.approved >= l.need) ? 'confirmed' : lines.every(l => l.approved === 0) ? 'in_stock' : 'partly';
  return { kind, lines };
}
