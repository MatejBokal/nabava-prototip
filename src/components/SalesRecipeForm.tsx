import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
import { matchesQuery } from '@/lib/utils';
import { ArticleLite } from '@/hooks/useRecipes';
import { useSalesRecipes } from '@/hooks/useSalesRecipes';
import { toast } from '@/hooks/use-toast';

/** Search box that lists matching articles; calls onPick with the chosen one. */
export function ArticlePicker({ articles, onPick, placeholder = 'Išči artikel' }: {
  articles: ArticleLite[];
  onPick: (a: ArticleLite) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const matches = query.trim() ? articles.filter(a => matchesQuery(a.name, query)).slice(0, 6) : [];
  return (
    <div>
      <Input value={query} onChange={e => setQuery(e.target.value)} placeholder={placeholder} className="h-8 text-xs" />
      {matches.length > 0 && (
        <div className="mt-1 rounded-md border border-border bg-popover">
          {matches.map(m => (
            <button key={m.id} type="button" onClick={() => { onPick(m); setQuery(''); }}
              className="block w-full text-left px-2 py-1.5 text-xs hover:bg-accent">
              {m.name} <span className="text-muted-foreground">({m.unit})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const toNum = (v: string) => Number(v.replace(',', '.'));

/**
 * Adds one recipe line: selling 1 x salesName uses `factor` `unit` of the picked article.
 * With `salesName` given the name is fixed; otherwise the user types it.
 */
export function SalesRecipeForm({ articles, salesName, onDone, placeholder }: {
  articles: ArticleLite[];
  salesName?: string;
  onDone?: () => void;
  placeholder?: string;
}) {
  const { addRecipe } = useSalesRecipes();
  const [name, setName] = useState(salesName ?? '');
  const [picked, setPicked] = useState<ArticleLite | null>(null);
  const [factor, setFactor] = useState('1');
  const [unit, setUnit] = useState('');
  const [saving, setSaving] = useState(false);

  const pick = (a: ArticleLite) => { setPicked(a); setUnit(a.unit); };
  const save = async () => {
    const f = toNum(factor);
    const n = (salesName ?? name).trim();
    if (!picked || !n || !(f > 0)) return;
    setSaving(true);
    try {
      await addRecipe({ salesName: n, articleId: picked.id, factor: f, unit: unit.trim() });
      setPicked(null); setFactor('1'); setUnit('');
      if (!salesName) setName('');
      onDone?.();
    } catch (e) {
      toast({ title: 'Shranjevanje ni uspelo', description: String((e as Error).message ?? e), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-1.5">
      {salesName === undefined && (
        <Input value={name} onChange={e => setName(e.target.value)} placeholder="Prodajni naziv (kot v izvozu prodaje)" className="h-8 text-xs" />
      )}
      {picked ? (
        <div className="flex items-center gap-1.5">
          <span className="text-xs flex-1 min-w-0 truncate font-medium">{picked.name}</span>
          <Input value={factor} onChange={e => setFactor(e.target.value)} inputMode="decimal" aria-label="Količina na 1 prodano"
            className="h-7 w-16 text-xs text-right px-1" autoFocus onKeyDown={e => { if (e.key === 'Enter') save(); }} />
          <Input value={unit} onChange={e => setUnit(e.target.value)} aria-label="Enota" placeholder="enota"
            className="h-7 w-14 text-xs px-1" onKeyDown={e => { if (e.key === 'Enter') save(); }} />
          <Button size="sm" className="h-7 px-2" onClick={save} disabled={saving} aria-label="Shrani"><Check className="w-3.5 h-3.5" /></Button>
          <button type="button" onClick={() => setPicked(null)} className="p-0.5 text-muted-foreground" aria-label="Prekliči"><X className="w-3.5 h-3.5" /></button>
        </div>
      ) : (
        <ArticlePicker articles={articles} onPick={pick} placeholder={placeholder ?? '+ Dodaj artikel (išči)'} />
      )}
    </div>
  );
}
