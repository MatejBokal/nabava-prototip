import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EmailTemplate } from '@/types/nabavni';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Building2, ChevronLeft, ChevronRight, Layers, LogOut, Mail, UserRound, Users, Warehouse,
} from 'lucide-react';
import { StorageSettings } from './StorageSettings';
import { DepartmentSettings } from './DepartmentSettings';
import { CategorySettings } from './CategorySettings';
import { TemplateSettings } from './TemplateSettings';
import { MemberSettings } from './MemberSettings';
import { usePermissions } from '@/hooks/usePermissions';
import { supabase } from '@/integrations/supabase/client';
import { pendingWriteCount, withPending } from '@/data/sync';
import { keys, fetchSuppliers } from '@/data/tables';
import { useOrganization } from '@/hooks/useDepartments';
import { currentUserEmail } from '@/lib/currentUser';

interface SettingsViewProps {
  getTemplate: (supplierId: string | null) => EmailTemplate;
  upsertTemplate: (supplierId: string | null, subject: string, body: string) => void;
  deleteTemplate: (supplierId: string) => void;
  onBack: () => void;
}

type Section = 'account' | 'members' | 'storages' | 'categories' | 'departments' | 'templates';

/** Settings as a menu of sections; each section opens on its own page. */
export function SettingsView({ getTemplate, upsertTemplate, deleteTemplate, onBack }: SettingsViewProps) {
  const [section, setSection] = useState<Section | null>(null);
  const { myDepartments } = useOrganization();
  const perms = usePermissions();
  const isAdmin = perms.isAdmin;
  const { data: suppliers = [] } = useQuery({ queryKey: keys.suppliers, queryFn: withPending(keys.suppliers, fetchSuppliers) });

  const sections: { id: Section; icon: typeof Mail; title: string; text: string; show: boolean }[] = [
    { id: 'account', icon: UserRound, title: 'Moj račun', text: 'Prijava, vloga in odjava', show: true },
    { id: 'members', icon: Users, title: 'Člani in pravice', text: 'Kdo kaj vidi in sme', show: isAdmin },
    { id: 'storages', icon: Warehouse, title: 'Skladišča', text: 'Dodajanje, preimenovanje, vrstni red in skrivanje', show: perms.can('edit') },
    { id: 'categories', icon: Layers, title: 'Področja', text: 'Hrana, Pijača ... na spodnji vrstici', show: isAdmin },
    { id: 'departments', icon: Building2, title: 'Oddelki', text: 'Oddelki in skladišča na njihovem nabavnem listu', show: isAdmin },
    { id: 'templates', icon: Mail, title: 'Sporočila dobaviteljem', text: 'Predloge za e-pošto in SMS', show: perms.can('templates') },
  ];
  const current = sections.find(s => s.id === section && s.show);

  return (
    <div className="pb-[calc(2rem+var(--safe-bottom))]">
      <div className="sticky top-[var(--sticky-top)] z-10 bg-background/95 backdrop-blur-sm px-4 pt-4 pb-3 border-b border-border">
        <Button variant="ghost" size="sm" onClick={current ? () => setSection(null) : onBack} className="gap-1 -ml-2 mb-2">
          <ChevronLeft className="w-4 h-4" /> {current ? 'Nastavitve' : 'Nazaj'}
        </Button>
        <h1 className="text-xl font-bold">{current?.title ?? 'Nastavitve'}</h1>
      </div>

      {!current && (
        <nav className="px-4 mt-4 space-y-2">
          {sections.filter(s => s.show).map(s => (
            <button key={s.id} type="button" onClick={() => setSection(s.id)}
              className="w-full flex items-center gap-3 rounded-lg bg-card px-3 py-3 text-left hover:bg-accent transition-colors">
              <s.icon className="w-5 h-5 text-primary shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{s.title}</span>
                <span className="block text-xs text-muted-foreground">{s.text}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>
          ))}
        </nav>
      )}

      <div className="px-4 mt-4">
        {section === 'account' && <AccountSettings isAdmin={isAdmin} departments={isAdmin ? [] : myDepartments.map(d => d.name)} />}
        {current?.id === 'members' && <MemberSettings />}
        {section === 'storages' && current && <StorageSettings />}
        {section === 'categories' && current && <CategorySettings />}
        {section === 'departments' && isAdmin && <DepartmentSettings />}
        {section === 'templates' && current && (
          <TemplateSettings suppliers={suppliers} getTemplate={getTemplate} upsertTemplate={upsertTemplate} deleteTemplate={deleteTemplate} />
        )}
      </div>
    </div>
  );
}

function AccountSettings({ isAdmin, departments }: { isAdmin: boolean; departments: string[] }) {
  const handleSignOut = () => {
    // Changes still waiting for signal are kept on the device and saved after the next login,
    // but warn, because until then nobody else sees them.
    const waiting = pendingWriteCount();
    if (waiting > 0 && !window.confirm(
      `${waiting} sprememb še ni shranjenih (ni povezave). Ostanejo na tej napravi in se shranijo po naslednji prijavi. Se vseeno odjavim?`,
    )) return;
    supabase.auth.signOut();
  };

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-lg p-3 space-y-2 text-sm">
        <div className="text-xs text-muted-foreground">Prijavljen kot</div>
        <div className="font-medium break-all">{currentUserEmail() ?? '—'}</div>
        <div className="flex flex-wrap gap-1 pt-1">
          <Badge variant={isAdmin ? 'default' : 'secondary'}>{isAdmin ? 'Admin' : 'Član'}</Badge>
          {departments.map(d => <Badge key={d} variant="outline">{d}</Badge>)}
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={handleSignOut} className="gap-2">
        <LogOut className="w-4 h-4" /> Odjava
      </Button>
    </div>
  );
}
