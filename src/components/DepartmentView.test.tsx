import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  return { supabase: { from, auth: { getSession: async () => ({ data: { session: {} }, error: null }) } } };
});

import { queryClient } from '@/data/sync';
import { DepartmentView } from './DepartmentView';

const requests = () => db.tables.department_requests;
const open = async () => {
  render(<QueryClientProvider client={queryClient}><DepartmentView onBack={() => {}} /></QueryClientProvider>);
  return await screen.findByLabelText('Količina Omaka') as HTMLInputElement;
};

beforeEach(() => {
  queryClient.clear();
  db.tables = {
    organization_members: [{ organization_id: 'o', user_id: 'me', role: 'member', department_id: 'd', actions: [] }],
    departments: [{ id: 'd', organization_id: 'o', name: 'Pripravljalnica', sort_order: 0 }, { id: 'x', organization_id: 'o', name: 'Bar', sort_order: 1 }],
    articles: [{ id: 'omaka', name: 'Omaka', unit: 'l' }, { id: 'sol', name: 'Sol', unit: 'kg' }],
    article_recipes: [{ id: 'r', parent_article_id: 'omaka', ingredient_article_id: 'sol', quantity: 1 }],
    recipe_exclusions: [], department_requests: [], department_request_lines: [],
  };
});
afterEach(cleanup);

describe('department screen', () => {
  it('submits a value that is still being typed, only on Oddaj', async () => {
    const input = await open();
    await screen.findByText('Potrebe: Pripravljalnica');
    expect(screen.queryByText('Bar')).toBeNull(); // not their department
    fireEvent.change(input, { target: { value: '2,5' } });
    await waitFor(() => expect(requests()).toHaveLength(1));
    expect(requests()[0]).toMatchObject({ quantity: 2.5, status: 'draft', submitted_quantity: null });
    await screen.findByText('Še ni oddano');
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ })); // before the typing delay is over
    await waitFor(() => expect(requests()[0]).toMatchObject({ quantity: 3, status: 'submitted', submitted_quantity: 3 }));
    await screen.findByText('Oddano');
    fireEvent.change(input, { target: { value: '4' } });
    await screen.findByText(/sprememba še ni oddana/);
    expect(requests()[0].submitted_quantity).toBe(3);
  });

  it('withdraws a submitted request when it is emptied and submitted', async () => {
    db.tables.department_requests = [{ id: 'q', organization_id: 'o', department_id: 'd', article_id: 'omaka', quantity: 2, submitted_quantity: 2, status: 'submitted' }];
    const input = await open();
    await waitFor(() => expect(input.value).toBe('2'));
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Oddaj/ }));
    await waitFor(() => expect(requests()).toHaveLength(0));
  });

  it('an ordered request is closed and a new one can be started', async () => {
    db.tables.department_requests = [{ id: 'q', organization_id: 'o', department_id: 'd', article_id: 'omaka', quantity: 2, submitted_quantity: 2, status: 'ordered' }];
    const input = await open();
    await screen.findByText('V naročilu');
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { value: '1' } });
    await waitFor(() => expect(requests()).toHaveLength(2));
    expect(requests().find(r => r.id === 'q')).toMatchObject({ quantity: 2, status: 'ordered' });
  });
});
