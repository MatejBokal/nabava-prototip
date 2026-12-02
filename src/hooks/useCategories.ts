import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Category } from '@/types/nabavni';
import { withPending } from '@/data/sync';
import { categoriesKey, fetchCategories, saveCategory, type Category as CategoryRow } from '@/data/members';
import { useOrganization } from '@/hooks/useDepartments';

export interface CategoryDef {
  value: Category;
  label: string;
}

const LEGACY_KEY = 'nabavni:categories';
const DEFAULTS: CategoryDef[] = [
  { value: 'hrana', label: 'Hrana' },
  { value: 'pijaca', label: 'Pijača' },
  { value: 'embalaza', label: 'Embalaža' },
];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[čć]/g, 'c')
    .replace(/š/g, 's')
    .replace(/ž/g, 'z')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `kat-${Date.now()}`;
}

/** Areas an older version kept only on this device. */
function legacyCategories(): CategoryDef[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(c => c && typeof c.value === 'string' && typeof c.label === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The organization's areas (Hrana, Pijača ...), shared by everyone and edited by admins.
 * Until they are loaded (first start without signal) the usual three are shown.
 */
export function useCategories() {
  const { organizationId, isAdmin } = useOrganization();
  const { data } = useQuery({ queryKey: categoriesKey, queryFn: withPending(categoriesKey, fetchCategories) });
  const rows = useMemo(() => (data ?? []).filter(c => c.organizationId === organizationId), [data, organizationId]);
  const loaded = data !== undefined && !!organizationId;

  const categories: CategoryDef[] = useMemo(() => (loaded
    ? rows.filter(c => !c.archived).sort((a, b) => a.sortOrder - b.sortOrder).map(c => ({ value: c.value, label: c.label }))
    : DEFAULTS), [loaded, rows]);

  // An admin's device brings over areas that were only kept on it before; then forgets them.
  useEffect(() => {
    if (!loaded) return;
    const extra = legacyCategories().filter(l => !rows.some(r => r.value === l.value));
    if (isAdmin) {
      const max = rows.reduce((m, r) => Math.max(m, r.sortOrder), -1);
      extra.forEach((c, i) => saveCategory({
        id: crypto.randomUUID(), organizationId: organizationId!, value: c.value, label: c.label, sortOrder: max + 1 + i, archived: false,
      }));
    }
    if (isAdmin || extra.length === 0) {
      try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
    }
  }, [loaded, isAdmin, rows, organizationId]);

  const addCategory = useCallback((label: string) => {
    const clean = label.trim();
    if (!clean || !loaded || !isAdmin) return null;
    const same = rows.find(c => c.label.toLowerCase() === clean.toLowerCase());
    if (same) {
      if (same.archived) saveCategory({ ...same, archived: false });
      return same.value;
    }
    const base = slugify(clean);
    const value = rows.some(c => c.value === base) ? `${base}-${Date.now().toString(36)}` : base;
    const sortOrder = rows.reduce((m, r) => Math.max(m, r.sortOrder), -1) + 1;
    saveCategory({ id: crypto.randomUUID(), organizationId: organizationId!, value, label: clean, sortOrder, archived: false });
    return value;
  }, [loaded, isAdmin, rows, organizationId]);

  /** Hides an area for everyone; its suppliers and articles stay. */
  const removeCategory = useCallback((value: Category) => {
    const row = rows.find(c => c.value === value);
    if (row && isAdmin && categories.length > 1) saveCategory({ ...row, archived: true });
  }, [rows, isAdmin, categories.length]);

  return { categories, rows: rows as CategoryRow[], addCategory, removeCategory, canEdit: loaded && isAdmin };
}
