import { useState } from 'react';
import { toast } from 'sonner';
import { useSuppliers, useArticles, useOrders, useEmailTemplates, useStorageTypes } from '@/hooks/useNabavni';
import { flushAllPending } from '@/hooks/useDebouncedUpdate';
import { useMemo } from 'react';
import { useRecipes, RecipeDemandContext } from '@/hooks/useRecipes';
import { isIOS, smsHref } from '@/lib/device';
import { computeRecipeDemand, finalOrderQty, fmtQty } from '@/lib/recipes';
import { addRequestDemand, linesForSend, newOrderRound, reviewItems, unlinkedNeeds } from '@/lib/departmentRequests';
import { IngredientLinks } from '@/components/IngredientLinks';
import { DepartmentReviews } from '@/components/DepartmentReviews';
import { markOrdered, startNewRound } from '@/data/departments';
import { useDepartmentRequests, useIngredientLinks, useOrganization } from '@/hooks/useDepartments';
import { DepartmentView } from '@/components/DepartmentView';
import { InventoryView } from '@/components/InventoryView';

import { useCategories } from '@/hooks/useCategories';
import { usePermissions } from '@/hooks/usePermissions';
import { OrderList } from '@/components/OrderList';
import { MailAppSheet } from '@/components/MailAppSheet';
import { MailMessage, mailLink } from '@/lib/mailLinks';
import { SettingsView } from '@/components/SettingsView';
import { SyncStatus } from '@/components/SyncStatus';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ClipboardList, Settings, ShoppingCart, Plus, X, Check, Warehouse } from 'lucide-react';
import { Category } from '@/types/nabavni';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

function CategoryOrderList({ category }: { category: Category }) {
  const perms = usePermissions();
  const { suppliers, loaded: suppliersLoaded, addSupplier, updateSupplier, deleteSupplier, reorderSuppliers } = useSuppliers(category);
  const { articles: areaArticles, loaded: articlesLoaded, addArticle, updateArticle, deleteArticle, reorderArticles, reorderArticlesByStorage } = useArticles(category);
  const { storageTypes: areaStorages, addStorageType, deleteStorageType, reorderStorageTypes } = useStorageTypes(category);
  // Members limited to some storages see only those; admins and unlimited members see all.
  const articles = useMemo(() => areaArticles.filter(a => perms.seesStorage(a.storageId)), [areaArticles, perms]);
  const storageTypes = useMemo(() => areaStorages.filter(t => perms.seesStorage(t.id)), [areaStorages, perms]);
  const { orders, getOrder, hasOrderEntry, getOrderLatest, hasOrderEntryLatest, updateOrder, clearOrders, flushOrderWrites } = useOrders();
  const { getTemplate } = useEmailTemplates();
  const [sentSuppliers, setSentSuppliers] = useState<Set<string>>(new Set());
  const [mailToSend, setMailToSend] = useState<MailMessage | null>(null);
  const { recipes, exclusions, articles: allArticles, toggleExclusion, clearExclusions } = useRecipes();
  const { departments, organizationId, canLink } = useOrganization();
  const { requests, lines: requestLines, needs, reviews } = useDepartmentRequests();
  const links = useIngredientLinks();
  // Department plans reach the buyer as computed raw materials, through the links to articles.
  const needsCtx = useMemo(() => ({ recipes, needs, links }), [recipes, needs, links]);
  const unlinked = useMemo(() => (canLink ? unlinkedNeeds(needsCtx, requests) : []), [canLink, needsCtx, requests]);
  const demand = useMemo(() => {
    const q = new Map(orders.map(o => [o.articleId, o.manualOrderQty ?? 0]));
    const own = computeRecipeDemand(recipes, id => q.get(id) ?? 0, exclusions);
    // Department requests count only as far as the buyer confirmed them (see DepartmentReviews).
    return addRequestDemand(own, needsCtx, requests, requestLines, exclusions, reviews);
  }, [orders, recipes, exclusions, requests, requestLines, needsCtx, reviews]);
  const toReview = useMemo(() => {
    if (!perms.can('send')) return [];
    const here = new Set(articles.map(a => a.id));
    return reviewItems(needsCtx, requests, requestLines, exclusions, reviews).filter(i => here.has(i.articleId));
  }, [perms, articles, needsCtx, requests, requestLines, exclusions, reviews]);
  const ctx = useMemo(() => ({
    demand, exclusions, toggleExclusion,
    articleName: (id: string) => allArticles.find(a => a.id === id)?.name ?? '',
    originName: (id: string | null) => (id ? departments.find(d => d.id === id)?.name ?? 'Oddelek' : 'Pripravljalnica'),
  }), [demand, exclusions, toggleExclusion, allArticles, departments]);

  const handleSend = async (supplierId: string) => {
    const supplier = suppliers.find(s => s.id === supplierId);
    if (!supplier) return;

    // Save anything still being typed, then wait for the database
    flushAllPending();
    await flushOrderWrites();

    const supplierArticles = articles.filter(a => a.supplierId === supplierId);
    const orderLines: string[] = [];

    supplierArticles.forEach(article => {
      const d = demand.get(article.id)?.total ?? 0;
      if (!hasOrderEntryLatest(article.id) && d <= 0) return;
      const order = getOrderLatest(article.id);
      const qty = finalOrderQty(order.manualOrderQty, d, exclusions.has(article.id));

      if (qty > 0) {
        const name = article.supplierArticleName || article.name;
        orderLines.push(`- ${name}: ${fmtQty(qty)} ${article.unit}`);
      }
    });

    if (orderLines.length === 0) return;

    const canSend = supplier.contactMethod === 'sms' ? supplier.phone || supplier.email : supplier.email;
    const covered = linesForSend(needsCtx, requests, requestLines, exclusions, new Set(supplierArticles.map(a => a.id)), reviews);
    if (canSend && covered.length) markOrdered({ lines: covered, at: new Date().toISOString() });

    const template = getTemplate(supplierId);
    const datum = new Date().toLocaleDateString('sl-SI');
    const artikliText = orderLines.join('\n');

    if (supplier.contactMethod === 'sms' && supplier.phone) {
      const body = template.bodyTemplate.replace('{datum}', datum).replace('{artikli}', artikliText);
      // Google Messages on a tablet paired to a phone ignores the link and only shows the conversation list, so copy the text too.
      try {
        await navigator.clipboard.writeText(body);
        toast.success(`Besedilo je kopirano. Če se odpre samo seznam sporočil, odpri pogovor ${supplier.name} (${supplier.phone}) in prilepi.`, { duration: 15000 });
      } catch {
        // no clipboard access: the link still carries the text
      }
      window.location.href = smsHref(supplier.phone, body);
    } else if (supplier.email) {
      const message: MailMessage = {
        to: supplier.email,
        subject: template.subjectTemplate.replace('{datum}', datum),
        body: template.bodyTemplate.replace('{datum}', datum).replace('{artikli}', artikliText),
      };
      // iPhone: let the user tap the mail app they use (see MailAppSheet)
      if (isIOS()) setMailToSend(message);
      else window.location.href = mailLink('default', message);
    }
  };

  /** "Nova nabava": clears the user's own entries in the storages they see (every user has their own list). */
  const handleClearOrders = (articleIds: string[]) => {
    const round = newOrderRound(needsCtx, requests, requestLines, exclusions, reviews);
    if (round.remove.length || round.keep.length) startNewRound(round);
    clearOrders(articleIds);
    clearExclusions(articleIds);
    setSentSuppliers(new Set());
  };

  if (!suppliersLoaded || !articlesLoaded) {
    return <div className="py-24 text-center text-sm text-muted-foreground">Nalaganje…</div>;
  }

  return (
    <RecipeDemandContext.Provider value={ctx}>
    {canLink && organizationId && (
      <IngredientLinks organizationId={organizationId} unlinked={unlinked} links={links} articles={allArticles}
        departmentName={id => departments.find(d => d.id === id)?.name ?? 'Oddelek'} />
    )}
    <DepartmentReviews items={toReview} articleOf={id => allArticles.find(a => a.id === id)}
      departmentName={id => departments.find(d => d.id === id)?.name ?? 'Oddelek'} />
    <OrderList
      articles={articles}
      suppliers={suppliers}
      storageTypes={storageTypes}
      addStorageType={addStorageType}
      deleteStorageType={deleteStorageType}
      reorderStorageTypes={reorderStorageTypes}
      getOrder={getOrder}
      hasOrderEntry={hasOrderEntry}
      updateOrder={updateOrder}
      updateArticle={updateArticle}
      addArticle={(a) => addArticle({ ...a, category })}
      deleteArticle={deleteArticle}
      reorderArticles={reorderArticles}
      reorderArticlesByStorage={reorderArticlesByStorage}
      category={category}
      addSupplier={(s) => addSupplier({ ...s, category })}
      updateSupplier={updateSupplier}
      deleteSupplier={deleteSupplier}
      reorderSuppliers={reorderSuppliers}
      onSendEmail={handleSend}
      onClearOrders={handleClearOrders}
      sentSuppliers={sentSuppliers}
      onMarkSent={(id) => setSentSuppliers(prev => new Set(prev).add(id))}
      permissions={{ edit: perms.can('edit'), send: perms.can('send'), newOrder: perms.can('new_order'), stock: perms.can('stock') }}
    />
    <MailAppSheet message={mailToSend} onClose={() => setMailToSend(null)} />
    </RecipeDemandContext.Provider>
  );
}

const Index = () => {
  // An account that works for a department (e.g. the prep kitchen) starts in that department's
  // list, even if it also has areas of its own; it gets to the purchase list with "Nabavni list".
  const [chosenView, setView] = useState<'order' | 'settings' | 'department' | 'inventory' | null>(null);
  const { myDepartments, ownDepartmentId } = useOrganization();
  const view = chosenView ?? (ownDepartmentId ? 'department' : 'order');
  const perms = usePermissions();
  const { categories: allCategories, addCategory, removeCategory, canEdit: canEditCategories } = useCategories();
  const categories = allCategories.filter(c => perms.seesCategory(c.value));
  const [activeCategory, setActiveCategory] = useState<Category>(categories[0]?.value ?? 'hrana');
  const { getTemplate, upsertTemplate, deleteTemplate } = useEmailTemplates();
  const [editingCategories, setEditingCategories] = useState(false);
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [pendingRemove, setPendingRemove] = useState<Category | null>(null);

  // Ensure active category always valid
  if (!categories.some(c => c.value === activeCategory) && categories.length > 0) {
    setActiveCategory(categories[0].value);
  }

  // Someone without a purchase list of their own works only in their department.
  const departmentOnly = perms.loaded && categories.length === 0;
  if (view === 'department' || (departmentOnly && myDepartments.length > 0 && view !== 'settings')) {
    return <DepartmentView onBack={departmentOnly ? () => setView('settings') : () => setView('order')} backLabel={departmentOnly ? 'Nastavitve' : ownDepartmentId ? 'Nabavni list' : undefined} />;
  }

  if (view === 'inventory' && perms.can('inventory')) {
    return <InventoryView onBack={() => setView('order')} />;
  }

  if (view === 'settings') {
    return (
      <div className="max-w-lg mx-auto min-h-dvh bg-background">
        <div className="sticky top-0 z-30"><SyncStatus /></div>
        <SettingsView
          getTemplate={getTemplate}
          upsertTemplate={upsertTemplate}
          deleteTemplate={deleteTemplate}
          onBack={() => setView('order')}
        />
      </div>
    );
  }

  const handleAddCategory = () => {
    const val = addCategory(newCategoryLabel);
    if (val) {
      setActiveCategory(val);
      setNewCategoryLabel('');
    }
  };

  const pendingRemoveLabel = categories.find(c => c.value === pendingRemove)?.label ?? '';

  if (departmentOnly) {
    return (
      <div className="max-w-lg mx-auto min-h-dvh bg-background px-6 py-16 text-center space-y-4">
        <ShoppingCart className="w-8 h-8 text-primary mx-auto" />
        <p className="text-sm text-muted-foreground">
          {perms.outsider
            ? 'Tvoj račun še ni dodan v podjetje. Prosi admina, da te doda med člane.'
            : 'Admin ti še ni dal dostopa do nobenega področja ali oddelka.'}
        </p>
        <Button variant="outline" size="sm" onClick={() => setView('settings')} className="gap-2"><Settings className="w-4 h-4" /> Nastavitve in odjava</Button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto min-h-dvh bg-background">
      {/* Non-sticky title — scrolls away */}
      <div className="px-4 pt-4 pb-2 flex items-center gap-2">
        <ShoppingCart className="w-5 h-5 text-primary" />
        <h1 className="text-xl font-bold">Nabavni list</h1>
      </div>

      <CategoryOrderList key={activeCategory} category={activeCategory} />

      {/* Floating bottom bar: categories + add/remove + templates icon */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-30 bg-background/95 backdrop-blur-sm border-t border-border pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]">
        <SyncStatus />
        <div className="px-3 py-2 flex items-center gap-2">
          <div className="flex-1 overflow-x-auto">
            <div className="flex gap-1 min-w-max items-center">
              {categories.map(cat => (
                <div key={cat.value} className="relative">
                  <button
                    onClick={() => setActiveCategory(cat.value)}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                      activeCategory === cat.value
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    } ${editingCategories ? 'pr-6' : ''}`}
                  >
                    {cat.label}
                  </button>
                  {editingCategories && categories.length > 1 && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setPendingRemove(cat.value); }}
                      className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full w-4 h-4 flex items-center justify-center hover:scale-110 transition-transform"
                      title="Odstrani področje"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              ))}
              {editingCategories && (
                <div className="flex items-center gap-1 ml-1">
                  <Input
                    autoFocus
                    value={newCategoryLabel}
                    onChange={(e) => setNewCategoryLabel(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddCategory(); }}
                    placeholder="Novo področje"
                    className="h-8 w-32 text-sm"
                  />
                  <Button size="icon" className="h-8 w-8 shrink-0" onClick={handleAddCategory} disabled={!newCategoryLabel.trim()}>
                    <Check className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>
          {canEditCategories && (
          <Button
            variant={editingCategories ? 'default' : 'ghost'}
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => { setEditingCategories(v => !v); setNewCategoryLabel(''); }}
            title={editingCategories ? 'Končaj urejanje' : 'Uredi področja'}
          >
            {editingCategories ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </Button>
          )}
          {perms.can('inventory') && (
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setView('inventory')} title="Inventura">
            <Warehouse className="w-5 h-5" />
          </Button>
          )}
          {myDepartments.length > 0 && (
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setView('department')} title="Potrebe oddelka">
              <ClipboardList className="w-5 h-5" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setView('settings')} title="Nastavitve">
            <Settings className="w-5 h-5" />
          </Button>
        </div>
      </div>

      <AlertDialog open={pendingRemove !== null} onOpenChange={(o) => { if (!o) setPendingRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Odstrani področje "{pendingRemoveLabel}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Področje bo skrito iz seznama. Podatki (dobavitelji in artikli) v bazi ostanejo nedotaknjeni.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingRemove) {
                  removeCategory(pendingRemove);
                  if (activeCategory === pendingRemove) {
                    const next = categories.find(c => c.value !== pendingRemove);
                    if (next) setActiveCategory(next.value);
                  }
                  setPendingRemove(null);
                }
              }}
            >
              Odstrani
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Index;
