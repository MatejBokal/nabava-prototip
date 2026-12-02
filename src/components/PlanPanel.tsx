import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DebouncedInput } from '@/components/DebouncedInput';
import { StockCalcInput } from '@/components/StockCalcInput';
import { saveRecipe, type Recipe } from '@/data/recipes';
import { useDepartmentRecipes } from '@/hooks/useDepartmentRecipes';
import type { DepartmentRequest } from '@/lib/departmentRequests';
import { fmtQty, round2 } from '@/lib/recipes';
import { matchesQuery } from '@/lib/utils';

interface Props {
  departmentId: string;
  /** Open (not yet ordered) plan request per recipe. */
  openByRecipe: Map<string, DepartmentRequest>;
  setPlan: (recipe: Recipe, quantity: number | null) => void;
  pending: number;
  onSubmit: () => void;
}

/** The department's plan: per product the stock and how many to make, then "Oddaj". */
export function PlanPanel({ departmentId, openByRecipe, setPlan, pending, onSubmit }: Props) {
  const { recipes } = useDepartmentRecipes(departmentId);
  const [filter, setFilter] = useState('');
  const visible = recipes.filter(r => matchesQuery([r.name, r.code, r.category].join(' '), filter))
    .sort((a, b) => a.category.localeCompare(b.category, 'sl') || a.name.localeCompare(b.name, 'sl'));
  const categories = [...new Set(visible.map(r => r.category))];

  const setStock = (r: Recipe, stock: number | null) => {
    saveRecipe({ ...r, currentStock: stock });
    // Like the purchase list: with a target, counted stock gives how many to make.
    if (stock !== null && r.targetStock) setPlan(r, round2(Math.max(0, r.targetStock - stock)));
  };

  return (
    <div className="pb-[calc(7rem+var(--safe-bottom))]">
      <div className="sticky top-[var(--sticky-top)] z-20 bg-background border-b border-border px-3 pt-2 pb-1.5 flex gap-2">
        <div className="relative flex-1">
          <Input placeholder="Iskanje izdelkov..." value={filter} onChange={e => setFilter(e.target.value)} className="bg-card pr-8" />
          {filter && (
            <button type="button" onClick={() => setFilter('')} aria-label="Počisti iskanje"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"><X className="w-4 h-4" /></button>
          )}
        </div>
        <Button className="shrink-0 gap-1.5 bg-green-600 hover:bg-green-700 text-white" onClick={onSubmit}>
          <Send className="w-4 h-4" /> Oddaj{pending > 0 ? ` (${pending})` : ''}
        </Button>
      </div>
      <p className="px-3 pt-2 text-xs text-muted-foreground">
        Zaloga: koliko izdelka imate. Naredi: koliko ga boste naredili. Ob Oddaj se izračunajo surovine; zaloga polizdelkov jih zmanjša.
      </p>
      {recipes.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-10">Ni še receptov. Dodaj jih v zavihku Recepti.</p>
      )}
      {categories.map(c => (
        <section key={c} className="px-3 mt-3">
          <h2 className="text-lg font-bold text-primary mb-1">{c || 'Brez kategorije'}</h2>
          <div className="space-y-2">
            {visible.filter(r => r.category === c).map(r => {
              const req = openByRecipe.get(r.id);
              const changed = req && (req.status === 'draft' ? req.quantity > 0 : req.quantity !== req.submittedQuantity);
              return (
                <div key={r.id} className={`rounded-lg bg-card px-3 py-2 ${req?.quantity ? 'ring-2 ring-primary/30' : ''}`}>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 text-sm leading-snug">
                      <span className="font-medium break-words">{r.name}</span>{' '}
                      <span className="whitespace-nowrap text-xs text-muted-foreground">({r.yieldUnit})</span>
                      {r.targetStock ? <span className="text-primary text-xs font-bold"> / {fmtQty(r.targetStock)}</span> : null}
                    </div>
                    <div className="w-14 shrink-0" title="Zaloga">
                      <StockCalcInput value={r.currentStock} onCommit={v => setStock(r, v)} />
                    </div>
                    <div className="w-16 shrink-0">
                      <DebouncedInput value={req?.quantity ? fmtQty(req.quantity) : ''} inputMode="decimal" placeholder="—"
                        aria-label={`Naredi ${r.name}`} className="h-8 text-xs bg-background text-right px-1" showClear enterMovesNext
                        onDebouncedChange={v => {
                          const n = v.trim() === '' ? null : Number(v.replace(',', '.'));
                          if (n === null || (Number.isFinite(n) && n >= 0)) setPlan(r, n);
                        }} />
                    </div>
                  </div>
                  {req && req.status !== 'draft' && (
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {changed ? `Oddano: ${fmtQty(req.submittedQuantity ?? 0)}, sprememba še ni oddana` : 'Oddano'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
