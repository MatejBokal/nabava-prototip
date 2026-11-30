import { useMemo, useRef, useState } from 'react';
import { Article, OrderEntry } from '@/types/nabavni';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { parseSalesFile, computeImport, SalesRow } from '@/lib/salesImport';
import { useSalesRecipes } from '@/hooks/useSalesRecipes';
import { useRecipes } from '@/hooks/useRecipes';
import { SalesRecipeForm } from './SalesRecipeForm';
import { FileUp, Loader2, Plus } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  articles: Article[];
  updateOrder: (articleId: string, updates: Partial<OrderEntry>) => void;
}

export function ImportSalesDialog({ open, onOpenChange, articles, updateOrder }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { recipes, packagings, refresh } = useSalesRecipes();
  const { articles: allArticles } = useRecipes();
  const [loading, setLoading] = useState(false);
  const [sales, setSales] = useState<SalesRow[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  // Recomputed whenever recipes change, so a recipe added below shows up at once.
  const result = useMemo(() => (sales ? computeImport(sales, recipes, packagings) : null), [sales, recipes, packagings]);

  const nameById = new Map(allArticles.map(a => [a.id, a.name]));
  // Only articles in the current view (category) can be filled in here.
  const inView = new Set(articles.map(a => a.id));
  const lines = (result?.lines ?? []).map(l => ({ ...l, name: nameById.get(l.articleId) ?? '?', inView: inView.has(l.articleId) }));
  const fillable = lines.filter(l => l.inView);

  const reset = () => { setSales(null); setAdding(null); };

  const handleFile = async (file: File) => {
    setLoading(true);
    reset();
    try {
      const [parsed] = await Promise.all([parseSalesFile(file), refresh()]);
      setSales(parsed);
    } catch (e) {
      console.error(e);
      toast({ title: 'Uvoz ni uspel', description: String((e as Error).message ?? e), variant: 'destructive' });
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const apply = async () => {
    for (const l of fillable) {
      await updateOrder(l.articleId, { manualOrderQty: l.packages });
    }
    toast({ title: 'Nabava izpolnjena', description: `Izpolnjenih ${fillable.length} artiklov iz prodaje.` });
    onOpenChange(false);
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Uvozi prodajo</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Recepture se urejajo v Nastavitvah (Recepture za uvoz prodaje).
          </p>

          <input
            ref={fileRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
          <Button onClick={() => fileRef.current?.click()} disabled={loading} className="w-full gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
            {loading ? 'Berem…' : 'Izberi tedenski izvoz (.xls)'}
          </Button>

          {result && (
            <div className="space-y-3 pt-1">
              <p className="text-xs text-muted-foreground">Prebranih {sales?.length ?? 0} prodajnih postavk.</p>

              {lines.length > 0 && (
                <div className="rounded-lg border border-border divide-y divide-border">
                  {lines.map(l => (
                    <div key={l.articleId} className={`px-3 py-2 flex items-center justify-between gap-2 text-sm ${l.inView ? '' : 'opacity-50'}`}>
                      <span className="truncate">{l.name}{!l.inView && ' (drug pogled)'}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {String(l.consumption).replace('.', ',')} {l.consumptionUnit} → <b className="text-foreground">{l.packages} {l.packageUnit}</b>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {result.unknown.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">
                    Prodajni nazivi brez recepture ({result.unknown.length}). Dodaj artikel, ali pa jih pusti, če ne porabljajo zaloge:
                  </p>
                  <div className="rounded-lg border border-dashed border-border max-h-64 overflow-y-auto divide-y divide-border">
                    {result.unknown.map(u => (
                      <div key={u.name} className="px-3 py-1.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{u.name}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-muted-foreground">{String(u.qty).replace('.', ',')}</span>
                            {adding !== u.name && (
                              <button type="button" onClick={() => setAdding(u.name)} aria-label={`Dodaj recepturo za ${u.name}`}
                                className="p-0.5 text-primary hover:text-primary/80">
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </span>
                        </div>
                        {adding === u.name && (
                          <SalesRecipeForm articles={allArticles} salesName={u.name} onDone={() => setAdding(null)} />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button onClick={apply} disabled={fillable.length === 0} className="w-full bg-green-600 hover:bg-green-700 text-white">
                Izpolni nabavo ({fillable.length} artiklov)
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
