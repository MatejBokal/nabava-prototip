import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Row[]> }));
vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    let op = 'select';
    let arg: Row | Row[] = {};
    const tests: ((r: Row) => boolean)[] = [];
    const run = () => {
      const rows = (db.tables[table] ??= []);
      const hit = (r: Row) => tests.every(t => t(r));
      const list = Array.isArray(arg) ? arg : [arg];
      if (op === 'delete') db.tables[table] = rows.filter(r => !hit(r));
      else if (op === 'insert') db.tables[table] = [...rows, ...list];
      else if (op === 'upsert') for (const a of list) {
        const old = db.tables[table].find(r => r.id === a.id);
        db.tables[table] = [...db.tables[table].filter(r => r !== old), { ...old, ...a }];
      }
      return { data: db.tables[table].filter(hit), error: null, status: 200 };
    };
    const b: Record<string, unknown> = {};
    Object.assign(b, {
      select: () => b, order: () => b,
      upsert: (a: Row) => { op = 'upsert'; arg = a; return b; },
      insert: (a: Row) => { op = 'insert'; arg = a; return b; },
      delete: () => { op = 'delete'; return b; },
      eq: (k: string, v: unknown) => { tests.push(r => r[k] === v); return b; },
      in: (k: string, v: unknown[]) => { tests.push(r => v.includes(r[k])); return b; },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    });
    return b;
  };
  return { supabase: { from, auth: { getSession: async () => ({ data: { session: {} }, error: null }) } } };
});
// The workbook the user picks: the same two tabs as the measurement sheet.
vi.mock('read-excel-file/browser', () => ({
  default: async () => [
    { sheet: 'Izdelki', data: [
      ['Izdelek ID', 'Izdelek', 'Kategorija', 'Osnovni batch', 'Enota batcha', 'Enota izplena', 'Pričakovan izplen (enot)'],
      ['OMA', 'Testna omaka', 'Omake', '10', 'kg', 'bidon 1 l', '9'],
      ['MAJ', 'Majoneza', 'Omake', '5', 'kg', 'kg (vedro)', '5'],
    ] },
    { sheet: 'Sestavine', data: [
      ['Izdelek ID', 'Komponenta', 'Zap.', 'Sestavina', 'Količina (1x)', 'Enota'],
      ['OMA', '', '1', 'Majoneza', '6,5', 'kg'],
      ['OMA', '', '2', 'Med', '2370', 'g'],
      ['MAJ', '', '1', 'Olje', '4', 'l'],
    ] },
  ],
}));

import { queryClient } from '@/data/sync';
import { RecipesPanel } from './RecipesPanel';

const dep = { id: 'd', organizationId: 'o', name: 'Pripravljalnica', sortOrder: 0 };
const recipeRows = () => db.tables.recipes;
const lineRows = () => db.tables.recipe_ingredients;
const open = () => render(<QueryClientProvider client={queryClient}><RecipesPanel department={dep} /></QueryClientProvider>);

beforeEach(() => {
  queryClient.clear();
  db.tables = { recipes: [], recipe_ingredients: [] };
});
afterEach(cleanup);

describe('recipes of the department', () => {
  it('imports the workbook; a known recipe in its unit becomes a semi-product', async () => {
    db.tables.recipes = [{ id: 'old', organization_id: 'o', department_id: 'd', code: 'OMA', name: 'Stara omaka', category: '', yield_quantity: 1, yield_unit: 'kos', target_stock: 4, current_stock: 2, note: '' }];
    db.tables.recipe_ingredients = [{ id: 'x', recipe_id: 'old', department_id: 'd', sort_order: 0, component: '', name: 'Stara sestavina', quantity: 1, unit: 'g', sub_recipe_id: null }];
    open();
    fireEvent.click(await screen.findByTitle('Uvozi iz tabele'));
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'meritve.xlsx')] } });
    await screen.findByText(/od tega 1 že obstaja/);
    fireEvent.click(screen.getByRole('button', { name: 'Uvozi' }));
    await waitFor(() => expect(recipeRows()).toHaveLength(2));
    // updated in place by its code, keeping the department's own stock numbers
    expect(recipeRows().find(r => r.code === 'OMA')).toMatchObject({ id: 'old', name: 'Testna omaka', yield_quantity: 9, yield_unit: 'bidon 1 l', target_stock: 4, current_stock: 2 });
    const maj = recipeRows().find(r => r.code === 'MAJ')!;
    expect(lineRows().map(l => l.name).sort()).toEqual(['Majoneza', 'Med', 'Olje']);
    expect(lineRows().find(l => l.name === 'Majoneza')).toMatchObject({ recipe_id: 'old', sub_recipe_id: maj.id, quantity: 6.5 });
    expect(lineRows().find(l => l.name === 'Med')).toMatchObject({ sub_recipe_id: null });
    await screen.findByText('Testna omaka');
  });

  it('a new recipe is edited and its lines saved when a field is left', async () => {
    open();
    fireEvent.click(await screen.findByTitle('Nov recept'));
    const name = await screen.findByDisplayValue('Nov recept');
    fireEvent.change(name, { target: { value: 'Solata' } });
    fireEvent.blur(name);
    await waitFor(() => expect(recipeRows()[0]).toMatchObject({ name: 'Solata', yield_quantity: 1, department_id: 'd' }));
    fireEvent.click(screen.getByRole('button', { name: /Sestavina/ }));
    const ing = await screen.findByLabelText('Sestavina');
    fireEvent.change(ing, { target: { value: 'Zelje' } });
    fireEvent.blur(ing);
    const qty = screen.getByLabelText('Količina');
    fireEvent.change(qty, { target: { value: '0,3' } });
    fireEvent.blur(qty);
    await waitFor(() => expect(lineRows()[0]).toMatchObject({ name: 'Zelje', quantity: 0.3, unit: 'g' }));
    fireEvent.click(screen.getByText('Vsi recepti'));
    await screen.findByText(/1 sestavin/);
  });
});
