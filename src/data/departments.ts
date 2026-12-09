/** Organization, departments and department requests: loaders and offline changes. */
import { supabase } from '@/integrations/supabase/client';
import type { DepartmentRequest, IngredientLink, RequestLine, RequestNeed, RequestReview } from '@/lib/departmentRequests';
import { defineMutation } from './sync';
import { check, ensureSession } from './errors';

export interface Member { organizationId: string; userId: string; role: 'admin' | 'member'; departmentId: string | null; actions: string[] }
export interface Department { id: string; organizationId: string; name: string; sortOrder: number }
export interface DepartmentStorage { organizationId: string; departmentId: string; storageId: string }
/** Areas (category ids) and storages a member may see; rows of member_categories / member_storages. */
export interface MemberVisibility { organizationId: string; userId: string; id: string }
export interface OrganizationData {
  members: Member[]; departments: Department[]; departmentStorages: DepartmentStorage[];
  memberCategories?: MemberVisibility[]; memberStorages?: MemberVisibility[];
}
/** `reviews` is missing in a cache saved on the device by an older version. */
export interface RequestsData { requests: DepartmentRequest[]; lines: RequestLine[]; needs: RequestNeed[]; reviews?: RequestReview[] }

export const organizationKey = ['organization'] as const;
export const requestsKey = ['department_requests'] as const;
export const linksKey = ['ingredient_links'] as const;

export async function fetchOrganization(): Promise<OrganizationData> {
  const [members, departments, storages, memberCategories, memberStorages] = await Promise.all([
    supabase.from('organization_members').select('*'),
    supabase.from('departments').select('*').order('sort_order').order('created_at'),
    supabase.from('department_storages').select('*'),
    supabase.from('member_categories').select('*'),
    supabase.from('member_storages').select('*'),
  ]);
  [members, departments, storages, memberCategories, memberStorages].forEach(check);
  return {
    memberCategories: (memberCategories.data ?? []).map(m => ({ organizationId: m.organization_id, userId: m.user_id, id: m.category_id })),
    memberStorages: (memberStorages.data ?? []).map(m => ({ organizationId: m.organization_id, userId: m.user_id, id: m.storage_id })),
    departmentStorages: (storages.data ?? []).map(s => ({
      organizationId: s.organization_id, departmentId: s.department_id, storageId: s.storage_id,
    })),
    members: (members.data ?? []).map(x => ({
      organizationId: x.organization_id, userId: x.user_id, role: x.role as Member['role'],
      departmentId: x.department_id, actions: x.actions,
    })),
    departments: (departments.data ?? []).map(d => ({
      id: d.id, organizationId: d.organization_id, name: d.name, sortOrder: d.sort_order,
    })),
  };
}

export async function fetchRequests(): Promise<RequestsData> {
  const [requests, lines, needs, reviews] = await Promise.all([
    supabase.from('department_requests').select('*').order('created_at'),
    supabase.from('department_request_lines').select('*'),
    supabase.from('department_request_needs').select('*'),
    supabase.from('department_request_reviews').select('*'),
  ]);
  check(requests);
  check(lines);
  check(needs);
  check(reviews);
  return {
    reviews: (reviews.data ?? []).map(v => ({
      requestId: v.request_id, articleId: v.article_id,
      needQuantity: Number(v.need_quantity), approvedQuantity: Number(v.approved_quantity),
    })),
    needs: (needs.data ?? []).map(n => ({
      requestId: n.request_id, ingredientKey: n.ingredient_key, name: n.name, unit: n.unit, quantity: Number(n.quantity),
    })),
    requests: (requests.data ?? []).map(r => ({
      id: r.id, organizationId: r.organization_id, departmentId: r.department_id, articleId: r.article_id,
      recipeId: r.recipe_id, quantity: Number(r.quantity),
      submittedQuantity: r.submitted_quantity === null ? null : Number(r.submitted_quantity),
      currentStock: r.current_stock === null ? null : Number(r.current_stock),
      status: r.status as DepartmentRequest['status'],
    })),
    lines: (lines.data ?? []).map(l => ({
      requestId: l.request_id, articleId: l.article_id,
      quantity: Number(l.quantity), clearedQuantity: Number(l.cleared_quantity),
    })),
  };
}

const departments = (fn: (d: Department[]) => Department[]) => (o: OrganizationData) => ({ ...o, departments: fn(o.departments) });
const requests = (fn: (r: DepartmentRequest[]) => DepartmentRequest[]) => (d: RequestsData) => ({ ...d, requests: fn(d.requests) });

function mergeLines(list: RequestLine[], changed: RequestLine[]): RequestLine[] {
  const keys = new Set(changed.map(l => `${l.requestId}/${l.articleId}`));
  return [...list.filter(l => !keys.has(`${l.requestId}/${l.articleId}`)), ...changed];
}
const lineRows = (lines: RequestLine[]) => lines.map(l => ({
  request_id: l.requestId, article_id: l.articleId, quantity: l.quantity, cleared_quantity: l.clearedQuantity,
}));

export const saveDepartment = defineMutation<Department>({
  name: 'departments.save',
  run: async d => {
    await ensureSession();
    check(await supabase.from('departments').upsert({ id: d.id, organization_id: d.organizationId, name: d.name, sort_order: d.sortOrder }));
  },
  apply: [{
    key: organizationKey,
    fn: (o: OrganizationData, d) => departments(list =>
      list.some(x => x.id === d.id) ? list.map(x => (x.id === d.id ? d : x)) : [...list, d])(o),
  }],
});

export const deleteDepartment = defineMutation<{ id: string }>({
  name: 'departments.delete',
  run: async ({ id }) => {
    await ensureSession();
    check(await supabase.from('departments').delete().eq('id', id));
  },
  apply: [
    {
      key: organizationKey,
      fn: (o: OrganizationData, { id }) => ({
        ...departments(list => list.filter(x => x.id !== id))(o),
        departmentStorages: o.departmentStorages.filter(s => s.departmentId !== id),
      }),
    },
    { key: requestsKey, fn: (d: RequestsData, { id }) => requests(list => list.filter(r => r.departmentId !== id))(d) },
  ],
});

/** Saves what the department typed. Does not change what the buyer sees. */
export const saveRequest = defineMutation<DepartmentRequest>({
  name: 'departmentRequests.save',
  run: async r => {
    await ensureSession();
    check(await supabase.from('department_requests').upsert({
      id: r.id, organization_id: r.organizationId, department_id: r.departmentId, article_id: r.articleId,
      recipe_id: r.recipeId ?? null,
      quantity: r.quantity, current_stock: r.currentStock ?? null,
    }));
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, r) => requests(list => list.some(x => x.id === r.id)
      ? list.map(x => (x.id === r.id && x.status !== 'ordered' ? { ...x, quantity: r.quantity, currentStock: r.currentStock ?? null } : x))
      : [...list, r])(d),
  }],
});

/** Which storages' articles a department's list shows. Sets (not toggles), so replaying is harmless. */
export const setDepartmentStorage = defineMutation<DepartmentStorage & { on: boolean }>({
  name: 'departmentStorages.set',
  run: async ({ organizationId, departmentId, storageId, on }) => {
    await ensureSession();
    check(on
      ? await supabase.from('department_storages').upsert(
        { organization_id: organizationId, department_id: departmentId, storage_id: storageId }, { ignoreDuplicates: true })
      : await supabase.from('department_storages').delete().eq('department_id', departmentId).eq('storage_id', storageId));
  },
  apply: [{
    key: organizationKey,
    fn: (o: OrganizationData, { organizationId, departmentId, storageId, on }) => {
      const rest = o.departmentStorages.filter(s => s.departmentId !== departmentId || s.storageId !== storageId);
      return { ...o, departmentStorages: on ? [...rest, { organizationId, departmentId, storageId }] : rest };
    },
  }],
});

export const deleteRequest = defineMutation<{ id: string }>({
  name: 'departmentRequests.delete',
  run: async ({ id }) => {
    await ensureSession();
    check(await supabase.from('department_requests').delete().eq('id', id).neq('status', 'ordered'));
  },
  apply: [{ key: requestsKey, fn: (d: RequestsData, { id }) => requests(list => list.filter(r => r.id !== id || r.status === 'ordered'))(d) }],
});

/** "Oddaj": from here on the buyer sees these quantities. Zero withdraws the request. */
/** For a planned product, the raw materials it needs, computed by the department (see planNeeds). */
type SubmitItem = { id: string; quantity: number; needs?: Omit<RequestNeed, 'requestId'>[] };

export const submitRequests = defineMutation<{ items: SubmitItem[]; at: string }>({
  name: 'departmentRequests.submit',
  run: async ({ items, at }) => {
    await ensureSession();
    for (const { id, quantity, needs } of items) {
      const table = supabase.from('department_requests');
      if (quantity <= 0) {
        check(await table.delete().eq('id', id).neq('status', 'ordered'));
        continue;
      }
      check(await table.update({ quantity, submitted_quantity: quantity, status: 'submitted', submitted_at: at }).eq('id', id).neq('status', 'ordered'));
      if (needs) {
        check(await supabase.from('department_request_needs').delete().eq('request_id', id));
        if (needs.length) {
          check(await supabase.from('department_request_needs').insert(needs.map(n => ({
            request_id: id, ingredient_key: n.ingredientKey, name: n.name, unit: n.unit, quantity: n.quantity,
          }))));
        }
      }
    }
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, { items }) => {
      const replaced = new Set(items.filter(i => i.needs || i.quantity <= 0).map(i => i.id));
      // A new quantity needs a new decision (the database does the same, see the reviews migration).
      const changed = new Set(items.filter(i => d.requests.find(r => r.id === i.id)?.submittedQuantity !== i.quantity).map(i => i.id));
      return {
        reviews: (d.reviews ?? []).filter(v => !changed.has(v.requestId)),
        ...requests(list => list.flatMap(r => {
          const item = items.find(i => i.id === r.id);
          if (!item || r.status === 'ordered') return [r];
          return item.quantity > 0
            ? [{ ...r, quantity: item.quantity, submittedQuantity: item.quantity, status: 'submitted' as const }]
            : [];
        }))(d),
        needs: [
          ...(d.needs ?? []).filter(n => !replaced.has(n.requestId)),
          ...items.flatMap(i => (i.quantity > 0 ? (i.needs ?? []).map(n => ({ ...n, requestId: i.id })) : [])),
        ],
      };
    },
  }],
});

export async function fetchLinks(): Promise<IngredientLink[]> {
  const res = await supabase.from('ingredient_links').select('*');
  check(res);
  return (res.data ?? []).map(l => ({ ingredientKey: l.ingredient_key, unit: l.unit, articleId: l.article_id, factor: Number(l.factor) }));
}

/** The buyer says once which article a raw material means. */
export const saveLink = defineMutation<IngredientLink & { organizationId: string }>({
  name: 'ingredientLinks.save',
  run: async ({ organizationId, ingredientKey, unit, articleId, factor }) => {
    await ensureSession();
    check(await supabase.from('ingredient_links').upsert(
      { organization_id: organizationId, ingredient_key: ingredientKey, unit, article_id: articleId, factor },
      { onConflict: 'organization_id,ingredient_key,unit' }));
  },
  apply: [{
    key: linksKey,
    fn: (list: IngredientLink[], { ingredientKey, unit, articleId, factor }) => [
      ...list.filter(l => l.ingredientKey !== ingredientKey || l.unit !== unit), { ingredientKey, unit, articleId, factor },
    ],
  }],
});

/** An order went out to a supplier: remember which part of which request it covered. */
export const markOrdered = defineMutation<{ lines: RequestLine[]; at: string }>({
  name: 'departmentRequests.ordered',
  run: async ({ lines, at }) => {
    await ensureSession();
    check(await supabase.from('department_request_lines').upsert(lineRows(lines)));
    const ids = [...new Set(lines.map(l => l.requestId))];
    check(await supabase.from('department_requests').update({ status: 'ordered', ordered_at: at }).in('id', ids).eq('status', 'submitted'));
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, { lines }) => {
      const ids = new Set(lines.map(l => l.requestId));
      return {
        ...d,
        requests: d.requests.map(r => (ids.has(r.id) && r.status === 'submitted' ? { ...r, status: 'ordered' as const } : r)),
        lines: mergeLines(d.lines, lines),
      };
    },
  }],
});

/** "Nova nabava" for department requests (see newOrderRound). */
export const startNewRound = defineMutation<{ remove: string[]; keep: RequestLine[]; reject?: string[] }>({
  name: 'departmentRequests.newRound',
  run: async ({ remove, keep, reject = [] }) => {
    await ensureSession();
    if (keep.length) check(await supabase.from('department_request_lines').upsert(lineRows(keep)));
    // Turned down in full: closed like an ordered request, so "Nova nabava" may remove it.
    if (reject.length) check(await supabase.from('department_requests').update({ status: 'ordered' }).in('id', reject).eq('status', 'submitted'));
    if (remove.length) check(await supabase.from('department_requests').delete().in('id', remove).eq('status', 'ordered'));
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, { remove, keep }) => ({
      needs: (d.needs ?? []).filter(n => !remove.includes(n.requestId)),
      requests: d.requests.filter(r => !remove.includes(r.id)),
      lines: mergeLines(d.lines, keep).filter(l => !remove.includes(l.requestId)),
      reviews: (d.reviews ?? []).filter(v => !remove.includes(v.requestId)),
    }),
  }],
});

/** The buyer's decisions on submitted requests: how much of each raw material to order (0: in stock). */
export const saveReviews = defineMutation<{ reviews: RequestReview[] }>({
  name: 'departmentRequests.review',
  run: async ({ reviews }) => {
    await ensureSession();
    check(await supabase.from('department_request_reviews').upsert(reviews.map(v => ({
      request_id: v.requestId, article_id: v.articleId, need_quantity: v.needQuantity,
      approved_quantity: v.approvedQuantity, reviewed_at: new Date().toISOString(),
    }))));
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, { reviews }) => {
      const keys = new Set(reviews.map(v => `${v.requestId}/${v.articleId}`));
      return { ...d, reviews: [...(d.reviews ?? []).filter(v => !keys.has(`${v.requestId}/${v.articleId}`)), ...reviews] };
    },
  }],
});

/** Takes decisions back: the items wait for review again. */
export const clearReviews = defineMutation<{ keys: { requestId: string; articleId: string }[] }>({
  name: 'departmentRequests.unreview',
  run: async ({ keys }) => {
    await ensureSession();
    for (const k of keys) {
      check(await supabase.from('department_request_reviews').delete().eq('request_id', k.requestId).eq('article_id', k.articleId));
    }
  },
  apply: [{
    key: requestsKey,
    fn: (d: RequestsData, { keys }) => {
      const gone = new Set(keys.map(k => `${k.requestId}/${k.articleId}`));
      return { ...d, reviews: (d.reviews ?? []).filter(v => !gone.has(`${v.requestId}/${v.articleId}`)) };
    },
  }],
});
