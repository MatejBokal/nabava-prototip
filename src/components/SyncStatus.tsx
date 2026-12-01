import { useSyncExternalStore } from 'react';
import { onlineManager, useMutationState } from '@tanstack/react-query';
import { CloudOff, RefreshCw } from 'lucide-react';
import { changesLabel } from '@/lib/changesLabel';

function useOnline() {
  return useSyncExternalStore(
    cb => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  );
}

/**
 * Thin strip shown only when it matters: no signal, or changes that could not be saved yet.
 * Everything typed is kept on the device and saved automatically when the signal returns.
 */
export function SyncStatus() {
  const online = useOnline();
  const pending = useMutationState({ filters: { status: 'pending' }, select: m => m.state.failureCount });
  const waiting = pending.length;
  const struggling = pending.some(failures => failures > 0);

  if (online && !struggling) return null;

  const text = !online
    ? `Brez povezave${waiting ? ` · ${changesLabel(waiting)} na shranjevanje` : ' · spremembe se shranijo, ko bo povezava'}`
    : `Slaba povezava · ${changesLabel(waiting)} na shranjevanje`;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-1.5 px-3 py-1 text-xs font-medium bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100"
    >
      {online ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CloudOff className="w-3.5 h-3.5" />}
      <span>{text}</span>
    </div>
  );
}
