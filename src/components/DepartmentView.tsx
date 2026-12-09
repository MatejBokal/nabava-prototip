import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SyncStatus } from '@/components/SyncStatus';
import { OrderList } from '@/components/OrderList';
import { RecipesPanel } from '@/components/RecipesPanel';
import { PlanPanel } from '@/components/PlanPanel';
import { recipesKey, type Recipe, type RecipesData as DepartmentRecipes } from '@/data/recipes';
import { useDepartmentRecipes } from '@/hooks/useDepartmentRecipes';
import { computePlanNeeds } from '@/lib/planNeeds';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchArticles, fetchStorageTypes, fetchSuppliers } from '@/data/tables';
import { deleteRequest, requestsKey, saveRequest, submitRequests, type RequestsData } from '@/data/departments';
import { useDepartmentRequests, useOrganization } from '@/hooks/useDepartments';
import { flushAllPending } from '@/hooks/useDebouncedUpdate';
import { fmtQty } from '@/lib/recipes';
import { reviewStatus, type DepartmentRequest } from '@/lib/departmentRequests';
import type { OrderEntry } from '@/types/nabavni';

const noop = () => {};
const noopAsync = async () => {};
const latest = () => queryClient.getQueryData<RequestsData>(requestsKey)?.requests ?? [];
const isOpen = (r: DepartmentRequest) => r.status !== 'ordered';
/** Changed since the last "Oddaj" (a draft, or a submitted quantity typed over). */
const isPending = (r: DepartmentRequest) =>
  isOpen(r) && (r.status === 'draft' ? r.quantity > 0 : r.quantity !== r.submittedQuantity);

/**
 * A department's purchase list: the buyer's list, limited to the storages an admin picked for
 * the department. Stock and quantities are filled in as usual; "Oddaj" hands them to the buyer.
 */
export function DepartmentView({ onBack, backLabel = 'Nazaj na nabavo' }: { onBack: () => void; backLabel?: string }) {
  const { myDepartments, isAdmin, storagesOf, ownDepartmentId } = useOrganization();
  const [chosen, setChosen] = useState<string | null>(null);
  const [tab, setTab] = useState<'plan' | 'list' | 'recipes'>('plan');
  const { requests, reviews } = useDepartmentRequests();
  const { data: allArticles = [] } = useQuery({ queryKey: keys.articles, queryFn: withPending(keys.articles, fetchArticles) });
  const { data: allStorages = [] } = useQuery({ queryKey: keys.storageTypes, queryFn: withPending(keys.storageTypes, fetchStorageTypes) });
  const { data: suppliers = [] } = useQuery({ queryKey: keys.suppliers, queryFn: withPending(keys.suppliers, fetchSuppliers) });

  const department = myDepartments.find(d => d.id === (chosen ?? ownDepartmentId)) ?? myDepartments[0];
  const storageIds = department ? storagesOf(department.id) : new Set<string>();
  const storageTypes = allStorages.filter(s => storageIds.has(s.id));
  const articles = allArticles.filter(a => a.storageId && storageIds.has(a.storageId));
  const { recipes } = useDepartmentRecipes(department?.id);
  const mine = requests.filter(r => r.departmentId === department?.id);
  const open = useMemo(() => new Map(mine.filter(r => isOpen(r) && r.articleId).map(r => [r.articleId!, r])), [mine]);
  const openByRecipe = useMemo(() => new Map(mine.filter(r => isOpen(r) && r.recipeId).map(r => [r.recipeId!, r])), [mine]);
  const ordered = mine.filter(r => !isOpen(r));
  const submitted = mine.filter(r => r.status === 'submitted' && (r.submittedQuantity ?? 0) > 0);
  const pending = mine.filter(isPending).length;

  // The list works with order entries; here they are the department's requests.
  const openLatest = (articleId: string) =>
    latest().find(r => r.departmentId === department?.id && r.articleId === articleId && isOpen(r));
  const getOrder = (articleId: string): OrderEntry => {
    const r = open.get(articleId);
    return { articleId, currentStock: r?.currentStock ?? 0, manualOrderQty: r && (r.quantity > 0 || r.currentStock != null) ? r.quantity : null };
  };
  const hasOrderEntry = (articleId: string) => getOrder(articleId).manualOrderQty !== null;
  const updateOrder = (articleId: string, updates: Partial<OrderEntry>) => {
    if (!department) return;
    const r = openLatest(articleId);
    if (updates.manualOrderQty === null) {
      // Emptied: a draft just goes; a submitted one is withdrawn on the next "Oddaj".
      if (r?.status === 'draft') deleteRequest({ id: r.id });
      else if (r) saveRequest({ ...r, quantity: 0, currentStock: null });
      return;
    }
    const quantity = updates.manualOrderQty ?? r?.quantity ?? 0;
    const currentStock = updates.currentStock ?? r?.currentStock ?? null;
    if (r) saveRequest({ ...r, quantity, currentStock });
    else if (quantity > 0 || updates.currentStock !== undefined) {
      saveRequest({
        id: crypto.randomUUID(), organizationId: department.organizationId, departmentId: department.id,
        articleId, quantity, currentStock, submittedQuantity: null, status: 'draft',
      });
    }
  };

  const setPlan = (recipe: Recipe, quantity: number | null) => {
    if (!department) return;
    const r = latest().find(x => x.departmentId === department.id && x.recipeId === recipe.id && isOpen(x));
    if (quantity === null || quantity === 0) {
      if (r?.status === 'draft') deleteRequest({ id: r.id });
      else if (r) saveRequest({ ...r, quantity: 0 });
      return;
    }
    if (r) { if (r.quantity !== quantity) saveRequest({ ...r, quantity }); return; }
    saveRequest({
      id: crypto.randomUUID(), organizationId: department.organizationId, departmentId: department.id,
      articleId: null, recipeId: recipe.id, quantity, submittedQuantity: null, status: 'draft',
    });
  };

  const submit = () => {
    flushAllPending(); // a value still being typed belongs to this submission
    const open = latest().filter(r => r.departmentId === department?.id && isOpen(r));
    const changedArticles = open.filter(r => r.articleId && (r.status === 'draft' || r.quantity !== r.submittedQuantity));
    // Every planned product is sent again with freshly computed raw materials, so changed recipes
    // or semi-product stock are taken into account too.
    const planned = open.filter(r => r.recipeId);
    const book = queryClient.getQueryData<DepartmentRecipes>(recipesKey) ?? { recipes: [], ingredients: [] };
    const needs = computePlanNeeds(book.recipes, book.ingredients,
      planned.filter(r => r.quantity > 0).map(r => ({ requestId: r.id, recipeId: r.recipeId!, quantity: r.quantity })));
    const items = [
      ...changedArticles.map(r => ({ id: r.id, quantity: r.quantity })),
      ...planned.map(r => ({ id: r.id, quantity: r.quantity, needs: needs.get(r.id) ?? [] })),
    ];
    if (items.length) submitRequests({ items, at: new Date().toISOString() });
  };
  const back = () => { flushAllPending(); onBack(); };
  const choose = (id: string) => { flushAllPending(); setChosen(id); };
  const articleOf = (id: string | null) => allArticles.find(a => a.id === id);
  const recipeOf = (id: string | null | undefined) => recipes.find(x => x.id === id);
  const label = (r: DepartmentRequest) => (r.recipeId
    ? `${recipeOf(r.recipeId)?.name ?? 'Izdelek'}: ${fmtQty(r.submittedQuantity ?? r.quantity)} ${recipeOf(r.recipeId)?.yieldUnit ?? ''}`
    : `${articleOf(r.articleId)?.name ?? 'Artikel'}: ${fmtQty(r.submittedQuantity ?? r.quantity)} ${articleOf(r.articleId)?.unit ?? ''}`);

  /** What the buyer decided about a submitted request (see DepartmentReviews). */
  const statusOf = (r: DepartmentRequest) => {
    const st = reviewStatus(r, reviews);
    if (!st) return null;
    if (st.kind === 'pending') return <span className="text-amber-700 dark:text-amber-300">čaka na pregled</span>;
    if (st.kind === 'confirmed') return <span className="text-green-700 dark:text-green-400">potrjeno, pride od dobavitelja</span>;
    if (st.kind === 'in_stock') return <span className="text-sky-700 dark:text-sky-300">zavrnjeno, na zalogi (vzemi iz skladišča)</span>;
    return (
      <span className="text-sky-700 dark:text-sky-300">
        {st.lines.map(l => {
          const a = articleOf(l.articleId);
          const unit = a?.unit ?? '';
          const what = l.approved >= l.need ? 'naročeno'
            : l.approved === 0 ? 'na zalogi'
              : `naročeno ${fmtQty(l.approved)} ${unit}, ${fmtQty(l.need - l.approved)} ${unit} na zalogi`;
          return `${a?.name ?? 'Artikel'}: ${what}`;
        }).join(' · ')}
      </span>
    );
  };

  return (
    <div className="max-w-lg mx-auto min-h-dvh bg-background">
      <div className="px-4 pt-3 pb-2">
        <Button variant="ghost" size="sm" onClick={back} className="gap-1 -ml-2"><ChevronLeft className="w-4 h-4" /> {backLabel}</Button>
        <div className="flex items-center gap-2 mt-1">
          <ClipboardList className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold">{department?.name ?? 'Oddelek'}</h1>
        </div>
        {myDepartments.length > 1 && (
          <div className="flex gap-1 overflow-x-auto mt-2">
            {myDepartments.map(d => (
              <Button key={d.id} size="sm" variant={d.id === department?.id ? 'default' : 'secondary'} onClick={() => choose(d.id)}>{d.name}</Button>
            ))}
          </div>
        )}
        {pending > 0 && <p className="text-xs text-muted-foreground mt-2">{pending} sprememb še ni oddanih. Nabava jih dobi, ko pritisneš Oddaj.</p>}
        {department && (
          <div className="flex gap-1 mt-2">
            {([['plan', 'Plan'], ['list', 'Surovine'], ['recipes', 'Recepti']] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => { flushAllPending(); setTab(id); }}
                className={`flex-1 px-3 py-1 rounded-md text-xs font-medium ${tab === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {department && tab === 'recipes' && <RecipesPanel key={department.id} department={department} />}
      {department && tab === 'plan' && (
        <PlanPanel key={department.id} departmentId={department.id} openByRecipe={openByRecipe} setPlan={setPlan} pending={pending} onSubmit={submit} />
      )}

      {tab !== 'list' ? null : department && storageTypes.length === 0 ? (
        <p className="px-4 py-12 text-sm text-center text-muted-foreground">
          {isAdmin ? 'Temu oddelku izberi skladišča v Nastavitvah, pri Oddelkih.' : 'Admin temu oddelku še ni izbral skladišč.'}
        </p>
      ) : department && (
        <OrderList
          key={department.id}
          category={`oddelek-${department.id}`}
          department={{ pending, onSubmit: submit }}
          articles={articles}
          suppliers={suppliers}
          storageTypes={storageTypes}
          getOrder={getOrder}
          hasOrderEntry={hasOrderEntry}
          updateOrder={updateOrder}
          addStorageType={noopAsync}
          deleteStorageType={noopAsync}
          updateArticle={noop}
          addArticle={noop}
          deleteArticle={noop}
          reorderArticles={noop}
          reorderArticlesByStorage={noop}
          addSupplier={noop}
          updateSupplier={noop}
          deleteSupplier={noop}
          reorderSuppliers={noop}
          onSendEmail={noop}
          onClearOrders={noop}
          sentSuppliers={new Set()}
          onMarkSent={noop}
        />
      )}

      {tab !== 'recipes' && submitted.length > 0 && (
        <section className={`px-3 ${ordered.length ? 'pb-3' : 'pb-[calc(7rem+var(--safe-bottom))]'}`}>
          <h2 className="text-lg font-bold text-primary mb-1">Oddano nabavi</h2>
          <p className="text-xs text-muted-foreground mb-1">Nabava vsak artikel potrdi ali pove, da je na zalogi.</p>
          {submitted.map(r => (
            <div key={r.id} className="text-sm py-1">
              {label(r)}
              <span className="block text-xs">{statusOf(r)}</span>
            </div>
          ))}
        </section>
      )}

      {tab !== 'recipes' && ordered.length > 0 && (
        <section className="px-3 pb-[calc(7rem+var(--safe-bottom))]">
          <h2 className="text-lg font-bold text-primary mb-1">Že v naročilu</h2>
          <p className="text-xs text-muted-foreground mb-1">Tega ni več mogoče spremeniti. Če rabiš še, vnesi novo količino zgoraj.</p>
          {ordered.map(r => (
            <div key={r.id} className="flex items-center gap-2 text-sm py-1">
              <Check className="w-4 h-4 text-primary shrink-0" />
              <span>
                {label(r)}
                {reviews.some(v => v.requestId === r.id) && <span className="block text-xs">{statusOf(r)}</span>}
              </span>
            </div>
          ))}
        </section>
      )}

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-30 pb-[var(--safe-bottom)]">
        <SyncStatus />
      </div>
    </div>
  );
}
