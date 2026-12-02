import { useCallback, useSyncExternalStore } from 'react';
import { Category } from '@/types/nabavni';

export interface CategoryDef {
  value: Category;
  label: string;
}

const STORAGE_KEY = 'nabavni:categories';

const DEFAULTS: CategoryDef[] = [
  { value: 'hrana', label: 'Hrana' },
  { value: 'pijaca', label: 'Pijača' },
  { value: 'embalaza', label: 'Embalaža' },
];

function slugify(input: string): string {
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

function loadCategories(): CategoryDef[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULTS;
    return parsed.filter((c) => c && typeof c.value === 'string' && typeof c.label === 'string');
  } catch {
    return DEFAULTS;
  }
}

// One list for the whole app, so the settings page and the bottom bar always agree.
let current: CategoryDef[] | null = null;
const listeners = new Set<() => void>();
const read = () => (current ??= loadCategories());
function write(next: CategoryDef[]) {
  current = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useCategories() {
  const categories = useSyncExternalStore(subscribe, read);

  const addCategory = useCallback((label: string) => {
    const clean = label.trim();
    if (!clean) return null;
    const list = read();
    const same = list.find((c) => c.label.toLowerCase() === clean.toLowerCase());
    if (same) return same.value;
    const value = slugify(clean);
    const finalValue = list.some((c) => c.value === value) ? `${value}-${Date.now().toString(36)}` : value;
    write([...list, { value: finalValue, label: clean }]);
    return finalValue;
  }, []);

  const removeCategory = useCallback((value: Category) => {
    const list = read();
    if (list.length > 1) write(list.filter((c) => c.value !== value));
  }, []);

  return { categories, addCategory, removeCategory };
}
