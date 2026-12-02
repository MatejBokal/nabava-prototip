import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileUp, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { queryClient } from '@/data/sync';
import { useDepartmentRecipes } from '@/hooks/useDepartmentRecipes';
import {
  deleteIngredient, deleteRecipe, importRecipes, recipesKey, saveIngredient, saveRecipe,
  type Recipe, type RecipeIngredient, type RecipesData,
} from '@/data/recipes';
import type { Department } from '@/data/departments';
import { parseRecipeWorkbook, toNumber, type RecipeImportResult } from '@/lib/recipeImport';
import { matchesQuery } from '@/lib/utils';
import { fmtQty } from '@/lib/recipes';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The department's recipes: list, editor and import from the measurement workbook. */
export function RecipesPanel({ department }: { department: Department }) {
  const { recipes, ingredients } = useDepartmentRecipes(department.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [importing, setImporting] = useState(false);
  const open = recipes.find(r => r.id === openId);

  if (open) {
    return <RecipeEditor recipe={open} recipes={recipes} ingredients={ingredients} onClose={() => setOpenId(null)} />;
  }

  const add = () => {
    const r: Recipe = {
      id: crypto.randomUUID(), organizationId: department.organizationId, departmentId: department.id, code: null,
      name: 'Nov recept', category: '', yieldQuantity: 1, yieldUnit: 'kos', targetStock: null, currentStock: null, note: '',
    };
    saveRecipe(r);
    setOpenId(r.id);
  };
  const visible = recipes.filter(r => matchesQuery([r.name, r.code, r.category].join(' '), filter))
    .sort((a, b) => a.category.localeCompare(b.category, 'sl') || a.name.localeCompare(b.name, 'sl'));
  const categories = [...new Set(visible.map(r => r.category))];

  return (
    <div className="px-3 pb-[calc(7rem+var(--safe-bottom))]">
      <div className="flex gap-2 py-2">
        <Input placeholder="Iskanje receptov..." value={filter} onChange={e => setFilter(e.target.value)} className="bg-card" />
        <Button size="icon" variant="outline" className="shrink-0" title="Uvozi iz tabele" onClick={() => setImporting(true)}><FileUp className="w-4 h-4" /></Button>
        <Button size="icon" className="shrink-0" title="Nov recept" onClick={add}><Plus className="w-4 h-4" /></Button>
      </div>
      {recipes.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-10">Ni še receptov. Dodaj novega (+) ali jih uvozi iz tabele.</p>
      )}
      {categories.map(c => (
        <section key={c} className="mt-3">
          <h2 className="text-lg font-bold text-primary mb-1">{c || 'Brez kategorije'}</h2>
          <div className="space-y-1">
            {visible.filter(r => r.category === c).map(r => {
              const lines = ingredients.filter(i => i.recipeId === r.id);
              return (
                <button key={r.id} type="button" onClick={() => setOpenId(r.id)}
                  className="w-full flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-left hover:bg-accent">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium break-words">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      za {fmtQty(r.yieldQuantity)} {r.yieldUnit} · {lines.length} sestavin
                    </span>
                  </span>
                  {r.note.includes('[DOPOLNITI]') && <Badge variant="outline" className="text-[10px]">dopolniti</Badge>}
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <ImportDialog open={importing} onClose={() => setImporting(false)} department={department} known={recipes} />
    </div>
  );
}

function RecipeEditor({ recipe, recipes, ingredients, onClose }: {
  recipe: Recipe; recipes: Recipe[]; ingredients: RecipeIngredient[]; onClose: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lines = ingredients.filter(i => i.recipeId === recipe.id).sort((a, b) => a.sortOrder - b.sortOrder);
  const others = recipes.filter(r => r.id !== recipe.id);
  const units = [...new Set([...recipes.map(r => r.yieldUnit), ...ingredients.map(i => i.unit), 'g', 'kg', 'ml', 'l', 'kos'].filter(Boolean))];
  const names = [...new Set([...others.map(r => r.name), ...ingredients.filter(i => !i.subRecipeId).map(i => i.name)])];
  const usedIn = recipes.filter(r => ingredients.some(i => i.recipeId === r.id && i.subRecipeId === recipe.id));

  // Each field saves onto the newest version, so two fields left quickly one after the other both stick.
  const latest = () => queryClient.getQueryData<RecipesData>(recipesKey);
  const set = (patch: Partial<Recipe>) =>
    saveRecipe({ ...(latest()?.recipes.find(r => r.id === recipe.id) ?? recipe), ...patch });
  const setLine = (line: RecipeIngredient, patch: Partial<RecipeIngredient>) => {
    const next = { ...(latest()?.ingredients.find(i => i.id === line.id) ?? line), ...patch };
    // A line named like another recipe of the department is that semi-product, in its unit.
    const sub = others.find(r => same(r.name, next.name));
    next.subRecipeId = sub?.id ?? null;
    if (sub && (patch.name !== undefined || !next.unit)) next.unit = sub.yieldUnit;
    saveIngredient(next);
  };
  const addLine = () => saveIngredient({
    id: crypto.randomUUID(), recipeId: recipe.id, departmentId: recipe.departmentId,
    sortOrder: lines.reduce((m, l) => Math.max(m, l.sortOrder), -1) + 1,
    component: lines.at(-1)?.component ?? '', name: '', quantity: 0, unit: 'g', subRecipeId: null,
  });

  return (
    <div className="px-3 pb-[calc(7rem+var(--safe-bottom))] space-y-4">
      <datalist id="recipe-units">{units.map(u => <option key={u} value={u} />)}</datalist>
      <datalist id="recipe-names">{names.map(n => <option key={n} value={n} />)}</datalist>
      <Button variant="ghost" size="sm" onClick={onClose} className="gap-1 -ml-2"><ChevronLeft className="w-4 h-4" /> Vsi recepti</Button>

      <div className="bg-card rounded-lg p-3 space-y-2">
        <Field label="Ime"><BlurInput value={recipe.name} onSave={v => v && set({ name: v })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Kategorija"><BlurInput value={recipe.category} onSave={v => set({ category: v })} /></Field>
          <Field label="Oznaka (ID)"><BlurInput value={recipe.code ?? ''} onSave={v => set({ code: v || null })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Recept naredi (količina)">
            <BlurInput value={fmtQty(recipe.yieldQuantity)} inputMode="decimal"
              onSave={v => { const n = toNumber(v); if (n && n > 0) set({ yieldQuantity: n }); }} />
          </Field>
          <Field label="Enota"><BlurInput value={recipe.yieldUnit} list="recipe-units" onSave={v => v && set({ yieldUnit: v })} /></Field>
        </div>
        <Field label="Opomba">
          <Textarea key={recipe.note} defaultValue={recipe.note} rows={Math.max(2, recipe.note.split('\n').length)}
            className="text-sm bg-background" onBlur={e => { if (e.target.value !== recipe.note) set({ note: e.target.value }); }} />
        </Field>
        {usedIn.length > 0 && <p className="text-xs text-muted-foreground">Polizdelek v: {usedIn.map(r => r.name).join(', ')}</p>}
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-1">Sestavine za {fmtQty(recipe.yieldQuantity)} {recipe.yieldUnit}</h3>
        <p className="text-xs text-muted-foreground mb-2">Za polizdelek vpiši ime drugega recepta; količina je v njegovi enoti.</p>
        <div className="space-y-2">
          {lines.map(l => (
            <div key={l.id} className="bg-card rounded-lg p-2 space-y-1">
              <div className="flex gap-1 items-center">
                <BlurInput value={l.name} list="recipe-names" placeholder="Sestavina" aria-label="Sestavina" onSave={v => setLine(l, { name: v })} />
                <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-destructive" aria-label="Odstrani sestavino"
                  onClick={() => deleteIngredient({ id: l.id })}><X className="w-4 h-4" /></Button>
              </div>
              <div className="flex gap-1 items-center">
                <BlurInput value={l.quantity ? fmtQty(l.quantity) : ''} inputMode="decimal" placeholder="Količina" aria-label="Količina" className="w-24"
                  onSave={v => { const n = toNumber(v); if (n !== null && n >= 0) setLine(l, { quantity: n }); }} />
                <BlurInput value={l.unit} list="recipe-units" placeholder="Enota" aria-label="Enota" className="w-24" onSave={v => setLine(l, { unit: v })} />
                <BlurInput value={l.component} placeholder="Komponenta" aria-label="Komponenta" onSave={v => setLine(l, { component: v })} />
                {l.subRecipeId && <Badge variant="secondary" className="text-[10px] shrink-0">polizdelek</Badge>}
              </div>
            </div>
          ))}
        </div>
        <Button variant="outline" size="sm" className="mt-2 gap-1" onClick={addLine}><Plus className="w-4 h-4" /> Sestavina</Button>
      </div>

      <Button variant="ghost" size="sm" className="text-destructive gap-1" onClick={() => setConfirmDelete(true)}><Trash2 className="w-4 h-4" /> Izbriši recept</Button>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Izbriši recept "{recipe.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              {usedIn.length > 0 ? `Je polizdelek v: ${usedIn.map(r => r.name).join(', ')}; tam se odstrani. ` : ''}Tega ni mogoče razveljaviti.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={() => { deleteRecipe({ id: recipe.id }); onClose(); }}>Izbriši</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-0.5"><span className="text-[11px] text-muted-foreground">{label}</span>{children}</label>;
}

/** Saves when the field is left (or Enter), so typing never fights with saving. */
function BlurInput({ value, onSave, className = '', ...props }: Omit<React.ComponentProps<typeof Input>, 'value' | 'onBlur'> & {
  value: string; onSave: (v: string) => void;
}) {
  return (
    <Input key={value} defaultValue={value} className={`h-8 text-sm bg-background ${className}`} {...props}
      onBlur={e => { const v = e.target.value.trim(); if (v !== value) onSave(v); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

function ImportDialog({ open, onClose, department, known }: { open: boolean; onClose: () => void; department: Department; known: Recipe[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<RecipeImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setResult(null); onClose(); };

  const read = async (file: File) => {
    try {
      const { default: readExcelFile } = await import('read-excel-file/browser');
      setResult(parseRecipeWorkbook(await readExcelFile(file)));
    } catch {
      setResult({ recipes: [], problems: ['Datoteke ni bilo mogoče prebrati. Iz Google Sheets jo prenesi kot Microsoft Excel (.xlsx).'] });
    }
  };
  const save = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const n = await importRecipes(department.organizationId, department.id, result.recipes);
      toast({ title: `Uvoženih receptov: ${n}` });
      close();
    } catch (e) {
      toast({ title: 'Uvoz ni uspel', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  const updated = result?.recipes.filter(r => known.some(k => k.code === r.code)).length ?? 0;

  return (
    <AlertDialog open={open} onOpenChange={o => { if (!o) close(); }}>
      <AlertDialogContent className="max-h-[85dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Uvoz receptov iz tabele</AlertDialogTitle>
          <AlertDialogDescription>
            V Google Sheets odpri tabelo MERITVE PRIPRAVLJALNICE, izberi Datoteka → Prenesi → Microsoft Excel (.xlsx) in jo izberi tukaj.
            Uvozita se zavihka Izdelki in Sestavine. Recept z isto oznako (Izdelek ID) se posodobi, njegove sestavine zamenjajo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
        <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2"><FileUp className="w-4 h-4" /> Izberi datoteko</Button>
        {result && (
          <div className="text-sm space-y-2">
            {result.recipes.length > 0 && (
              <p>Najdenih receptov: <b>{result.recipes.length}</b>{updated ? ` (od tega ${updated} že obstaja in se posodobi)` : ''}.</p>
            )}
            {result.problems.length > 0 && (
              <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">{result.problems.map(p => <li key={p}>{p}</li>)}</ul>
            )}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Prekliči</AlertDialogCancel>
          <Button onClick={save} disabled={!result?.recipes.length || busy}>{busy ? 'Uvažam…' : 'Uvozi'}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
