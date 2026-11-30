import { useMemo, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DebouncedInput } from './DebouncedInput';
import { ArticlePicker, SalesRecipeForm } from './SalesRecipeForm';
import { useRecipes, ArticleLite } from '@/hooks/useRecipes';
import { useSalesRecipes } from '@/hooks/useSalesRecipes';
import { matchesQuery } from '@/lib/utils';
import { matchRecipeRows, parseRecipeWorkbook, SalesRecipe } from '@/lib/salesImport';
import { toast } from '@/hooks/use-toast';
import { FileUp, Loader2, Trash2, X, AlertTriangle } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const PAGE = 30;
const toNum = (v: string) => Number(v.replace(',', '.'));
const fmt = (n: number) => String(n).replace('.', ',');

/** Settings section: recipes for the weekly sales import, package sizes, and import from Excel. */
export function SalesRecipeSettings() {
  const { articles } = useRecipes();
  const sr = useSalesRecipes();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const byId = useMemo(() => new Map(articles.map(a => [a.id, a])), [articles]);

  const groups = useMemo(() => {
    const m = new Map<string, SalesRecipe[]>();
    for (const r of sr.recipes) m.set(r.salesName, [...(m.get(r.salesName) ?? []), r]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'sl'));
  }, [sr.recipes]);

  const filtered = query.trim()
    ? groups.filter(([name, lines]) =>
        matchesQuery(name, query) || lines.some(l => matchesQuery(byId.get(l.articleId)?.name ?? '', query)))
    : groups;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">Recepture za uvoz prodaje</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Za vsak prodajni naziv iz tedenskega izvoza: katere artikle porabi in koliko na 1 prodano.
          Pri uvozu prodaje se poraba zaokroži navzgor na cela pakiranja.
        </p>
      </div>

      <ExcelImport articles={articles} />

      <div className="bg-card rounded-lg p-3 space-y-2">
        <div className="font-medium text-sm">Nov prodajni naziv</div>
        <SalesRecipeForm articles={articles} />
      </div>

      <div className="space-y-2">
        <Input value={query} onChange={e => { setQuery(e.target.value); setShown(PAGE); }}
          placeholder={`Išči med ${groups.length} prodajnimi nazivi ali artikli`} className="h-9 text-sm" />
        {!sr.loaded && <p className="text-xs text-muted-foreground">Nalagam…</p>}
        {sr.loaded && groups.length === 0 && (
          <p className="text-xs text-muted-foreground">Še ni receptur. Dodaj prvo zgoraj ali uvozi Excel datoteko.</p>
        )}
        {filtered.slice(0, shown).map(([name, lines]) => (
          <SalesNameCard key={lines[0].id}name={name} lines={lines} articles={articles} byId={byId} onDelete={() => setToDelete(name)} />
        ))}
        {filtered.length > shown && (
          <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => setShown(s => s + PAGE)}>
            Pokaži več ({filtered.length - shown})
          </Button>
        )}
      </div>

      <PackagingList articles={articles} byId={byId} />

      <AlertDialog open={toDelete !== null} onOpenChange={o => { if (!o) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Izbriši recepturo?</AlertDialogTitle>
            <AlertDialogDescription>
              Prodajni naziv „{toDelete}“ in vsi njegovi artikli bodo odstranjeni.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (toDelete) sr.deleteSalesName(toDelete); setToDelete(null); }}>
              Izbriši
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SalesNameCard({ name, lines, articles, byId, onDelete }: {
  name: string;
  lines: SalesRecipe[];
  articles: ArticleLite[];
  byId: Map<string, ArticleLite>;
  onDelete: () => void;
}) {
  const { updateRecipe, deleteRecipe, renameSalesName } = useSalesRecipes();
  return (
    <div className="bg-card rounded-lg p-3 space-y-1.5">
      <div className="flex items-center gap-1.5">
        <DebouncedInput value={name} debounceMs={800} onDebouncedChange={v => renameSalesName(name, v)}
          className="h-8 text-sm font-medium flex-1" aria-label="Prodajni naziv" />
        <button type="button" onClick={onDelete} className="p-1 text-destructive/60 hover:text-destructive" aria-label="Izbriši prodajni naziv">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {lines.map(r => (
        <div key={r.id} className="flex items-center gap-1.5 pl-1">
          <span className="text-xs flex-1 min-w-0 truncate">{byId.get(r.articleId)?.name ?? '?'}</span>
          <DebouncedInput type="text" inputMode="decimal" value={fmt(r.factor)} aria-label="Količina na 1 prodano"
            onDebouncedChange={v => { const n = toNum(v); if (n > 0) updateRecipe(r.id, { factor: n }); }}
            className="h-7 w-16 text-xs text-right px-1" />
          <DebouncedInput value={r.unit} aria-label="Enota" onDebouncedChange={v => updateRecipe(r.id, { unit: v.trim() })}
            className="h-7 w-14 text-xs px-1" />
          <button type="button" onClick={() => deleteRecipe(r.id)} className="p-0.5 text-destructive/60 hover:text-destructive" aria-label="Odstrani artikel">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <SalesRecipeForm articles={articles} salesName={name} />
    </div>
  );
}

function PackagingList({ articles, byId }: { articles: ArticleLite[]; byId: Map<string, ArticleLite> }) {
  const { packagings, setPackaging, deletePackaging } = useSalesRecipes();
  const [query, setQuery] = useState('');
  const rows = packagings
    .map(p => ({ ...p, name: byId.get(p.articleId)?.name ?? '?' }))
    .filter(p => matchesQuery(p.name, query))
    .sort((a, b) => a.name.localeCompare(b.name, 'sl'));
  const without = articles.filter(a => !packagings.some(p => p.articleId === a.id));

  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Pakiranja</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Koliko enot je v enem pakiranju. Artikel brez pakiranja se naroča po 1 enoto.
        </p>
      </div>
      {packagings.length > 8 && (
        <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Išči pakiranje" className="h-8 text-xs" />
      )}
      <div className="bg-card rounded-lg p-3 space-y-1.5">
        {rows.map(p => (
          <div key={p.articleId} className="flex items-center gap-1.5">
            <span className="text-xs flex-1 min-w-0 truncate">{p.name}</span>
            <DebouncedInput type="text" inputMode="decimal" value={fmt(p.packageSize)} aria-label="Velikost pakiranja"
              onDebouncedChange={v => { const n = toNum(v); if (n > 0) setPackaging(p.articleId, n, p.unit); }}
              className="h-7 w-16 text-xs text-right px-1" />
            <DebouncedInput value={p.unit} aria-label="Enota pakiranja" placeholder="enota"
              onDebouncedChange={v => setPackaging(p.articleId, p.packageSize, v.trim())}
              className="h-7 w-14 text-xs px-1" />
            <button type="button" onClick={() => deletePackaging(p.articleId)} className="p-0.5 text-destructive/60 hover:text-destructive" aria-label="Odstrani pakiranje">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <ArticlePicker articles={without} placeholder="+ Dodaj pakiranje (išči artikel)"
          onPick={a => setPackaging(a.id, 1, a.unit)} />
      </div>
    </div>
  );
}

function ExcelImport({ articles }: { articles: ArticleLite[] }) {
  const { saveImported } = useSalesRecipes();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  const handle = async (file: File) => {
    setLoading(true);
    setMissing([]);
    try {
      const matched = matchRecipeRows(await parseRecipeWorkbook(file), articles);
      await saveImported(matched.recipes, matched.packagings);
      setMissing(matched.missingArticles);
      const names = new Set(matched.recipes.map(r => r.salesName)).size;
      toast({
        title: 'Recepture uvožene',
        description: `${names} prodajnih nazivov (${matched.recipes.length} vrstic), ${matched.packagings.length} pakiranj.`,
      });
    } catch (e) {
      console.error(e);
      toast({ title: 'Uvoz ni uspel', description: String((e as Error).message ?? e), variant: 'destructive' });
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="bg-card rounded-lg p-3 space-y-2">
      <div className="font-medium text-sm">Uvozi iz Excela</div>
      <p className="text-xs text-muted-foreground">
        Datoteka z zavihkoma <b>Recepture</b> (prodajni naziv, artikel, količina, enota) in <b>Pakiranja</b> (artikel,
        velikost, enota), npr. Google preglednica, prenesena kot .xlsx. Prva vrstica je glava. Prodajnim nazivom iz
        datoteke se recepture zamenjajo, ostali ostanejo, kot so.
      </p>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handle(f); }} />
      <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={loading || articles.length === 0} className="w-full gap-2">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
        {loading ? 'Uvažam…' : 'Izberi datoteko (.xlsx)'}
      </Button>
      {missing.length > 0 && (
        <p className="text-xs text-destructive flex gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          Teh artiklov ni v aplikaciji, zato njihove vrstice niso uvožene: {missing.join(', ')}.
        </p>
      )}
    </div>
  );
}
