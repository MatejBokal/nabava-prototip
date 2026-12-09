import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { queryClient, withPending } from '@/data/sync';
import { keys, fetchStorageTypes } from '@/data/tables';
import { organizationKey, fetchOrganization, type Member, type OrganizationData } from '@/data/departments';
import {
  ACTIONS, ACTION_LABELS, addMemberByEmail, directoryKey, fetchDirectory, removeMember, setMemberArea, updateMember,
} from '@/data/members';
import { useCategories } from '@/hooks/useCategories';
import { useOrganization } from '@/hooks/useDepartments';
import { currentUserId } from '@/lib/currentUser';

const chip = (on: boolean) =>
  `px-2 py-0.5 rounded-full text-xs border ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border'}`;

/** Admins add members and set what each one sees (areas, storages, department) and may do. */
export function MemberSettings() {
  const { organizationId, departments } = useOrganization();
  const { data: org } = useQuery({ queryKey: organizationKey, queryFn: withPending(organizationKey, fetchOrganization) });
  const { data: directory = [], isError } = useQuery({
    queryKey: directoryKey(organizationId ?? ''), queryFn: () => fetchDirectory(organizationId!), enabled: !!organizationId,
  });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  if (!organizationId || !org) return null;

  const members = org.members.filter(m => m.organizationId === organizationId);
  const emailOf = (id: string) => directory.find(d => d.userId === id)?.email;
  const sorted = [...members].sort((a, b) =>
    (a.role === b.role ? 0 : a.role === 'admin' ? -1 : 1) || (emailOf(a.userId) ?? '').localeCompare(emailOf(b.userId) ?? ''));

  const add = async () => {
    setBusy(true);
    try {
      await addMemberByEmail(organizationId, email);
      toast({ title: 'Član dodan', description: 'Zaenkrat ne vidi ničesar: spodaj mu nastavi, kaj vidi in sme.' });
      setEmail('');
    } catch (e) {
      toast({ title: 'Člana ni bilo mogoče dodati', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Admin vidi in sme vse. Član vidi nabavni list samo, če mu ga vklopiš, in v njem samo izbrana področja (v njih izbrana
        skladišča; brez izbire vsa) in sme samo označena dejanja. Član z oddelkom ima list in plan svojega oddelka.
      </p>
      <div className="bg-card rounded-lg p-3 space-y-2">
        <div className="text-sm font-medium">Dodaj člana</div>
        <p className="text-xs text-muted-foreground">
          Račun mora že obstajati (Supabase → Authentication → Users → Add user). Vabila po e-pošti pridejo v naslednjem koraku.
        </p>
        <div className="flex gap-2">
          <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="e-naslov" className="h-8 text-sm"
            onKeyDown={e => { if (e.key === 'Enter' && email.trim()) add(); }} />
          <Button size="sm" className="h-8 gap-1" disabled={!email.trim() || busy} onClick={add}><UserPlus className="w-4 h-4" /> Dodaj</Button>
        </div>
      </div>
      {isError && <p className="text-xs text-destructive">E-naslovov ni bilo mogoče naložiti (ni povezave?).</p>}
      {sorted.map(m => (
        <MemberCard key={m.userId} member={m} org={org} email={emailOf(m.userId)} departments={departments} />
      ))}
    </div>
  );
}

function MemberCard({ member, org, email, departments }: {
  member: Member; org: OrganizationData; email: string | undefined; departments: { id: string; name: string }[];
}) {
  const { rows: categories } = useCategories();
  const { data: storages = [] } = useQuery({ queryKey: keys.storageTypes, queryFn: withPending(keys.storageTypes, fetchStorageTypes) });
  const [confirm, setConfirm] = useState(false);
  const [listOn, setListOn] = useState<boolean | null>(null);
  const isMe = member.userId === currentUserId();
  const isAdmin = member.role === 'admin';
  const base = { organizationId: member.organizationId, userId: member.userId };
  const myCats = new Set((org.memberCategories ?? []).filter(c => c.userId === member.userId).map(c => c.id));
  const myStorages = new Set((org.memberStorages ?? []).filter(s => s.userId === member.userId).map(s => s.id));
  const shownCats = categories.filter(c => !c.archived);
  const pickedValues = new Set(shownCats.filter(c => myCats.has(c.id)).map(c => c.value));
  const storagesInAreas = storages.filter(s => pickedValues.has(s.category));
  const set = (updates: Partial<Pick<Member, 'role' | 'departmentId' | 'actions'>>) => updateMember({ ...base, updates });
  // Seeing the purchase list means having at least one area; "ne vidi" takes all of them away.
  const seesList = listOn ?? myCats.size > 0;
  const setSeesList = (on: boolean) => {
    setListOn(on);
    if (on) return;
    myCats.forEach(id => setMemberArea({ ...base, id, kind: 'category', on: false }));
    myStorages.forEach(id => setMemberArea({ ...base, id, kind: 'storage', on: false }));
  };

  return (
    <div className="bg-card rounded-lg p-3 space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium break-all">{email ?? '…'}</div>
          {isMe && <div className="text-[11px] text-muted-foreground">to si ti</div>}
        </div>
        <div className="flex gap-1">
          {(['admin', 'member'] as const).map(r => (
            <button key={r} type="button" className={chip(member.role === r)} aria-pressed={member.role === r}
              onClick={() => member.role !== r && set({ role: r })}>{r === 'admin' ? 'Admin' : 'Član'}</button>
          ))}
        </div>
        {!isMe && (
          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Odstrani člana" onClick={() => setConfirm(true)}>
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>

      <div>
        <div className="text-[11px] text-muted-foreground mb-1">Oddelek</div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={chip(!member.departmentId)} onClick={() => member.departmentId && set({ departmentId: null })}>brez</button>
          {departments.map(d => (
            <button key={d.id} type="button" className={chip(member.departmentId === d.id)} aria-pressed={member.departmentId === d.id}
              onClick={() => member.departmentId !== d.id && set({ departmentId: d.id })}>{d.name}</button>
          ))}
        </div>
      </div>

      {isAdmin ? (
        <p className="text-xs text-muted-foreground">
          Admin vidi celoten nabavni list in sme vse. Če naj ta račun vidi samo svoj oddelek, ga nastavi kot Član.
        </p>
      ) : (
        <>
          <div>
            <div className="text-[11px] text-muted-foreground mb-1">Nabavni list</div>
            <div className="flex flex-wrap gap-1">
              <button type="button" className={chip(seesList)} aria-pressed={seesList} onClick={() => !seesList && setSeesList(true)}>vidi</button>
              <button type="button" className={chip(!seesList)} aria-pressed={!seesList} onClick={() => seesList && setSeesList(false)}>ne vidi</button>
            </div>
            {!seesList && (
              <p className="text-xs text-muted-foreground mt-1">
                {member.departmentId ? 'Vidi samo potrebe svojega oddelka.' : 'Brez oddelka ne vidi ničesar. Izberi oddelek zgoraj.'}
              </p>
            )}
          </div>
          {seesList && (<>
          <div>
            <div className="text-[11px] text-muted-foreground mb-1">Področja na nabavnem listu</div>
            <div className="flex flex-wrap gap-1">
              {shownCats.map(c => (
                <button key={c.id} type="button" className={chip(myCats.has(c.id))} aria-pressed={myCats.has(c.id)}
                  onClick={() => setMemberArea({ ...base, id: c.id, kind: 'category', on: !myCats.has(c.id) })}>{c.label}</button>
              ))}
            </div>
          </div>
          {storagesInAreas.length > 0 && (
            <div>
              <div className="text-[11px] text-muted-foreground mb-1">Skladišča (nič izbranega = vsa v teh področjih)</div>
              <div className="flex flex-wrap gap-1">
                {storagesInAreas.map(s => (
                  <button key={s.id} type="button" className={chip(myStorages.has(s.id))} aria-pressed={myStorages.has(s.id)}
                    onClick={() => setMemberArea({ ...base, id: s.id, kind: 'storage', on: !myStorages.has(s.id) })}>
                    {s.name}{pickedValues.size > 1 ? ` · ${shownCats.find(c => c.value === s.category)?.label ?? ''}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">Sme</div>
            {ACTIONS.map(a => (
              <label key={a} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={member.actions.includes(a)}
                  onChange={e => {
                    // From the newest list, so boxes ticked quickly one after another all stick.
                    const now = queryClient.getQueryData<OrganizationData>(organizationKey)?.members.find(x => x.userId === member.userId)?.actions ?? member.actions;
                    set({ actions: e.target.checked ? [...new Set([...now, a])] : now.filter(x => x !== a) });
                  }} />
                {ACTION_LABELS[a]}
              </label>
            ))}
          </div>
          {myCats.size === 0 && <Badge variant="outline" className="text-[10px]">izberi vsaj eno področje, sicer nabavnega lista ne vidi</Badge>}
          </>)}
        </>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Odstrani člana {email ?? ''}?</AlertDialogTitle>
            <AlertDialogDescription>Račun ostane, a ne bo več videl podatkov podjetja v aplikaciji. Kar je vnesel, ostane.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={() => removeMember(base)}>Odstrani</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
