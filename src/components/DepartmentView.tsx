import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SyncStatus } from '@/components/SyncStatus';
import { DebouncedInput } from '@/components/DebouncedInput';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchArticles, fetchRecipes } from '@/data/tables';
import { deleteRequest, requestsKey, saveRequest, submitRequests, type RequestsData } from '@/data/departments';
import { useDepartmentRequests, useOrganization } from '@/hooks/useDepartments';
import { flushAllPending } from '@/hooks/useDebouncedUpdate';
import { matchesQuery } from '@/lib/utils';
import { fmtQty } from '@/lib/recipes';
import type { Article } from '@/types/nabavni';

const latest = () => queryClient.getQueryData<RequestsData>(requestsKey)?.requests ?? [];

/** Where a department puts together what it needs and submits it to the buyer. */
export function DepartmentView({ onBack }: { onBack: () => void }) {
  const { myDepartments } = useOrganization();
  const [chosen, setChosen] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const { requests } = useDepartmentRequests();
  const { data: articles = [] } = useQuery({ queryKey: keys.articles, queryFn: withPending(keys.articles, fetchArticles) });
  const { data: recipeData } = useQuery({ queryKey: keys.recipes, queryFn: withPending(keys.recipes, fetchRecipes) });

  const department = myDepartments.find(d => d.id === chosen) ?? myDepartments[0];
  const mine = requests.filter(r => r.departmentId === department?.id);
  const open = new Map(mine.filter(r => r.status !== 'ordered').map(r => [r.articleId, r]));
  const ordered = mine.filter(r => r.status === 'ordered');
  const changed = [...open.values()].filter(r => r.status === 'draft' || r.quantity !== r.submittedQuantity);

  const parents = new Set((recipeData?.recipes ?? []).map(r => r.parentArticleId));
  const byName = (a: Article, b: Article) => a.name.localeCompare(b.name, 'sl');
  const visible = articles.filter(a => matchesQuery([a.name, a.note].join(' '), filter)).sort(byName);
  const groups = [
    { title: 'Izdelki', list: visible.filter(a => parents.has(a.id)) },
    { title: 'Surovine', list: visible.filter(a => !parents.has(a.id)) },
  ];

  const change = (articleId: string, text: string) => {
    if (!department) return;
    const n = text.trim() === '' ? 0 : Number(text.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return;
    const existing = latest().find(r => r.departmentId === department.id && r.articleId === articleId && r.status !== 'ordered');
    if (existing) {
      if (n === 0 && existing.status === 'draft') deleteRequest({ id: existing.id });
      else if (n !== existing.quantity) saveRequest({ ...existing, quantity: n });
    } else if (n > 0) {
      saveRequest({
        id: crypto.randomUUID(), organizationId: department.organizationId, departmentId: department.id,
        articleId, quantity: n, submittedQuantity: null, status: 'draft',
      });
    }
  };

  const submit = () => {
    flushAllPending(); // a value still being typed belongs to this submission
    const items = latest()
      .filter(r => r.departmentId === department?.id && r.status !== 'ordered')
      .filter(r => r.status === 'draft' || r.quantity !== r.submittedQuantity)
      .map(r => ({ id: r.id, quantity: r.quantity }));
    if (items.length) submitRequests({ items, at: new Date().toISOString() });
  };
  const back = () => { flushAllPending(); onBack(); };
  const choose = (id: string) => { flushAllPending(); setChosen(id); };

  const status = (articleId: string) => {
    const r = open.get(articleId);
    if (!r) return null;
    if (r.status === 'draft') return 'Še ni oddano';
    return r.quantity !== r.submittedQuantity ? `Oddano: ${fmtQty(r.submittedQuantity ?? 0)}, sprememba še ni oddana` : 'Oddano';
  };

  return (
    <div className="max-w-lg mx-auto min-h-dvh bg-background pb-[calc(6rem+var(--safe-bottom))]">
      <div className="sticky top-[var(--sticky-top)] z-10 bg-background border-b border-border px-3 pt-3 pb-2 space-y-2">
        <Button variant="ghost" size="sm" onClick={back} className="gap-1 -ml-2"><ChevronLeft className="w-4 h-4" /> Nazaj</Button>
        <h1 className="text-xl font-bold">Potrebe: {department?.name ?? 'ni oddelka'}</h1>
        {myDepartments.length > 1 && (
          <div className="flex gap-1 overflow-x-auto">
            {myDepartments.map(d => (
              <Button key={d.id} size="sm" variant={d.id === department?.id ? 'default' : 'secondary'} onClick={() => choose(d.id)}>{d.name}</Button>
            ))}
          </div>
        )}
        <Input placeholder="Iskanje..." value={filter} onChange={e => setFilter(e.target.value)} className="bg-card" />
      </div>

      {groups.map(g => g.list.length > 0 && (
        <section key={g.title} className="px-3 mt-4">
          <h2 className="text-lg font-bold text-primary mb-1">{g.title}</h2>
          {g.list.map(a => (
            <div key={`${department?.id}-${a.id}`} className="flex items-center gap-3 py-1.5 border-b border-border/50">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium break-words">{a.name} <span className="text-xs text-muted-foreground">({a.unit})</span></div>
                {status(a.id) && <div className="text-[11px] text-muted-foreground">{status(a.id)}</div>}
              </div>
              <div className="w-20 shrink-0">
                <DebouncedInput value={open.get(a.id)?.quantity ? fmtQty(open.get(a.id)!.quantity) : ''} inputMode="decimal"
                  onDebouncedChange={v => change(a.id, v)} className="h-8 text-sm text-right px-1" placeholder="—"
                  aria-label={`Količina ${a.name}`} showClear enterMovesNext />
              </div>
            </div>
          ))}
        </section>
      ))}

      {ordered.length > 0 && (
        <section className="px-3 mt-6">
          <h2 className="text-lg font-bold text-primary mb-1">V naročilu</h2>
          <p className="text-xs text-muted-foreground mb-1">Tega ni več mogoče spremeniti. Če rabiš še, vnesi novo količino zgoraj.</p>
          {ordered.map(r => (
            <div key={r.id} className="flex items-center gap-2 text-sm py-1">
              <Check className="w-4 h-4 text-primary shrink-0" />
              {articles.find(a => a.id === r.articleId)?.name}: {fmtQty(r.submittedQuantity ?? r.quantity)} {articles.find(a => a.id === r.articleId)?.unit}
            </div>
          ))}
        </section>
      )}

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-30 bg-background border-t border-border pb-[var(--safe-bottom)]">
        <SyncStatus />
        <div className="p-3">
          {/* Not disabled while a value is still being typed: the tap itself saves and submits it. */}
          <Button className="w-full gap-2" variant={changed.length ? 'default' : 'secondary'} onClick={submit} disabled={!department}>
            <Send className="w-4 h-4" /> {changed.length ? `Oddaj (${changed.length})` : 'Oddaj'}
          </Button>
        </div>
      </div>
    </div>
  );
}
