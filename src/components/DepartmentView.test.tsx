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
