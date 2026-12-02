import { useQuery } from '@tanstack/react-query';
import { withPending } from '@/data/sync';
import * as d from '@/data/departments';
import { currentUserId } from '@/lib/currentUser';

const EMPTY_ORG: d.OrganizationData = { members: [], departments: [], departmentStorages: [] };
const EMPTY_REQUESTS: d.RequestsData = { requests: [], lines: [] };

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
    departments,
    myDepartments: departments.filter(x => isAdmin || x.id === me?.departmentId),
    storagesOf: (departmentId: string) =>
      new Set((data.departmentStorages ?? []).filter(s => s.departmentId === departmentId).map(s => s.storageId)),
  };
}

export function useDepartmentRequests(): d.RequestsData {
  const { data = EMPTY_REQUESTS } = useQuery({ queryKey: d.requestsKey, queryFn: withPending(d.requestsKey, d.fetchRequests) });
  return data;
}
