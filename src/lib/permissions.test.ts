import { describe, it, expect } from 'vitest';
import { resolvePermissions } from './permissions';
import type { OrganizationData } from '@/data/departments';

const cats = [
  { id: 'c1', organizationId: 'o', value: 'hrana', label: 'Hrana', sortOrder: 0, archived: false },
  { id: 'c2', organizationId: 'o', value: 'pijaca', label: 'Pijača', sortOrder: 1, archived: false },
];
const org = (over: Partial<OrganizationData> = {}): OrganizationData => ({
  members: [
    { organizationId: 'o', userId: 'admin', role: 'admin', departmentId: null, actions: [] },
    { organizationId: 'o', userId: 'cook', role: 'member', departmentId: 'prip', actions: ['stock'] },
  ],
  departments: [], departmentStorages: [], memberCategories: [], memberStorages: [], ...over,
});

describe('permissions', () => {
  it('allow everything until the organization is loaded, so nobody is locked out', () => {
    const p = resolvePermissions(undefined, undefined, 'cook');
    expect(p.loaded).toBe(false);
    expect(p.can('send')).toBe(true);
    expect(p.seesCategory('hrana')).toBe(true);
  });
  it('give admins everything', () => {
    const p = resolvePermissions(org(), cats, 'admin');
    expect([p.isAdmin, p.can('new_order'), p.seesCategory('pijaca'), p.seesStorage('x')]).toEqual([true, true, true, true]);
  });
  it('give a new member nothing but what was set', () => {
    const p = resolvePermissions(org(), cats, 'cook');
    expect([p.can('stock'), p.can('send'), p.seesCategory('hrana'), p.hasDepartment]).toEqual([true, false, false, true]);
  });
  it('limit a member to given areas, and to given storages within them', () => {
    const o = org({ memberCategories: [{ organizationId: 'o', userId: 'cook', id: 'c1' }] });
    expect(resolvePermissions(o, cats, 'cook').seesCategory('hrana')).toBe(true);
    expect(resolvePermissions(o, cats, 'cook').seesCategory('pijaca')).toBe(false);
    expect(resolvePermissions(o, cats, 'cook').seesStorage('any')).toBe(true);
    const s = org({ ...o, memberCategories: o.memberCategories, memberStorages: [{ organizationId: 'o', userId: 'cook', id: 's1' }] });
    expect(resolvePermissions(s, cats, 'cook').seesStorage('s1')).toBe(true);
    expect(resolvePermissions(s, cats, 'cook').seesStorage('s2')).toBe(false);
    expect(resolvePermissions(s, cats, 'cook').seesStorage(null)).toBe(false);
  });
  it('mark an account that is not a member', () => {
    const p = resolvePermissions(org(), cats, 'stranger');
    expect([p.outsider, p.can('stock'), p.seesCategory('hrana')]).toEqual([true, false, false]);
  });
});
