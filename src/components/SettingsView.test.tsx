import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';

const role = vi.hoisted(() => ({ value: 'admin' }));
vi.mock('@/lib/currentUser', () => ({ currentUserId: () => 'me', currentUserEmail: () => 'ana@example.com' }));
vi.mock('@/integrations/supabase/client', () => {
  const rows: Record<string, () => unknown[]> = {
    organization_members: () => [{ organization_id: 'o', user_id: 'me', role: role.value, department_id: null, actions: [] }],
    suppliers: () => [
      { id: 'a', name: 'Mesar', category: 'hrana', email: '', phone: '', contact_method: 'email', sort_order: 0 },
      { id: 'b', name: 'Vinar', category: 'pijaca', email: '', phone: '', contact_method: 'email', sort_order: 0 },
    ],
  };
  const from = (table: string) => {
    const b: Record<string, unknown> = {};
    Object.assign(b, { select: () => b, order: () => b, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows[table]?.() ?? [], error: null }).then(ok) });
    return b;
  };
  return { supabase: { from, auth: { signOut: vi.fn() } } };
});
const method = (value: unknown) => ({ value, enumerable: false });
const storage: Record<string, string> = Object.create({}, {
  getItem: method((k: string) => storage[k] ?? null),
  setItem: method((k: string, v: string) => { storage[k] = v; }),
  removeItem: method((k: string) => { delete storage[k]; }),
  clear: method(() => Object.keys(storage).forEach(k => delete storage[k])),
});
vi.stubGlobal('localStorage', storage);

import { queryClient } from '@/data/sync';
import { SettingsView } from './SettingsView';
import { useCategories } from '@/hooks/useCategories';

const template = (supplierId: string | null) => ({ id: '', supplierId: null, subjectTemplate: 'Naročilo', bodyTemplate: '{artikli}' });
function BottomBar() {
  const { categories } = useCategories();
  return <div data-testid="bar">{categories.map(c => c.label).join(',')}</div>;
}
const open = () => render(
  <QueryClientProvider client={queryClient}>
    <BottomBar />
    <SettingsView getTemplate={template} upsertTemplate={() => {}} deleteTemplate={() => {}} onBack={() => {}} />
  </QueryClientProvider>,
);

beforeEach(() => { queryClient.clear(); role.value = 'admin'; });
afterEach(cleanup);

describe('settings', () => {
  it('is a menu of sections, each on its own page', async () => {
    open();
    await screen.findByText('Oddelki');
    expect(screen.queryByText('Glavna predloga')).toBeNull();
    fireEvent.click(screen.getByText('Sporočila dobaviteljem'));
    await screen.findByText('Glavna predloga');
    // suppliers of every area, not only the one open on the list
    await screen.findByText('Mesar');
    expect(screen.getByText('Vinar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Nastavitve/ }));
    await screen.findByText('Moj račun');
  });

  it('shows departments to admins only', async () => {
    role.value = 'member';
    open();
    await screen.findByText('Moj račun');
    fireEvent.click(screen.getByText('Moj račun'));
    await screen.findByText('ana@example.com');
    await screen.findByText('Član');
    fireEvent.click(screen.getByRole('button', { name: /Nastavitve/ }));
    expect(screen.queryByText('Oddelki')).toBeNull();
  });

  it('an area added here shows on the bottom bar at once', async () => {
    open();
    fireEvent.click(await screen.findByText('Področja'));
    fireEvent.change(screen.getByPlaceholderText('Novo področje'), { target: { value: 'Čistila' } });
    fireEvent.click(screen.getByLabelText('Dodaj področje'));
    expect(screen.getByTestId('bar').textContent).toContain('Čistila');
  });
});
