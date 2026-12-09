import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { withPending } from '@/data/sync';
import { keys, fetchArticles, fetchStorageTypes } from '@/data/tables';
import * as inv from '@/data/inventory';
import { EMPTY_SHELF, type Shelf } from '@/lib/inventory';

/** Everything the inventory screen reads: articles, storages, shelf data, counts and history. */
export function useInventory() {
  const { data: articles = [] } = useQuery({ queryKey: keys.articles, queryFn: withPending(keys.articles, fetchArticles) });
  const { data: storages = [] } = useQuery({ queryKey: keys.storageTypes, queryFn: withPending(keys.storageTypes, fetchStorageTypes) });
  const { data: shelf = [] } = useQuery({ queryKey: inv.shelfKey, queryFn: withPending(inv.shelfKey, inv.fetchShelf) });
  const { data: counts = [] } = useQuery({ queryKey: inv.countsKey, queryFn: withPending(inv.countsKey, inv.fetchCounts) });
  const { data: history = [] } = useQuery({ queryKey: inv.historyKey, queryFn: withPending(inv.historyKey, inv.fetchHistory) });

  const shelfMap = useMemo(() => new Map(shelf.map(s => [s.articleId, s])), [shelf]);
  const shelfOf = useMemo(() => (id: string): Shelf => shelfMap.get(id) ?? EMPTY_SHELF(id), [shelfMap]);

  return { articles, storages, shelfOf, counts, history };
}
