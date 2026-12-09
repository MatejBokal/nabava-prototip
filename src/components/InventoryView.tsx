import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Download, FileSpreadsheet, FileText, Pencil, Check, RotateCcw, Trash2, Warehouse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DebouncedInput } from '@/components/DebouncedInput';
import { StockCalcInput } from '@/components/StockCalcInput';
import { SyncStatus } from '@/components/SyncStatus';
import { useInventory } from '@/hooks/useInventory';
import { usePermissions } from '@/hooks/usePermissions';
import { useCategories } from '@/hooks/useCategories';
import { useOrganization } from '@/hooks/useDepartments';
import { deleteInventory, finishInventory, saveShelf, setCount } from '@/data/inventory';
import { currentUserEmail } from '@/lib/currentUser';
import { matchesQuery } from '@/lib/utils';
import {
  buildLines, countUnit, countedSummary, exportFileName, exportRows, fmt, packLabel, toBaseQuantity, toCsv, toXlsx,
  type InventoryLine, type Shelf,
} from '@/lib/inventory';

const LAST_STORAGE = 'nabava:inventory-storage';

interface ExportJob { lines: InventoryLine[]; storageName: string; category: string; date: Date }

function download(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "6", "1,5" -> number; empty or invalid -> null. */
function parseSize(v: string): number | null {
  const t = v.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Inventory per storage, counted shelf to list, with export and history. */
export function InventoryView({ onBack }: { onBack: () => void }) {
  const perms = usePermissions();
  const { categories } = useCategories();
  const { organizationId } = useOrganization();
  const { articles, storages, shelfOf, counts, history } = useInventory();

  const seenCategories = useMemo(() => categories.filter(c => perms.seesCategory(c.value)), [categories, perms]);
  const visibleStorages = useMemo(() => {
    const order = new Map(seenCategories.map((c, i) => [c.value, i]));
    return storages
      .filter(s => order.has(s.category) && perms.seesStorage(s.id))
      .sort((a, b) => (order.get(a.category)! - order.get(b.category)!) || a.sortOrder - b.sortOrder);
  }, [storages, seenCategories, perms]);
  const categoryLabel = (value: string) => categories.find(c => c.value === value)?.label ?? value;

  const [storageId, setStorageId] = useState<string>(() => localStorage.getItem(LAST_STORAGE) ?? '');
  const storage = visibleStorages.find(s => s.id === storageId) ?? visibleStorages[0];
  useEffect(() => { if (storage) localStorage.setItem(LAST_STORAGE, storage.id); }, [storage]);

  const [tab, setTab] = useState<'count' | 'history'>('count');
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [openInventory, setOpenInventory] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const canCount = perms.can('inventory');
  const canEdit = perms.can('inventory') || perms.can('edit');

  const storageArticles = useMemo(() => (storage ? articles.filter(a => a.storageId === storage.id) : []), [articles, storage]);
  const qty = useMemo(() => {
    const m = new Map<string, number>();
    counts.filter(c => c.storageId === storage?.id).forEach(c => m.set(c.articleId, c.quantity));
    return m;
  }, [counts, storage]);
  const lines = useMemo(() => buildLines(storageArticles, shelfOf, id => qty.get(id) ?? null), [storageArticles, shelfOf, qty]);
  const shown = lines.filter(l => matchesQuery(`${l.position} ${l.article}`, query));
  const summary = countedSummary(lines);
  const storageHistory = history.filter(h => h.storageId === storage?.id);

  const updateShelf = (s: Shelf) => saveShelf({ ...s, organizationId });

  const startNew = () => {
    if (!storage) return;
    finishInventory({
      storageId: storage.id,
      inventory: {
        id: crypto.randomUUID(), organizationId: organizationId ?? undefined, storageId: storage.id,
        storageName: storage.name, category: categoryLabel(storage.category), createdAt: new Date().toISOString(),
        createdByEmail: currentUserEmail() ?? '', lines,
      },
    });
    setConfirmNew(false);
  };

  const runExport = (kind: 'xlsx' | 'csv') => {
    if (!exportJob) return;
    const rows = exportRows(exportJob.lines, { storageName: exportJob.storageName, category: exportJob.category, date: exportJob.date });
    const name = exportFileName(exportJob.storageName, exportJob.date, kind);
    if (kind === 'csv') download(toCsv(rows), 'text/csv;charset=utf-8', name);
    else download(toXlsx(rows, exportJob.storageName), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', name);
    setExportJob(null);
  };

  return (
    <div className="max-w-lg mx-auto min-h-dvh bg-background pb-28">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border">
        <SyncStatus />
        <div className="px-3 pt-3 pb-2 flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onBack} title="Nazaj"><ArrowLeft className="w-5 h-5" /></Button>
          <Warehouse className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold flex-1">Inventura</h1>
          {canEdit && tab === 'count' && storage && (
            <Button variant={editing ? 'default' : 'outline'} size="sm" className="gap-1" onClick={() => setEditing(v => !v)}>
              {editing ? <><Check className="w-4 h-4" /> Končano</> : <><Pencil className="w-4 h-4" /> Pozicije</>}
            </Button>
          )}
        </div>
        {visibleStorages.length > 0 && (
          <div className="px-3 pb-2 flex gap-2">
            <select
              aria-label="Skladišče"
              className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm"
              value={storage?.id ?? ''}
              onChange={e => { setStorageId(e.target.value); setOpenInventory(null); }}
            >
              {visibleStorages.map(s => (
                <option key={s.id} value={s.id}>{categoryLabel(s.category)} · {s.name}</option>
              ))}
            </select>
          </div>
        )}
        {storage && (
          <div className="px-3 pb-2 flex gap-1">
            {(['count', 'history'] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium ${tab === t ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                {t === 'count' ? `Štetje ${summary.counted}/${summary.total}` : `Zgodovina (${storageHistory.length})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {!storage && (
        <p className="px-6 py-16 text-center text-sm text-muted-foreground">Ni skladišč, ki bi jih lahko štel. Skladišča se dodajo na nabavnem listu.</p>
      )}

      {storage && tab === 'count' && (
        <>
          {lines.length > 8 && (
            <div className="px-3 py-2">
              <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Išči artikel ali pozicijo" className="h-9" />
            </div>
          )}
          {lines.length === 0 && (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">V tem skladišču ni artiklov.</p>
          )}
          {editing && lines.length > 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Vpiši pozicijo na polici (npr. A3) in kako je artikel na polici: pakiranje (npr. karton) in koliko osnovnih enot je v njem. Seznam se razvrsti po pozicijah.
            </p>
          )}
          <div>
            {shown.map(l => {
              const shelf = shelfOf(l.articleId);
              return editing
                ? <ShelfEditRow key={l.articleId} line={l} shelf={shelf} onSave={updateShelf} />
                : (
                  <div key={l.articleId} className="flex items-center gap-2 px-3 py-2 border-b border-border">
                    <span className="w-11 shrink-0 font-mono text-xs text-muted-foreground truncate">{l.position || '–'}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm truncate">{l.article}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {packLabel(shelf, l.unit)}
                        {l.quantity !== null && shelf.packName.trim() && l.baseQuantity !== null && ` · = ${fmt(l.baseQuantity)} ${l.unit}`}
                      </div>
                    </div>
                    <div className="w-20 shrink-0">
                      <StockCalcInput
                        value={l.quantity}
                        placeholder="kol."
                        ariaLabel={`Količina ${l.article}`}
                        disabled={!canCount}
                        onCommit={v => setCount({ storageId: storage.id, articleId: l.articleId, quantity: v, organizationId })}
                      />
                    </div>
                    <span className="w-12 shrink-0 text-xs text-muted-foreground truncate">{countUnit(shelf, l.unit)}</span>
                  </div>
                );
            })}
          </div>
        </>
      )}

      {storage && tab === 'history' && (
        <div>
          {storageHistory.length === 0 && (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">Še ni shranjenih inventur. Inventura se shrani, ko pritisneš »Nova inventura«.</p>
          )}
          {storageHistory.map(h => {
            const open = openInventory === h.id;
            const s = countedSummary(h.lines);
            const date = new Date(h.createdAt);
            return (
              <div key={h.id} className="border-b border-border">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button className="flex-1 flex items-center gap-2 text-left min-w-0" onClick={() => setOpenInventory(open ? null : h.id)}>
                    {open ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{date.toLocaleString('sl-SI', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                      <div className="text-xs text-muted-foreground truncate">{s.counted}/{s.total} preštetih{h.createdByEmail ? ` · ${h.createdByEmail}` : ''}</div>
                    </div>
                  </button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" title="Izvozi"
                    onClick={() => setExportJob({ lines: h.lines, storageName: h.storageName, category: h.category, date })}>
                    <Download className="w-4 h-4" />
                  </Button>
                  {perms.isAdmin && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Izbriši" onClick={() => setPendingDelete(h.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                {open && (
                  <div className="px-3 pb-3">
                    {h.lines.map(l => (
                      <div key={l.articleId} className="flex items-center gap-2 py-1 text-xs border-t border-border/50">
                        <span className="w-11 shrink-0 font-mono text-muted-foreground truncate">{l.position || '–'}</span>
                        <span className="flex-1 min-w-0 truncate">{l.article} <span className="text-muted-foreground">· {l.pack}</span></span>
                        <span className="shrink-0 text-right">
                          {l.quantity === null ? '–' : fmt(l.quantity)}
                          {l.baseQuantity !== null && l.pack !== l.unit && <span className="text-muted-foreground"> = {fmt(l.baseQuantity)} {l.unit}</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {storage && tab === 'count' && lines.length > 0 && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-30 bg-background/95 backdrop-blur-sm border-t border-border pb-[var(--safe-bottom)]">
          <div className="px-3 py-2 flex gap-2">
            <Button variant="outline" className="flex-1 gap-2"
              onClick={() => setExportJob({ lines, storageName: storage.name, category: categoryLabel(storage.category), date: new Date() })}>
              <Download className="w-4 h-4" /> Izvozi
            </Button>
            {canCount && (
              <Button variant="outline" className="flex-1 gap-2" onClick={() => setConfirmNew(true)}>
                <RotateCcw className="w-4 h-4" /> Nova inventura
              </Button>
            )}
          </div>
        </div>
      )}

      <Dialog open={exportJob !== null} onOpenChange={o => { if (!o) setExportJob(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Izvozi inventuro</DialogTitle>
            <DialogDescription>{exportJob?.storageName} · {exportJob?.date.toLocaleDateString('sl-SI')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Button className="gap-2" onClick={() => runExport('xlsx')}><FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)</Button>
            <Button variant="outline" className="gap-2" onClick={() => runExport('csv')}><FileText className="w-4 h-4" /> CSV</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmNew} onOpenChange={setConfirmNew}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nova inventura za »{storage?.name}«?</AlertDialogTitle>
            <AlertDialogDescription>
              {summary.counted > 0
                ? `Trenutno štetje (${summary.counted}/${summary.total} preštetih) se shrani v zgodovino, seznam pa se počisti za vse.`
                : 'Seznam je prazen, zato se v zgodovino nič ne shrani.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={startNew}>Shrani in počisti</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={pendingDelete !== null} onOpenChange={o => { if (!o) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Izbriši shranjeno inventuro?</AlertDialogTitle>
            <AlertDialogDescription>Inventura bo izbrisana iz zgodovine za vse. Tega ni mogoče razveljaviti.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (pendingDelete) deleteInventory({ id: pendingDelete }); setPendingDelete(null); }}>Izbriši</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ShelfEditRow({ line, shelf, onSave }: { line: InventoryLine; shelf: Shelf; onSave: (s: Shelf) => void }) {
  const base = shelf.packName.trim() && shelf.packSize ? toBaseQuantity(1, shelf) : null;
  return (
    <div className="px-3 py-2 border-b border-border space-y-1.5">
      <div className="text-sm font-medium truncate">{line.article} <span className="text-xs text-muted-foreground font-normal">({line.unit})</span></div>
      <div className="flex items-center gap-2">
        <DebouncedInput aria-label={`Pozicija ${line.article}`} placeholder="Pozicija" className="h-8 w-20 text-xs"
          value={shelf.position} onDebouncedChange={v => onSave({ ...shelf, position: v })} />
        <DebouncedInput aria-label={`Pakiranje ${line.article}`} placeholder={`Pakiranje (${line.unit})`} className="h-8 flex-1 text-xs"
          value={shelf.packName} onDebouncedChange={v => onSave({ ...shelf, packName: v })} />
        <DebouncedInput aria-label={`Velikost pakiranja ${line.article}`} placeholder="vsebuje" inputMode="decimal" className="h-8 w-16 text-xs text-right"
          disabled={!shelf.packName.trim()}
          value={shelf.packSize === null ? '' : fmt(shelf.packSize)} onDebouncedChange={v => onSave({ ...shelf, packSize: parseSize(v) })} />
        <span className="w-8 text-xs text-muted-foreground">{line.unit}</span>
      </div>
      {base !== null && <div className="text-[11px] text-muted-foreground">1 {shelf.packName.trim()} = {fmt(base)} {line.unit}</div>}
    </div>
  );
}
