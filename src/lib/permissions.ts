import type { OrganizationData } from '@/data/departments';
import type { Action, Category } from '@/data/members';

export interface Permissions {
  /** The organization is loaded, so the rules below are the member's own. */
  loaded: boolean;
  /** Loaded, but this account is not a member of any organization. */
  outsider: boolean;
  isAdmin: boolean;
  can: (action: Action) => boolean;
  /** Area (category value) shown on the purchase list. */
  seesCategory: (value: string) => boolean;
  /** Storage shown on the purchase list (within the areas it sees). */
  seesStorage: (storageId: string | null | undefined) => boolean;
  /** Has a department, so the department list is theirs. */
  hasDepartment: boolean;
}

const ALL: Permissions = {
  loaded: false, outsider: false, isAdmin: false, hasDepartment: false,
  can: () => true, seesCategory: () => true, seesStorage: () => true,
};

/**
 * Admins see and do everything. A member sees the areas they were given (none: no purchase
 * list), within them the storages they were given (none: all of them), and does only the
 * actions they were given.
 */
export function resolvePermissions(org: OrganizationData | undefined, categories: Category[] | undefined, userId: string | null): Permissions {
  if (!org) return ALL;
  const me = org.members.find(m => m.userId === userId);
  if (!me) return { ...ALL, loaded: true, outsider: true, can: () => false, seesCategory: () => false, seesStorage: () => false };
  if (me.role === 'admin') return { ...ALL, loaded: true, isAdmin: true, hasDepartment: !!me.departmentId };
  const catIds = new Set((org.memberCategories ?? []).filter(c => c.userId === me.userId).map(c => c.id));
  const values = new Set((categories ?? []).filter(c => catIds.has(c.id)).map(c => c.value));
  const storages = new Set((org.memberStorages ?? []).filter(s => s.userId === me.userId).map(s => s.id));
  return {
    loaded: true, outsider: false, isAdmin: false, hasDepartment: !!me.departmentId,
    can: action => me.actions.includes(action),
    seesCategory: value => values.has(value),
    seesStorage: id => storages.size === 0 || (!!id && storages.has(id)),
  };
}
