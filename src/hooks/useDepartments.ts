import { useQuery } from '@tanstack/react-query';
import { withPending } from '@/data/sync';
import * as d from '@/data/departments';
import { currentUserId } from '@/lib/currentUser';

const EMPTY_ORG: d.OrganizationData = { members: [], departments: [], departmentStorages: [] };
const EMPTY_REQUESTS: d.RequestsData = { requests: [], lines: [], needs: [], reviews: [] };

/** The logged-in user's organization, role and departments they may enter requests for. */
export function useOrganization() {
  const userId = currentUserId();
  const { data = EMPTY_ORG } = useQuery({ queryKey: d.organizationKey, queryFn: withPending(d.organizationKey, d.fetchOrganization) });
  // Own row only: the device cache may still hold the rows of whoever was logged in before.
  const me = data.members.find(m => m.userId === userId);
  const departments = data.departments.filter(x => x.organizationId === me?.organizationId);
  const isAdmin = me?.role === 'admin';
  return {
    organizationId: me?.organizationId ?? null,
    isAdmin,
    /** The department this account works for (e.g. the prep kitchen's account); its list opens first. */
    ownDepartmentId: departments.some(x => x.id === me?.departmentId) ? me!.departmentId : null,
    departments,
    myDepartments: departments.filter(x => isAdmin || x.id === me?.departmentId),
    /** May link departments' raw materials to articles (whoever sends orders or edits articles). */
    canLink: isAdmin || !!me?.actions.some(a => a === 'send' || a === 'edit'),
    storagesOf: (departmentId: string) =>
      new Set((data.departmentStorages ?? []).filter(s => s.departmentId === departmentId).map(s => s.storageId)),
  };
}

export function useDepartmentRequests(): Required<d.RequestsData> {
  const { data = EMPTY_REQUESTS } = useQuery({ queryKey: d.requestsKey, queryFn: withPending(d.requestsKey, d.fetchRequests) });
  // A cache saved on the device by an older version has no needs or reviews yet.
  return { ...data, needs: data.needs ?? [], reviews: data.reviews ?? [] };
}

/** Links from raw materials to articles; only the buyer and admins can read them. */
export function useIngredientLinks() {
  const { data = [] } = useQuery({ queryKey: d.linksKey, queryFn: withPending(d.linksKey, d.fetchLinks) });
  return data;
}
