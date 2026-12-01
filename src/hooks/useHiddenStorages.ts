import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchHiddenStorages, type HiddenStorage } from '@/data/tables';
import * as m from '@/data/mutations';
import { currentUserId } from '@/lib/currentUser';

const LEGACY_PREFIX = 'nabavni-hidden-st-';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Takes over (and removes) the choices that older versions kept only on this device. */
export function takeLegacyHidden(): string[] {
  const ids = new Set<string>();
  try {
    for (const key of Object.keys(localStorage).filter(k => k.startsWith(LEGACY_PREFIX))) {
      try {
        for (const id of JSON.parse(localStorage.getItem(key) || '[]')) {
          if (typeof id === 'string' && UUID.test(id)) ids.add(id);
        }
      } catch { /* unreadable old value */ }
      localStorage.removeItem(key);
    }
  } catch { /* no device storage */ }
  return [...ids];
}

/** Hidden storages of the logged-in user, saved with their account (all devices, permanently). */
export function useHiddenStorages() {
  const userId = currentUserId();
  const { data } = useQuery({
    queryKey: keys.hiddenStorages,
    queryFn: withPending(keys.hiddenStorages, fetchHiddenStorages),
  });
  // Filtered by user: the device cache may still hold the rows of whoever was logged in before.
  const hidden = useMemo(
    () => new Set((data ?? []).filter(h => h.userId === userId).map(h => h.storageId)),
    [data, userId],
  );

  const loaded = data !== undefined;
  useEffect(() => {
    if (!loaded || !userId) return;
    takeLegacyHidden().forEach(storageId => m.setStorageHidden({ userId, storageId, hidden: true }));
  }, [loaded, userId]);

  const toggle = (storageId: string) => {
    if (!userId) return;
    // Without this, a tap before the first load (e.g. offline) would not show on screen.
    queryClient.setQueryData<HiddenStorage[]>(keys.hiddenStorages, d => d ?? []);
    m.setStorageHidden({ userId, storageId, hidden: !hidden.has(storageId) });
  };

  return { hidden, toggle };
}
