export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

export type MailApp = 'default' | 'gmail' | 'outlook';

/** "a@x.si; b@y.si" or "a@x.si b@y.si" → "a@x.si,b@y.si" (spaces/semicolons break mailto on iPhone). */
export function normalizeRecipients(raw: string): string {
  return raw.split(/[\s,;]+/).filter(Boolean).join(',');
}

export function mailLink(app: MailApp, msg: MailMessage): string {
  const to = normalizeRecipients(msg.to);
  const s = encodeURIComponent(msg.subject);
  const b = encodeURIComponent(msg.body);
  switch (app) {
    case 'gmail':
      return `googlegmail:///co?to=${encodeURIComponent(to)}&subject=${s}&body=${b}`;
    case 'outlook':
      return `ms-outlook://compose?to=${encodeURIComponent(to)}&subject=${s}&body=${b}`;
    default:
      return `mailto:${to}?subject=${s}&body=${b}`;
  }
}
