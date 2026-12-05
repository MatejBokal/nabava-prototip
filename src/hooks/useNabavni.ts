import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Supplier, Article, OrderEntry, EmailTemplate, Category, StorageTypeEntry } from '@/types/nabavni';
import { queryClient, waitForSync, withPending } from '@/data/sync';
import {
  keys, fetchSuppliers, fetchArticles, fetchOrders, fetchEmailTemplates, fetchStorageTypes,
} from '@/data/tables';
import * as m from '@/data/mutations';

// Data comes from the offline-safe cache in src/data (kept on the device, synced with Supabase).
// Changes are applied on screen at once and saved in the background, also without signal.

const newId = () => crypto.randomUUID();

export function useSuppliers(category: Category) {
  const { data } = useQuery({ queryKey: keys.suppliers, queryFn: withPending(keys.suppliers, fetchSuppliers) });
  const suppliers = useMemo(() => (data ?? []).filter(s => s.category === category), [data, category]);

  return {
    suppliers,
    loaded: data !== undefined,
    addSupplier: (supplier: Omit<Supplier, 'id'>) => m.addSupplier({ ...supplier, id: newId() }),
    updateSupplier: (id: string, updates: Partial<Supplier>) => m.updateSupplier({ id, updates }),
    deleteSupplier: (id: string) => m.deleteSupplier({ id }),
    reorderSuppliers: (orderedIds: string[]) => m.reorderSuppliers({ orderedIds }),
  };
}

export function useArticles(category: Category) {
  const { data } = useQuery({ queryKey: keys.articles, queryFn: withPending(keys.articles, fetchArticles) });
  const articles = useMemo(() => (data ?? []).filter(a => a.category === category), [data, category]);

  return {
    articles,
    loaded: data !== undefined,
    addArticle: (article: Omit<Article, 'id'>) => m.addArticle({ ...article, id: newId() }),
    updateArticle: (id: string, updates: Partial<Article>) => m.updateArticle({ id, updates }),
    deleteArticle: (id: string) => m.deleteArticle({ id }),
    reorderArticles: (orderedIds: string[]) => m.reorderArticles({ orderedIds }),
    reorderArticlesByStorage: (orderedIds: string[]) => m.reorderArticlesByStorage({ orderedIds }),
  };
}

const EMPTY_ORDERS: OrderEntry[] = [];
const latestOrders = () => queryClient.getQueryData<OrderEntry[]>(keys.orders) ?? EMPTY_ORDERS;
const blankOrder = (articleId: string): OrderEntry => ({ articleId, currentStock: 0, manualOrderQty: null });

export function useOrders() {
  const { data } = useQuery({ queryKey: keys.orders, queryFn: withPending(keys.orders, fetchOrders) });
  const orders = data ?? EMPTY_ORDERS;

  const getOrder = (articleId: string): OrderEntry => orders.find(o => o.articleId === articleId) || blankOrder(articleId);
  const hasOrderEntry = (articleId: string): boolean => orders.some(o => o.articleId === articleId);

  /** Latest value, including changes made in this same tick (used before sending). */
  const getOrderLatest = useCallback(
    (articleId: string): OrderEntry => latestOrders().find(o => o.articleId === articleId) || blankOrder(articleId), []);
  const hasOrderEntryLatest = useCallback(
    (articleId: string): boolean => latestOrders().some(o => o.articleId === articleId), []);

  const removeOrder = useCallback((articleId: string) => m.removeOrder({ articleId }), []);

  const updateOrder = useCallback(async (articleId: string, updates: Partial<OrderEntry>) => {
    // Empty quantity means "do not order" -> remove the entry entirely
    if (updates.manualOrderQty === null) return removeOrder(articleId);
    const existing = latestOrders().find(o => o.articleId === articleId);
    const merged: OrderEntry = existing
      ? { ...existing, ...updates }
      : { articleId, currentStock: updates.currentStock ?? 0, manualOrderQty: updates.manualOrderQty ?? null };
    return m.saveOrder(merged);
  }, [removeOrder]);

  /** Clears the user's own entries of these articles; entries in their hidden storages stay. */
  const clearOrders = (articleIds: string[]) => (articleIds.length ? m.clearOrdersFor({ articleIds }) : Promise.resolve());

  /** Give queued changes a moment to reach the database (returns at once when offline). */
  const flushOrderWrites = useCallback(() => waitForSync(), []);

  return { orders, getOrder, getOrderLatest, hasOrderEntry, hasOrderEntryLatest, updateOrder, removeOrder, clearOrders, flushOrderWrites };
}

export function useEmailTemplates() {
  const { data } = useQuery({ queryKey: keys.emailTemplates, queryFn: withPending(keys.emailTemplates, fetchEmailTemplates) });
  const templates = data ?? [];

  const getTemplate = (supplierId: string | null): EmailTemplate => {
    const specific = templates.find(t => t.supplierId === supplierId);
    if (specific) return specific;
    const global = templates.find(t => t.supplierId === null);
    return global || {
      id: '', supplierId: null,
      subjectTemplate: 'Naročilo - {datum}',
      bodyTemplate: 'Pozdravljeni,\n\nProsim za naročilo naslednjega blaga:\n\n{artikli}\n\nHvala in lep pozdrav!',
    };
  };

  const upsertTemplate = (supplierId: string | null, subject: string, body: string) => {
    const existing = templates.find(t => t.supplierId === supplierId);
    return m.saveEmailTemplate({ id: existing?.id ?? newId(), supplierId, subjectTemplate: subject, bodyTemplate: body });
  };

  const deleteTemplate = (supplierId: string) => m.deleteEmailTemplate({ supplierId });

  return { templates, getTemplate, upsertTemplate, deleteTemplate };
}

export function useStorageTypes(category: Category) {
  const { data } = useQuery({ queryKey: keys.storageTypes, queryFn: withPending(keys.storageTypes, fetchStorageTypes) });
  const storageTypes = useMemo(() => (data ?? []).filter(t => t.category === category), [data, category]);

  const addStorageType = (name: string, colorHue: number) => {
    const maxOrder = storageTypes.reduce((max, t) => Math.max(max, t.sortOrder), -1);
    const entry: StorageTypeEntry = { id: newId(), category, name, colorHue, sortOrder: maxOrder + 1 };
    return m.addStorageType(entry);
  };

  const deleteStorageType = (id: string) => m.deleteStorageType({ id });

  const renameStorageType = async (id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const old = storageTypes.find(t => t.id === id);
    return m.renameStorageType({ id, name: clean, oldName: old?.name, category: old?.category });
  };

  const reorderStorageTypes = (orderedIds: string[]) => m.reorderStorageTypes({ orderedIds });

  return { storageTypes, addStorageType, deleteStorageType, renameStorageType, reorderStorageTypes };
}
