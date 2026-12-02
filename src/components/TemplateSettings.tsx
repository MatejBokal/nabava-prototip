import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useCategories } from '@/hooks/useCategories';
import type { EmailTemplate, Supplier } from '@/types/nabavni';

interface Props {
  suppliers: Supplier[];
  getTemplate: (supplierId: string | null) => EmailTemplate;
  upsertTemplate: (supplierId: string | null, subject: string, body: string) => void;
  deleteTemplate: (supplierId: string) => void;
}

/** The main message template, and per-supplier ones for every supplier, grouped by area. */
export function TemplateSettings({ suppliers, getTemplate, upsertTemplate, deleteTemplate }: Props) {
  const { categories } = useCategories();
  const [open, setOpen] = useState<string | null>(null);
  const main = getTemplate(null);
  const known = new Set(categories.map(c => c.value));
  const groups = [
    ...categories.map(c => ({ label: c.label, list: suppliers.filter(s => s.category === c.value) })),
    { label: 'Drugo', list: suppliers.filter(s => !known.has(s.category)) },
  ].filter(g => g.list.length > 0);

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-semibold mb-1">Glavna predloga</h2>
        <p className="text-xs text-muted-foreground mb-3">
          Uporabi <code className="bg-muted px-1 rounded">{'{datum}'}</code> za datum in <code className="bg-muted px-1 rounded">{'{artikli}'}</code> za seznam artiklov.
          Velja za vse dobavitelje brez lastne predloge.
        </p>
        <TemplateEditor subjectTemplate={main.subjectTemplate} bodyTemplate={main.bodyTemplate}
          onSave={(subject, body) => upsertTemplate(null, subject, body)} />
      </section>

      {groups.map(g => (
        <section key={g.label}>
          <h2 className="text-sm font-semibold mb-2">Dobavitelji: {g.label}</h2>
          <div className="space-y-2">
            {g.list.map(s => {
              const template = getTemplate(s.id);
              const own = template.supplierId === s.id;
              const isOpen = open === s.id;
              return (
                <div key={s.id} className="bg-card rounded-lg">
                  <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left">
                    {isOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                    <span className="flex-1 min-w-0 truncate text-sm font-medium">{s.name}</span>
                    <Badge variant={own ? 'default' : 'secondary'} className="text-[10px]">{own ? 'lastna' : 'glavna'}</Badge>
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 space-y-2">
                      <TemplateEditor subjectTemplate={template.subjectTemplate} bodyTemplate={template.bodyTemplate}
                        onSave={(subject, body) => upsertTemplate(s.id, subject, body)} compact />
                      {own && (
                        <Button variant="ghost" size="sm" className="text-xs text-destructive h-7" onClick={() => deleteTemplate(s.id)}>
                          Izbriši lastno predlogo (uporabi glavno)
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function TemplateEditor({
  subjectTemplate, bodyTemplate, onSave, compact = false,
}: {
  subjectTemplate: string;
  bodyTemplate: string;
  onSave: (subject: string, body: string) => void;
  compact?: boolean;
}) {
  const [subject, setSubject] = useState(subjectTemplate);
  const [body, setBody] = useState(bodyTemplate);
  const changed = subject !== subjectTemplate || body !== bodyTemplate;

  return (
    <div className="space-y-2">
      <Input value={subject} onChange={e => setSubject(e.target.value)} aria-label="Zadeva"
        className={`text-sm bg-background ${compact ? 'h-8' : 'h-9'}`} placeholder="Zadeva" />
      {/* Grows with the text so the whole message is visible on a phone without scrolling inside the box */}
      <Textarea value={body} onChange={e => setBody(e.target.value)} aria-label="Besedilo sporočila"
        rows={Math.max(compact ? 4 : 6, body.split('\n').length + 1)}
        className="text-sm bg-background resize-none" placeholder="Telo sporočila..." />
      {changed && (
        <Button size="sm" onClick={() => onSave(subject, body)} className="w-full text-xs">Shrani predlogo</Button>
      )}
    </div>
  );
}
