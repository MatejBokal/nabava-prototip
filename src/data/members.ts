/** Members of the organization, what each may see and do, and the shared areas (categories). */
import { supabase } from '@/integrations/supabase/client';
import { defineMutation, queryClient } from './sync';
import { check, ensureSession } from './errors';
import { organizationKey, type Member, type OrganizationData } from './departments';

export const ACTIONS = ['stock', 'send', 'edit', 'templates', 'new_order', 'inventory'] as const;
export type Action = typeof ACTIONS[number];
export const ACTION_LABELS: Record<Action, string> = {
  stock: 'Vnaša zalogo in količine',
  send: 'Pošilja naročila in povezuje sestavine',
  edit: 'Ureja artikle, dobavitelje in skladišča',
  templates: 'Ureja sporočila dobaviteljem',
  new_order: 'Pritisne »Nova nabava«',
  inventory: 'Dela inventuro',
};

export interface Category { id: string; organizationId: string; value: string; label: string; sortOrder: number; archived: boolean }
export interface MemberArea { organizationId: string; userId: string; id: string }
export interface DirectoryEntry { userId: string; email: string; lastSignInAt: string | null }

export const categoriesKey = ['categories'] as const;
export const directoryKey = (org: string) => ['member_directory', org] as const;

export async function fetchCategories(): Promise<Category[]> {
  const res = await supabase.from('categories').select('*').order('sort_order').order('created_at');
  check(res);
  return (res.data ?? []).map(c => ({
    id: c.id, organizationId: c.organization_id, value: c.value, label: c.label, sortOrder: c.sort_order, archived: c.archived,
  }));
}

/** E-mails of the members; only admins get them. Needs a connection. */
export async function fetchDirectory(org: string): Promise<DirectoryEntry[]> {
  const res = await supabase.rpc('member_directory', { org });
  check(res);
  return (res.data ?? []).map(d => ({ userId: d.user_id, email: d.email, lastSignInAt: d.last_sign_in_at }));
}

/** Adds an existing account (created in the Supabase dashboard) as a member who sees nothing yet. */
export async function addMemberByEmail(org: string, email: string): Promise<void> {
  await ensureSession();
  check(await supabase.rpc('add_member_by_email', { org, member_email: email }));
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: organizationKey }),
    queryClient.invalidateQueries({ queryKey: directoryKey(org) }),
  ]);
}

const patchMember = (o: OrganizationData, userId: string, patch: Partial<Member>) =>
  ({ ...o, members: o.members.map(m => (m.userId === userId ? { ...m, ...patch } : m)) });

export const updateMember = defineMutation<{ organizationId: string; userId: string; updates: Partial<Pick<Member, 'role' | 'departmentId' | 'actions'>> }>({
  name: 'members.update',
  run: async ({ organizationId, userId, updates }) => {
    await ensureSession();
    const row: { role?: string; department_id?: string | null; actions?: string[] } = {};
    if (updates.role !== undefined) row.role = updates.role;
    if (updates.departmentId !== undefined) row.department_id = updates.departmentId;
    if (updates.actions !== undefined) row.actions = updates.actions;
    check(await supabase.from('organization_members').update(row).eq('organization_id', organizationId).eq('user_id', userId));
  },
  apply: [{ key: organizationKey, fn: (o: OrganizationData, { userId, updates }) => patchMember(o, userId, updates) }],
});

export const removeMember = defineMutation<{ organizationId: string; userId: string }>({
  name: 'members.remove',
  run: async ({ organizationId, userId }) => {
    await ensureSession();
    check(await supabase.from('organization_members').delete().eq('organization_id', organizationId).eq('user_id', userId));
  },
  apply: [{
    key: organizationKey,
    fn: (o: OrganizationData, { userId }) => ({
      ...o,
      members: o.members.filter(m => m.userId !== userId),
      memberCategories: (o.memberCategories ?? []).filter(m => m.userId !== userId),
      memberStorages: (o.memberStorages ?? []).filter(m => m.userId !== userId),
    }),
  }],
});

/** Gives or takes one area or storage from a member. Sets (not toggles), so replaying is harmless. */
export const setMemberArea = defineMutation<MemberArea & { kind: 'category' | 'storage'; on: boolean }>({
  name: 'members.setArea',
  run: async ({ organizationId, userId, id, kind, on }) => {
    await ensureSession();
    const key = { organization_id: organizationId, user_id: userId };
    if (kind === 'category') {
      check(on
        ? await supabase.from('member_categories').upsert({ ...key, category_id: id }, { ignoreDuplicates: true })
        : await supabase.from('member_categories').delete().match({ ...key, category_id: id }));
    } else {
      check(on
        ? await supabase.from('member_storages').upsert({ ...key, storage_id: id }, { ignoreDuplicates: true })
        : await supabase.from('member_storages').delete().match({ ...key, storage_id: id }));
    }
  },
  apply: [{
    key: organizationKey,
    fn: (o: OrganizationData, { organizationId, userId, id, kind, on }) => {
      const field = kind === 'category' ? 'memberCategories' : 'memberStorages';
      const rest = (o[field] ?? []).filter(m => m.userId !== userId || m.id !== id);
      return { ...o, [field]: on ? [...rest, { organizationId, userId, id }] : rest };
    },
  }],
});

export const saveCategory = defineMutation<Category>({
  name: 'categories.save',
  run: async c => {
    await ensureSession();
    check(await supabase.from('categories').upsert({
      id: c.id, organization_id: c.organizationId, value: c.value, label: c.label, sort_order: c.sortOrder, archived: c.archived,
    }));
  },
  apply: [{
    key: categoriesKey,
    fn: (list: Category[], c) => (list.some(x => x.id === c.id) ? list.map(x => (x.id === c.id ? c : x)) : [...list, c]),
  }],
});
