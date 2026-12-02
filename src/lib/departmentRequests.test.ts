import { describe, it, expect } from 'vitest';
import { computeRecipeDemand, explode, type RecipeLine } from './recipes';
import { addRequestDemand, demandByOrigin, linesForSend, newOrderRound, requestNeeds, unlinkedNeeds, type DepartmentRequest, type RequestLine } from './departmentRequests';

const line = (parentArticleId: string, ingredientArticleId: string, quantity: number): RecipeLine =>
  ({ id: `${parentArticleId}-${ingredientArticleId}`, parentArticleId, ingredientArticleId, quantity });
// burger sauce = 0.5 mayo + 0.2 tomato; mayo = 0.8 oil + 2 eggs
const recipes = [line('omaka', 'majoneza', 0.5), line('omaka', 'paradižnik', 0.2), line('majoneza', 'olje', 0.8), line('majoneza', 'jajca', 2)];
const none = new Set<string>();
const req = (over: Partial<DepartmentRequest> = {}): DepartmentRequest => ({
  id: 'r1', organizationId: 'o', departmentId: 'prip', articleId: 'omaka', quantity: 10, submittedQuantity: 10, status: 'submitted', ...over,
});
const total = (requests: DepartmentRequest[], lines: RequestLine[] = [], excluded = none) =>
  Object.fromEntries([...addRequestDemand(new Map(), recipes, requests, lines, excluded)].map(([k, v]) => [k, v.total]));

describe('multi-level recipes', () => {
  it('counts ingredients of ingredients', () => {
    const d = computeRecipeDemand(recipes, id => (id === 'omaka' ? 10 : 0));
    expect(d.get('majoneza')!.total).toBe(5);
    expect(d.get('olje')!.total).toBe(4);
    expect(d.get('jajca')!.total).toBe(10);
  });
  it('does not ask for what goes into an ingredient that is in stock', () => {
    const d = computeRecipeDemand(recipes, id => (id === 'omaka' ? 10 : 0), new Set(['majoneza']));
    expect(d.has('olje')).toBe(false);
    expect(d.get('paradižnik')!.total).toBe(2);
  });
  it('stops at a recipe that leads back to itself', () => {
    const seen: string[] = [];
    explode([line('a', 'b', 1), line('b', 'a', 1)], 'a', 1, none, id => seen.push(id));
    expect(seen).toEqual(['a', 'b']);
  });
});

describe('department requests', () => {
  it('become raw materials only, and only after Oddaj', () => {
    expect(total([req()])).toEqual({ paradižnik: 2, olje: 4, jajca: 10 });
    expect(total([req({ status: 'draft', submittedQuantity: null })])).toEqual({});
  });
  it('show the buyer the submitted quantity while the department is typing a new one', () => {
    expect(total([req({ quantity: 99 })]).olje).toBe(4);
  });
  it('add up with raw materials entered directly, split per department', () => {
    const d = addRequestDemand(new Map(), recipes, [
      req(), req({ id: 'r2', articleId: 'paradižnik', submittedQuantity: 2 }), req({ id: 'r3', departmentId: 'bar', articleId: 'paradižnik', submittedQuantity: 1 }),
    ], [], none).get('paradižnik')!;
    expect(d.total).toBe(5);
    expect(demandByOrigin(d)).toEqual([{ departmentId: 'prip', qty: 4 }, { departmentId: 'bar', qty: 1 }]);
  });
  it('keep the order the same when it is sent again', () => {
    const lines = linesForSend(recipes, [req()], [], none, new Set(['olje']));
    expect(lines).toEqual([{ requestId: 'r1', articleId: 'olje', quantity: 4, clearedQuantity: 0 }]);
    expect(total([req({ status: 'ordered' })], lines).olje).toBe(4);
  });
  it('Nova nabava removes fully ordered requests', () => {
    const lines = linesForSend(recipes, [req()], [], none, new Set(['olje', 'jajca', 'paradižnik']));
    expect(newOrderRound(recipes, [req({ status: 'ordered' })], lines, none).remove).toEqual(['r1']);
  });
  it('Nova nabava keeps what was not ordered yet', () => {
    expect(newOrderRound(recipes, [req()], [], none)).toEqual({ remove: [], keep: [] });
    const lines = linesForSend(recipes, [req()], [], none, new Set(['olje']));
    const round = newOrderRound(recipes, [req({ status: 'ordered' })], lines, none);
    expect(round.remove).toEqual([]);
    expect(total([req({ status: 'ordered' })], round.keep)).toEqual({ paradižnik: 2, jajca: 10 });
  });
  it('Nova nabava counts what was in stock as done', () => {
    const inStock = new Set(['jajca', 'paradižnik']);
    const lines = linesForSend(recipes, [req()], [], inStock, new Set(['olje', 'jajca', 'paradižnik']));
    expect(lines.map(l => l.articleId)).toEqual(['olje']);
    expect(newOrderRound(recipes, [req({ status: 'ordered' })], lines, inStock).remove).toEqual(['r1']);
  });
  it('a second round finishes a partly ordered request', () => {
    const r = req({ status: 'ordered' });
    const first = newOrderRound(recipes, [r], linesForSend(recipes, [r], [], none, new Set(['olje'])), none).keep;
    const second = linesForSend(recipes, [r], first, none, new Set(['olje', 'jajca', 'paradižnik']));
    expect(second.map(l => l.articleId).sort()).toEqual(['jajca', 'paradižnik']);
    expect(newOrderRound(recipes, [r], [...first, ...second], none).remove).toEqual(['r1']);
  });
  it('need nothing when withdrawn', () => {
    expect(requestNeeds(recipes, req({ submittedQuantity: 0 }), none).size).toBe(0);
  });
});

describe('planned products (computed needs and links)', () => {
  const plan = req({ id: 'p', articleId: null, recipeId: 'sauce', submittedQuantity: 20 });
  const needs = [
    { requestId: 'p', ingredientKey: 'med', name: 'Med', unit: 'g', quantity: 4740 },
    { requestId: 'p', ingredientKey: 'olje', name: 'Olje', unit: 'l', quantity: 10.4 },
  ];
  const links = [{ ingredientKey: 'med', unit: 'g', articleId: 'med-kg', factor: 0.001 }];
  const ctx = { recipes: [], needs, links };

  it('reach the buyer through the links, in the article unit', () => {
    expect(Object.fromEntries(addRequestDemand(new Map(), ctx, [plan], [], none))).toEqual({
      'med-kg': { total: 4.74, sources: [{ parentArticleId: '', qty: 4.74, departmentId: 'prip' }] },
    });
  });
  it('list what is not linked yet, once per raw material', () => {
    const other = req({ id: 'q', articleId: null, departmentId: 'bar', submittedQuantity: 1 });
    expect(unlinkedNeeds({ ...ctx, needs: [...needs, { ...needs[1], requestId: 'q', quantity: 1 }] }, [plan, other])).toEqual([
      { ingredientKey: 'olje', unit: 'l', name: 'Olje', quantity: 11.4, departmentIds: ['prip', 'bar'] },
    ]);
    expect(unlinkedNeeds(ctx, [{ ...plan, status: 'draft' }])).toEqual([]);
  });
  it('a plan with something unlinked stays after Nova nabava', () => {
    const ordered = { ...plan, status: 'ordered' as const };
    const sent = linesForSend(ctx, [ordered], [], none, new Set(['med-kg']));
    expect(newOrderRound(ctx, [ordered], sent, none).remove).toEqual([]);
    const allLinked = { ...ctx, links: [...links, { ingredientKey: 'olje', unit: 'l', articleId: 'olje', factor: 1 }] };
    const all = linesForSend(allLinked, [ordered], [], none, new Set(['med-kg', 'olje']));
    expect(newOrderRound(allLinked, [ordered], all, none).remove).toEqual(['p']);
  });
});
