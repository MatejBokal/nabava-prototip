import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MailApp, MailMessage, mailLink } from '@/lib/mailLinks';
import { Copy, Mail } from 'lucide-react';
import { toast } from 'sonner';

const LAST_APP_KEY = 'nabava:lastMailApp';

const APPS: { app: MailApp; label: string }[] = [
  { app: 'default', label: 'Privzeta pošta (Mail)' },
  { app: 'gmail', label: 'Gmail' },
  { app: 'outlook', label: 'Outlook' },
];

function readLastApp(): MailApp | null {
  try { return localStorage.getItem(LAST_APP_KEY) as MailApp | null; } catch { return null; }
}

/**
 * iPhone often fails on a plain mailto link (it insists on Apple Mail, or the
 * link is opened too long after the tap). Here the user taps a real link to the
 * app they actually use, and can always fall back to copying the text.
 */
export function MailAppSheet({ message, onClose }: { message: MailMessage | null; onClose: () => void }) {
  const last = readLastApp();
  const apps = last ? [...APPS].sort((a, b) => (a.app === last ? -1 : b.app === last ? 1 : 0)) : APPS;

  const remember = (app: MailApp) => {
    try { localStorage.setItem(LAST_APP_KEY, app); } catch { /* ignore */ }
    // Close after the browser has started following the link
    setTimeout(onClose, 300);
  };

  const copy = async () => {
    if (!message) return;
    const text = `Za: ${message.to}\nZadeva: ${message.subject}\n\n${message.body}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Besedilo naročila je kopirano');
      onClose();
    } catch {
      toast.error('Kopiranje ni uspelo');
    }
  };

  return (
    <Dialog open={!!message} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pošlji naročilo</DialogTitle>
          <DialogDescription>Izberi aplikacijo za pošto.</DialogDescription>
        </DialogHeader>
        {message && (
          <div className="flex flex-col gap-2">
            {apps.map(({ app, label }) => (
              <a
                key={app}
                href={mailLink(app, message)}
                onClick={() => remember(app)}
                className={`flex items-center gap-2 rounded-md border px-4 py-3 text-sm font-medium ${app === last ? 'border-primary bg-primary/5' : 'border-border'}`}
              >
                <Mail className="w-4 h-4" /> {label}
              </a>
            ))}
            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-2 rounded-md border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"
            >
              <Copy className="w-4 h-4" /> Kopiraj besedilo
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
