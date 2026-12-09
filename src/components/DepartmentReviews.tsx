import { useState } from 'react';
import { Check, Inbox, PackageCheck, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { clearReviews, saveReviews } from '@/data/departments';
import { reviewDecision, type ReviewItem } from '@/lib/departmentRequests';
import { fmtQty } from '@/lib/recipes';

interface ArticleInfo { id: string; name: string; unit: string }

interface Props {
  items: ReviewItem[];
  articleOf: (id: string) => ArticleInfo | undefined;
  departmentName: (id: string) => string;
}

/**
 * "Prejeto od oddelkov": what departments submitted, per article. The buyer confirms it (it goes
 * into the order), says it is in stock, or orders only part of it. Nothing is ordered before that.
 */
export function DepartmentReviews({ items, articleOf, departmentName }: Props) {
  const [open, setOpen] = useState(false);
  const pending = items.filter(i => i.approved === null);
  const decided = items.filter(i => i.approved !== null);
  if (items.length === 0) return null;

  const groups = (list: ReviewItem[]) => {
    const ids = [...new Set(list.map(i => i.departmentId))];
    return ids.map(id => ({ id, items: list.filter(i => i.departmentId === id) }));
  };

  return (
    <>
      {pending.length > 0 ? (
        <button type="button" onClick={() => setOpen(true)}
          className="mx-3 mb-2 w-[calc(100%-1.5rem)] flex items-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-left text-sm text-sky-900 dark:bg-sky-900/30 dark:text-sky-100">
          <Inbox className="w-4 h-4 shrink-0" />
          <span className="flex-1">Prejeto od oddelkov: <b>{pending.length}</b> čaka na pregled. Tapni in potrdi ali zavrni.</span>
        </button>
      ) : (
        <div className="px-3 mb-1 text-right">
          <Button variant="ghost" size="sm" className="h-6 text-[11px] text-muted-foreground gap-1" onClick={() => setOpen(true)}>
            <Inbox className="w-3 h-3" /> Prejeto od oddelkov
          </Button>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Prejeto od oddelkov</DialogTitle>
            <DialogDescription>
              V naročilo gre samo to, kar potrdiš. Če imaš del na zalogi, vpiši količino, ki jo še naročiš.
            </DialogDescription>
          </DialogHeader>
          {pending.length === 0 && <p className="text-sm text-muted-foreground">Vse je pregledano.</p>}
          {groups(pending).map(g => (
            <section key={g.id} className="space-y-2">
              <h3 className="text-sm font-semibold text-primary">{departmentName(g.id)}</h3>
              {g.items.map(i => (
                <PendingRow key={`${i.departmentId}/${i.articleId}`} item={i} article={articleOf(i.articleId)} />
              ))}
            </section>
          ))}
          {decided.length > 0 && (
            <section className="space-y-1 pt-3 border-t border-border">
              <h3 className="text-sm font-semibold">Pregledano, še ni naročeno</h3>
              {groups(decided).map(g => g.items.map(i => (
                <DecidedRow key={`${i.departmentId}/${i.articleId}`} item={i} article={articleOf(i.articleId)}
                  department={departmentName(g.id)} />
              )))}
            </section>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PendingRow({ item, article }: { item: ReviewItem; article?: ArticleInfo }) {
  const [value, setValue] = useState(fmtQty(item.need));
  const n = Number(value.replace(',', '.'));
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0;
  const unit = article?.unit ?? '';
  const decide = (q: number) => saveReviews({ reviews: reviewDecision(item, q) });

  return (
    <div className="rounded-lg border border-border p-2 space-y-1.5">
      <div className="flex items-baseline gap-2 text-sm">
        <b className="flex-1 min-w-0 truncate">{article?.name ?? 'Artikel'}</b>
        <span className="text-xs text-muted-foreground shrink-0">želijo {fmtQty(item.need)} {unit}</span>
      </div>
      <div className="flex items-center gap-1.5 text-xs flex-wrap">
        <span>Naroči</span>
        <Input value={value} onChange={e => setValue(e.target.value)} inputMode="decimal" className="h-8 w-20 text-sm text-right"
          aria-label={`Količina za ${article?.name ?? 'artikel'}`} />
        <span>{unit}</span>
        <div className="ml-auto flex gap-1.5">
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => decide(0)}>
            <PackageCheck className="w-3.5 h-3.5" /> Na zalogi
          </Button>
          <Button size="sm" className="h-8 gap-1" disabled={!valid} onClick={() => decide(n)}>
            <Check className="w-3.5 h-3.5" /> Potrdi
          </Button>
        </div>
      </div>
    </div>
  );
}

function DecidedRow({ item, article, department }: { item: ReviewItem; article?: ArticleInfo; department: string }) {
  const unit = article?.unit ?? '';
  const approved = item.approved ?? 0;
  const text = approved === 0 ? 'na zalogi, ne naročiš'
    : approved < item.need ? `naročiš ${fmtQty(approved)} ${unit}, ${fmtQty(item.need - approved)} ${unit} na zalogi`
      : `naročiš ${fmtQty(approved)} ${unit}`;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="flex-1 min-w-0">
        <b>{article?.name ?? 'Artikel'}</b> <span className="text-xs text-muted-foreground">({department}, {fmtQty(item.need)} {unit})</span>
        <span className="block text-xs">{text}</span>
      </span>
      <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs"
        onClick={() => clearReviews({ keys: item.parts.map(p => ({ requestId: p.requestId, articleId: item.articleId })) })}>
        <Undo2 className="w-3.5 h-3.5" /> Spremeni
      </Button>
    </div>
  );
}
