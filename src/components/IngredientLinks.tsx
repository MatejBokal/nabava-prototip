import { useState } from 'react';
import { Link2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { saveLink } from '@/data/departments';
import type { IngredientLink } from '@/lib/departmentRequests';
import { suggestFactor } from '@/lib/unitFactor';
import { fmtQty } from '@/lib/recipes';
import { matchesQuery } from '@/lib/utils';

export interface Unlinked { ingredientKey: string; unit: string; name: string; quantity: number; departmentIds: string[] }
interface ArticleOption { id: string; name: string; unit: string }

interface Props {
  organizationId: string;
  unlinked: Unlinked[];
  links: IngredientLink[];
  articles: ArticleOption[];
  departmentName: (id: string) => string;
}

/**
 * The buyer's inbox: raw materials departments need that are not linked to an article yet.
 * Each is linked once (with a unit conversion) and from then on counts on the article.
 */
export function IngredientLinks({ organizationId, unlinked, links, articles, departmentName }: Props) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (unlinked.length === 0 && links.length === 0) return null;

  return (
    <>
      {unlinked.length > 0 ? (
        <button type="button" onClick={() => setOpen(true)}
          className="mx-3 mb-2 w-[calc(100%-1.5rem)] flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
          <Link2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">Nepovezane sestavine oddelkov: <b>{unlinked.length}</b>. Tapni in jih poveži z artikli.</span>
        </button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Sestavine oddelkov</DialogTitle>
            <DialogDescription>
              Vsako sestavino poveži z artiklom enkrat. Povezava velja za vse recepte in vse prihodnje plane.
            </DialogDescription>
          </DialogHeader>
          {unlinked.length === 0 && <p className="text-sm text-muted-foreground">Vse sestavine so povezane.</p>}
          <div className="space-y-2">
            {unlinked.map(u => (
              <LinkEditor key={`${u.ingredientKey}|${u.unit}`} organizationId={organizationId} articles={articles}
                ingredientKey={u.ingredientKey} unit={u.unit} name={u.name}
                detail={`${fmtQty(u.quantity)} ${u.unit} · ${u.departmentIds.map(departmentName).join(', ')}`} />
            ))}
          </div>
          {links.length > 0 && (
            <div className="pt-2">
              <Button variant="ghost" size="sm" className="px-0 text-xs" onClick={() => setShowAll(v => !v)}>
                {showAll ? 'Skrij povezane' : `Že povezane (${links.length}): spremeni`}
              </Button>
              {showAll && (
                <div className="space-y-2 mt-1">
                  {[...links].sort((a, b) => a.ingredientKey.localeCompare(b.ingredientKey, 'sl')).map(l => (
                    <LinkEditor key={`${l.ingredientKey}|${l.unit}`} organizationId={organizationId} articles={articles}
                      ingredientKey={l.ingredientKey} unit={l.unit} name={l.ingredientKey} current={l} />
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {unlinked.length === 0 && (
        <div className="px-3 mb-1 text-right">
          <Button variant="ghost" size="sm" className="h-6 text-[11px] text-muted-foreground gap-1" onClick={() => { setShowAll(true); setOpen(true); }}>
            <Link2 className="w-3 h-3" /> Povezave sestavin
          </Button>
        </div>
      )}
    </>
  );
}

function LinkEditor({ organizationId, articles, ingredientKey, unit, name, detail, current }: {
  organizationId: string; articles: ArticleOption[]; ingredientKey: string; unit: string; name: string;
  detail?: string; current?: IngredientLink;
}) {
  const [query, setQuery] = useState('');
  const [articleId, setArticleId] = useState(current?.articleId ?? '');
  const article = articles.find(a => a.id === articleId);
  const [factor, setFactor] = useState(current ? fmtQty(current.factor) : '');
  const matches = query.trim() ? articles.filter(a => matchesQuery(a.name, query)).slice(0, 8) : [];
  const n = Number(factor.replace(',', '.'));
  const valid = !!article && Number.isFinite(n) && n > 0;

  const choose = (a: ArticleOption) => {
    setArticleId(a.id);
    setQuery('');
    if (!current || current.articleId !== a.id) setFactor(fmtQty(suggestFactor(unit, a.unit)));
  };

  return (
    <div className="rounded-lg border border-border p-2 space-y-1.5">
      <div className="text-sm"><b>{name}</b> <span className="text-xs text-muted-foreground">({unit || 'brez enote'})</span></div>
      {detail && <div className="text-xs text-muted-foreground">Potrebno: {detail}</div>}
      {article ? (
        <div className="flex items-center gap-1 text-sm">
          <span className="flex-1 min-w-0 truncate">→ {article.name} ({article.unit})</span>
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Izberi drug artikel" onClick={() => setArticleId('')}><X className="w-3.5 h-3.5" /></Button>
        </div>
      ) : (
        <>
          <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Poišči artikel..." className="h-8 text-sm" aria-label={`Artikel za ${name}`} />
          {matches.map(a => (
            <button key={a.id} type="button" onClick={() => choose(a)} className="block w-full text-left text-sm px-2 py-1 rounded hover:bg-accent">
              {a.name} <span className="text-xs text-muted-foreground">({a.unit})</span>
            </button>
          ))}
        </>
      )}
      {article && (
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <span>1 {unit || 'enota'} =</span>
          <Input value={factor} onChange={e => setFactor(e.target.value)} inputMode="decimal" className="h-7 w-20 text-xs" aria-label="Pretvorba" />
          <span>{article.unit}</span>
          <Button size="sm" className="h-7 ml-auto" disabled={!valid}
            onClick={() => saveLink({ organizationId, ingredientKey, unit, articleId: article.id, factor: n })}>
            Shrani
          </Button>
        </div>
      )}
    </div>
  );
}
