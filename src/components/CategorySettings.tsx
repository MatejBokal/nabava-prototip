import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCategories, type CategoryDef } from '@/hooks/useCategories';

/** The areas shown on the bottom bar (Hrana, Pijača ...). Kept on this device for now. */
export function CategorySettings() {
  const { categories, addCategory, removeCategory } = useCategories();
  const [name, setName] = useState('');
  const [toRemove, setToRemove] = useState<CategoryDef | null>(null);
  const add = () => { if (addCategory(name)) setName(''); };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Področja so gumbi na spodnji vrstici nabavnega lista. Zaenkrat veljajo samo na tej napravi.
        Odstranjeno področje se samo skrije; dobavitelji in artikli v njem ostanejo.
      </p>
      <div className="bg-card rounded-lg p-3 space-y-2">
        {categories.map(c => (
          <div key={c.value} className="flex items-center gap-2">
            <span className="flex-1 text-sm">{c.label}</span>
            <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Odstrani področje"
              disabled={categories.length <= 1} onClick={() => setToRemove(c)}>
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="Novo področje" className="h-8 text-sm"
            onKeyDown={e => { if (e.key === 'Enter') add(); }} />
          <Button size="sm" className="h-8" onClick={add} disabled={!name.trim()} aria-label="Dodaj področje"><Plus className="w-4 h-4" /></Button>
        </div>
      </div>
      <AlertDialog open={!!toRemove} onOpenChange={o => { if (!o) setToRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Odstrani področje "{toRemove?.label}"?</AlertDialogTitle>
            <AlertDialogDescription>Področje bo skrito iz seznama. Podatki (dobavitelji in artikli) v bazi ostanejo nedotaknjeni.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Prekliči</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (toRemove) removeCategory(toRemove.value); setToRemove(null); }}>Odstrani</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
