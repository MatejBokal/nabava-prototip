import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';

// Fake database: keeps the tables this screen uses.
type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Row[]> }));
vi.mock('@/lib/currentUser', () => ({ currentUserId: () => 'me' }));
vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    let op = 'select';
    let arg: Row = {};
    const tests: ((r: Row) => boolean)[] = [];
    const run = () => {
      const rows = (db.tables[table] ??= []);
      const hit = (r: Row) => tests.every(t => t(r));
      if (op === 'delete') db.tables[table] = rows.filter(r => !hit(r));
      else if (op === 'update') db.tables[table] = rows.map(r => (hit(r) ? { ...r, ...arg } : r));
      else if (op === 'insert') db.tables[table] = [...rows, ...(arg as unknown as Row[])];
      else if (op === 'upsert') {
        const old = rows.find(r => r.id === arg.id);
        db.tables[table] = [...rows.filter(r => r !== old), { status: 'draft', submitted_quantity: null, ...old, ...arg }];
      }
      return { data: db.tables[table].filter(hit), error: null, status: 200 };
    };
    const b: Record<string, unknown> = {};
    Object.assign(b, {
      select: () => b, order: () => b,
      upsert: (a: Row) => { op = 'upsert'; arg = a; return b; },
      insert: (a: Row) => { op = 'insert'; arg = a; return b; },
      update: (a: Row) => { op = 'update'; arg = a; return b; },
      delete: () => { op = 'delete'; return b; },
      eq: (k: string, v: unknown) => { tests.push(r => r[k] === v); return b; },
      neq: (k: string, v: unknown) => { tests.push(r => r[k] !== v); return b; },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    });
    return b;
  };
  return { supabase: { from, auth: { storageKey: 'login', getSession: async () => ({ data: { session: {} }, error: null }) } } };
});

// Browser bits jsdom (and newer Node) lack.
const method = (value: unknown) => ({ value, enumerable: false });
const storage: Record<string, string> = Object.create({}, {
  getItem: method((k: string) => storage[k] ?? null),
  setItem: method((k: string, v: string) => { storage[k] = v; }),
  removeItem: method((k: string) => { delete storage[k]; }),
  clear: method(() => Object.keys(storage).forEach(k => delete storage[k])),
});
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

import { queryClient } from '@/data/sync';
import { DepartmentView } from './DepartmentView';

const requests = () => db.tables.department_requests;
const article = (id: string, name: string, storage_id: string | null, target_stock = 0) => ({
  id, name, unit: 'kg', target_stock, storage_id, storage_type: storage_id ? 'Pripravljalnica' : 'Suho',
  supplier_id: 's', supplier_article_name: '', note: '', sort_order: 0, storage_sort_order: 0, category: 'hrana',
});
const open = async () => {
  render(<QueryClientProvider client={queryClient}><DepartmentView onBack={() => {}} /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Surovine' }));
  await screen.findByText('Omaka');
};
const qtyOf = (name: string) =>
  within(screen.getByText(name).closest('.rounded-lg') as HTMLElement).getByLabelText('Naroči') as HTMLInputElement;
const type = (input: HTMLInputElement, value: string) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
};

beforeEach(() => {
  queryClient.clear();
  db.tables = {
    organization_members: [{ organization_id: 'o', user_id: 'me', role: 'member', department_id: 'd', actions: [] }],
    departments: [{ id: 'd', organization_id: 'o', name: 'Pripravljalnica', sort_order: 0 }],
    department_storages: [{ organization_id: 'o', department_id: 'd', storage_id: 'st' }],
    storage_types: [{ id: 'st', name: 'Pripravljalnica', category: 'hrana', color_hue: 30, sort_order: 0 }],
    suppliers: [{ id: 's', name: 'Kuhinja', email: 'x@example.com', phone: '', contact_method: 'email', sort_order: 0, category: 'hrana' }],
    articles: [article('omaka', 'Omaka', 'st', 10), article('moka', 'Moka', null)],
    department_requests: [], department_request_lines: [],
  };
});
afterEach(cleanup);

describe('department list', () => {
  it('is the purchase list of its storages, without editing or sending', async () => {
    await open();
    expect(screen.queryByText('Moka')).toBeNull(); // another storage
    expect(screen.queryByTitle('Nova nabava')).toBeNull();
    expect(screen.queryByText('Pošlji')).toBeNull();
    expect(screen.queryByText('Dodaj artikel')).toBeNull();
    fireEvent.click(screen.getByText('Omaka'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reaches the buyer only on Oddaj, also a value still being typed', async () => {
    await open();
    type(qtyOf('Omaka'), '2');
    fireEvent.blur(qtyOf('Omaka'));
    await waitFor(() => expect(requests()).toHaveLength(1));
    expect(requests()[0]).toMatchObject({ quantity: 2, status: 'draft', submitted_quantity: null });
    type(qtyOf('Omaka'), '3');
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ }));
    await waitFor(() => expect(requests()[0]).toMatchObject({ quantity: 3, status: 'submitted', submitted_quantity: 3 }));
    type(qtyOf('Omaka'), '4');
    fireEvent.blur(qtyOf('Omaka'));
    await screen.findByRole('button', { name: 'Oddaj (1)' });
    expect(requests()[0].submitted_quantity).toBe(3);
  });

  it('counted stock gives the quantity up to the target, like the buyer list', async () => {
    await open();
    const stock = within(screen.getByText('Omaka').closest('.rounded-lg') as HTMLElement).getByLabelText('Stanje zaloge');
    fireEvent.focus(stock);
    fireEvent.change(stock, { target: { value: '4' } });
    fireEvent.blur(stock);
    await waitFor(() => expect(requests()[0]).toMatchObject({ quantity: 6, current_stock: 4 }));
  });

  it('withdraws a submitted request that is emptied and submitted', async () => {
    db.tables.department_requests = [{ id: 'q', organization_id: 'o', department_id: 'd', article_id: 'omaka', quantity: 2, submitted_quantity: 2, current_stock: null, status: 'submitted' }];
    await open();
    await waitFor(() => expect(qtyOf('Omaka').value).toBe('2'));
    type(qtyOf('Omaka'), '');
    fireEvent.blur(qtyOf('Omaka'));
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ }));
    await waitFor(() => expect(requests()).toHaveLength(0));
  });

  it('an ordered request is closed and a new one can be started', async () => {
    db.tables.department_requests = [{ id: 'q', organization_id: 'o', department_id: 'd', article_id: 'omaka', quantity: 2, submitted_quantity: 2, current_stock: null, status: 'ordered' }];
    await open();
    await screen.findByText('Že v naročilu');
    expect(qtyOf('Omaka').value).toBe('');
    type(qtyOf('Omaka'), '1');
    fireEvent.blur(qtyOf('Omaka'));
    await waitFor(() => expect(requests()).toHaveLength(2));
    expect(requests().find(r => r.id === 'q')).toMatchObject({ quantity: 2, status: 'ordered' });
  });
});

describe('department plan', () => {
  beforeEach(() => {
    db.tables.recipes = [
      { id: 'sauce', organization_id: 'o', department_id: 'd', code: 'S', name: 'Burger omaka', category: 'Omake', yield_quantity: 10, yield_unit: 'bidon', target_stock: 30, current_stock: null, note: '' },
      { id: 'mayo', organization_id: 'o', department_id: 'd', code: 'M', name: 'Majoneza', category: 'Omake', yield_quantity: 5, yield_unit: 'kg', target_stock: null, current_stock: 3, note: '' },
    ];
    db.tables.recipe_ingredients = [
      { id: 'i1', recipe_id: 'sauce', department_id: 'd', sort_order: 0, component: '', name: 'Majoneza', quantity: 6.5, unit: 'kg', sub_recipe_id: 'mayo' },
      { id: 'i2', recipe_id: 'sauce', department_id: 'd', sort_order: 1, component: '', name: 'Med', quantity: 2370, unit: 'g', sub_recipe_id: null },
      { id: 'i3', recipe_id: 'mayo', department_id: 'd', sort_order: 0, component: '', name: 'Olje', quantity: 4, unit: 'l', sub_recipe_id: null },
    ];
    db.tables.department_request_needs = [];
  });
  const openPlan = async () => {
    render(<QueryClientProvider client={queryClient}><DepartmentView onBack={() => {}} /></QueryClientProvider>);
    await screen.findByText('Burger omaka');
  };
  const row = (name: string) => screen.getByText(name).closest('.rounded-lg') as HTMLElement;

  it('counted stock gives how many to make; Oddaj sends the computed raw materials', async () => {
    await openPlan();
    const stock = within(row('Burger omaka')).getByLabelText('Stanje zaloge');
    fireEvent.focus(stock);
    fireEvent.change(stock, { target: { value: '10' } });
    fireEvent.blur(stock);
    await waitFor(() => expect(requests()).toHaveLength(1));
    expect(requests()[0]).toMatchObject({ recipe_id: 'sauce', article_id: null, quantity: 20, status: 'draft' });
    expect(db.tables.recipes.find(r => r.id === 'sauce')!.current_stock).toBe(10);
    expect(db.tables.department_request_needs).toHaveLength(0); // nothing reaches the buyer before Oddaj
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ }));
    await waitFor(() => expect(requests()[0]).toMatchObject({ status: 'submitted', submitted_quantity: 20 }));
    // 20 bidons = 2 batches: 13 kg mayo, 3 in stock -> 10 kg = 2 batches = 8 l oil; 4740 g honey
    await waitFor(() => expect(db.tables.department_request_needs).toHaveLength(2));
    expect(Object.fromEntries(db.tables.department_request_needs.map(n => [n.name, [n.quantity, n.unit, n.ingredient_key]]))).toEqual({
      Med: [4740, 'g', 'med'], Olje: [8, 'l', 'olje'],
    });
  });

  it('Oddaj again replaces the raw materials, e.g. after the semi-product stock changed', async () => {
    db.tables.department_requests = [{ id: 'q', organization_id: 'o', department_id: 'd', article_id: null, recipe_id: 'sauce', quantity: 10, submitted_quantity: 10, current_stock: null, status: 'submitted' }];
    db.tables.department_request_needs = [{ request_id: 'q', ingredient_key: 'olje', name: 'Olje', unit: 'l', quantity: 99 }];
    await openPlan();
    const stock = within(row('Majoneza')).getByLabelText('Stanje zaloge');
    fireEvent.focus(stock);
    fireEvent.change(stock, { target: { value: '10' } });
    fireEvent.blur(stock);
    await waitFor(() => expect(db.tables.recipes.find(r => r.id === 'mayo')!.current_stock).toBe(10));
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ }));
    await waitFor(() => expect(db.tables.department_request_needs.map(n => n.name)).toEqual(['Med'])); // 6.5 kg mayo in stock
  });
});
