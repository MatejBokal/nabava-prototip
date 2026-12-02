import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { deleteDepartment, saveDepartment, type Department } from '@/data/departments';
import { useOrganization } from '@/hooks/useDepartments';

/** Admins add, rename and delete departments. Nothing is shown to anyone else. */
export function DepartmentSettings() {
  const { organizationId, isAdmin, departments } = useOrganization();
  const [name, setName] = useState('');
  const [toDelete, setToDelete] = useState<Department | null>(null);
  if (!isAdmin || !organizationId) return null;

  const add = () => {
    const clean = name.trim();
    if (!clean) return;
    const sortOrder = departments.reduce((max, d) => Math.max(max, d.sortOrder), -1) + 1;
    saveDepartment({ id: crypto.randomUUID(), organizationId, name: clean, sortOrder });
    setName('');
  };
  const rename = (d: Department, input: HTMLInputElement) => {
    const clean = input.value.trim();
    if (!clean) input.value = d.name;
    else if (clean !== d.name) saveDepartment({ ...d, name: clean });
  };

  return (
    <>
      <div>
        <h3 className="text-sm font-semibold mb-1">Oddelki</h3>
        <p className="text-xs text-muted-foreground mb-3">Oddelek vnese, kaj rabi, in pritisne Oddaj. Potrebne surovine se nato pokažejo pri nabavi.</p>
        <div className="bg-card rounded-lg p-3 space-y-2">
          {departments.map(d => (
            <div key={d.id} className="flex items-center gap-2">
              <Input key={d.name} defaultValue={d.name} aria-label="Ime oddelka" className="h-8 text-sm"
                onBlur={e => rename(d, e.currentTarget)}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-destructive" title="Izbriši oddelek" onClick={() => setToDelete(d)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Nov oddelek" className="h-8 text-sm"
              onKeyDown={e => { if (e.key === 'Enter') add(); }} />
            <Button size="sm" className="h-8" onClick={add} disabled={!name.trim()} aria-label="Dodaj oddelek"><Plus className="w-4 h-4" /></Button>
          </div>
        </div>
        <AlertDialog open={!!toDelete} onOpenChange={o => { if (!o) setToDelete(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Izbriši oddelek "{toDelete?.name}"?</AlertDialogTitle>
              <AlertDialogDescription>Izbrišejo se tudi vse njegove potrebe, tudi že oddane. Artikli ostanejo.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Prekliči</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (toDelete) deleteDepartment({ id: toDelete.id }); setToDelete(null); }}>Izbriši</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <Separator />
    </>
  );
}
