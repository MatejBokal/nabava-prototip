/**
 * Offline-safe data layer.
 *
 * - Every table is a TanStack query. The whole cache (data + changes not yet saved) is kept
 *   in IndexedDB on the device, so the app opens with data and nothing typed is lost when
 *   there is no signal, the tab is closed or the phone kills the browser.
 * - Every change is an "offline mutation" (see defineMutation): it is applied to the screen
 *   at once, then queued. Queued changes go out one by one, in the order they were made,
 *   and are retried until the database accepts them.
 * - Data loaded from the server always gets the still-queued changes re-applied on top, so
 *   a refresh never shows (or brings back) values that were already changed on the device.
 */
import { MutationCache, QueryClient, hashKey, onlineManager, type Mutation, type QueryKey } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';
import { toast } from '@/hooks/use-toast';
import { isTransient } from './errors';

/** How long data and unsaved changes are kept on the device. */
export const MAX_AGE = 1000 * 60 * 60 * 24 * 30;
/** Bump when the shape of cached data changes; old caches are then dropped. */
export const CACHE_BUSTER = 'nabava-v1';
/** All changes share one queue, so they reach the database in the order they were made. */
const SYNC_SCOPE = 'nabava-sync';

export interface ApplyRule<V> {
  key: QueryKey;
  /** Pure and repeatable: applying the same change twice gives the same result. */
  fn: (data: never, vars: V) => unknown;
}

export interface OfflineMutationDef<V> {
  name: string;
  /** Writes to the database; throws (see errors.ts `check`) when it fails. */
  run: (vars: V) => Promise<void>;
  /** How the change shows on screen before (and until) it is saved. */
  apply?: ApplyRule<V>[];
  /** Other cached tables to reload once saved (e.g. rows removed by a cascade). */
  invalidate?: QueryKey[];
}

// Each definition has its own data and variable types; stored together they are only called
// with values made for them, hence the `never` casts below.
const registry = new Map<string, OfflineMutationDef<never>>();

type AnyMutation = Mutation<unknown, unknown, unknown, unknown>;
const defOf = (m: AnyMutation) => registry.get(String(m.options.mutationKey?.[0]));
const touchedKeys = (def: OfflineMutationDef<never>) => [
  ...(def.apply?.map(a => a.key) ?? []),
  ...(def.invalidate ?? []),
];

function applyToCache(def: OfflineMutationDef<never>, vars: unknown) {
  for (const rule of def.apply ?? []) {
    queryClient.setQueryData(rule.key, (d: unknown) => (d === undefined ? d : rule.fn(d as never, vars as never)));
  }
}

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onMutate: (vars, mutation) => {
      const def = defOf(mutation as AnyMutation);
      if (def) applyToCache(def, vars);
    },
    onError: (error, _vars, _ctx, mutation) => {
      if (!defOf(mutation as AnyMutation)) return;
      toast({
        title: 'Sprememba ni bila shranjena',
        description: error instanceof Error ? error.message : String(error),
        variant: 'destructive',
      });
    },
    onSettled: (_data, _error, _vars, _ctx, mutation) => {
      const def = defOf(mutation as AnyMutation);
      if (!def) return;
      // Reload what this change touched, unless more changes to the same data are still queued.
      const others = pendingMutations().filter(m => m !== mutation);
      for (const key of touchedKeys(def)) {
        const h = hashKey(key);
        const busy = others.some(m => {
          const d = defOf(m);
          return d ? touchedKeys(d).some(k => hashKey(k) === h) : false;
        });
        if (!busy) queryClient.invalidateQueries({ queryKey: key });
      }
    },
  }),
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      // Never drop cached tables (there are only a few). Must be >= MAX_AGE to be persisted, and
      // MAX_AGE itself is too large for setTimeout (over ~24.8 days it fires immediately).
      gcTime: Infinity,
      retry: 2,
    },
    mutations: {
      networkMode: 'online',
      gcTime: 1000 * 60,
      // No signal / server hiccup: keep trying for as long as it takes. Real rejection: give up.
      retry: (failureCount, error) => isTransient(error) || failureCount < 2,
      retryDelay: attempt => Math.min(1000 * 2 ** attempt, 30_000),
    },
  },
});

function pendingMutations(): AnyMutation[] {
  return queryClient.getMutationCache().getAll().filter(m => m.state.status === 'pending') as AnyMutation[];
}

/**
 * Registers a kind of change and returns the function that makes one.
 * The returned promise resolves as soon as the change is on screen and queued, not when it
 * reaches the database, so callers never hang while offline.
 */
export function defineMutation<V>(def: OfflineMutationDef<V>): (vars: V) => Promise<void> {
  registry.set(def.name, def as OfflineMutationDef<never>);
  queryClient.setMutationDefaults([def.name], { mutationFn: def.run as (v: unknown) => Promise<void>, scope: { id: SYNC_SCOPE } });
  return async (vars: V) => {
    const mutation = queryClient.getMutationCache().build(queryClient, { mutationKey: [def.name] });
    mutation.execute(vars).catch(() => undefined); // errors are reported by the cache's onError
  };
}

/** Loads a table and re-applies every change still waiting to be saved. */
export function withPending<T>(key: QueryKey, fetcher: () => Promise<T>): () => Promise<T> {
  const h = hashKey(key);
  return async () => {
    let data = await fetcher();
    for (const m of pendingMutations()) {
      const def = defOf(m);
      for (const rule of def?.apply ?? []) {
        if (hashKey(rule.key) === h) data = rule.fn(data as never, m.state.variables as never) as Awaited<T>;
      }
    }
    return data;
  };
}

/** Starts every queued change, including ones restored from the device after a restart. */
export function resumePendingWrites(): void {
  for (const m of pendingMutations()) m.continue().catch(() => undefined);
}

/** Waits (briefly) for queued changes to be saved. Returns at once when offline. */
export async function waitForSync(timeoutMs = 3000): Promise<void> {
  if (!onlineManager.isOnline() || pendingMutations().length === 0) return;
  await new Promise<void>(resolve => {
    const timer = setTimeout(done, timeoutMs);
    const unsubscribe = queryClient.getMutationCache().subscribe(() => {
      if (pendingMutations().length === 0) done();
    });
    function done() {
      clearTimeout(timer);
      unsubscribe();
      resolve();
    }
  });
}

export function pendingWriteCount(): number {
  return pendingMutations().length;
}

// ---------------------------------------------------------------------------------------------
// Device storage (IndexedDB). Writes are coalesced, and flushed right away when the app is
// hidden or closed, which is when a phone may kill it.

const STORAGE_KEY = 'nabava-query-cache';
const hasIDB = typeof indexedDB !== 'undefined';
let queued: PersistedClient | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function writeNow() {
  if (timer) clearTimeout(timer);
  timer = undefined;
  const client = queued;
  queued = undefined;
  if (!client || !hasIDB) return;
  set(STORAGE_KEY, JSON.stringify(client)).catch(err => console.error('Shranjevanje na napravo ni uspelo', err));
}

export const persister: Persister = {
  persistClient(client) {
    queued = client;
    if (!timer) timer = setTimeout(writeNow, 150);
  },
  async restoreClient() {
    if (!hasIDB) return undefined;
    const raw = await get<string>(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedClient) : undefined;
  },
  async removeClient() {
    if (hasIDB) await del(STORAGE_KEY);
  },
};

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writeNow();
  });
  window.addEventListener('pagehide', writeNow);
}

export const persistOptions = {
  persister,
  maxAge: MAX_AGE,
  buster: CACHE_BUSTER,
  dehydrateOptions: {
    // Keep every change that has not reached the database yet, not only the paused ones.
    shouldDehydrateMutation: (m: AnyMutation) => m.state.status === 'pending',
  },
};
