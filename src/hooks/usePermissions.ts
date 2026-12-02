import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { withPending } from '@/data/sync';
import * as d from '@/data/departments';
import { categoriesKey, fetchCategories, type Action } from '@/data/members';
import { currentUserId } from '@/lib/currentUser';
import { resolvePermissions } from '@/lib/permissions';

/**
 * What the logged-in user may see and do. Until the organization is loaded (e.g. first start
 * without signal) everything is allowed, as before, so nobody is locked out by a failed load.
 */
export function usePermissions() {
  const { data: org, isSuccess } = useQuery({ queryKey: d.organizationKey, queryFn: withPending(d.organizationKey, d.fetchOrganization) });
  const { data: categories } = useQuery({ queryKey: categoriesKey, queryFn: withPending(categoriesKey, fetchCategories) });
  const userId = currentUserId();
  return useMemo(() => resolvePermissions(isSuccess ? org : undefined, categories, userId), [isSuccess, org, categories, userId]);
}

export type { Action };
