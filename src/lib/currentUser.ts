import { supabase } from '@/integrations/supabase/client';

/**
 * Id of the user whose login is stored on this device. Read directly from the device, because
 * after a long time offline Supabase reports no session although the user never logged out.
 */
export function currentUserId(): string | null {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const raw = key ? localStorage.getItem(key) : null;
    return raw ? (JSON.parse(raw)?.user?.id ?? null) : null;
  } catch {
    return null;
  }
}

/** E-mail of the user whose login is stored on this device. */
export function currentUserEmail(): string | null {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const raw = key ? localStorage.getItem(key) : null;
    return raw ? (JSON.parse(raw)?.user?.email ?? null) : null;
  } catch {
    return null;
  }
}
