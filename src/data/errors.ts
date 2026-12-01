import { supabase } from '@/integrations/supabase/client';

/**
 * A failed database write. `transient` means "try again later" (no signal, server hiccup,
 * expired login that will refresh once back online); anything else is a real rejection.
 */
export class WriteError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly transient: boolean) {
    super(message);
    this.name = 'WriteError';
  }
}

interface SupabaseResult {
  error: { message: string; code?: string } | null;
  status?: number;
}

const NETWORK_MESSAGE = /fetch|network|load failed|timeout|aborted|offline/i;

export function isTransientStatus(status: number, message = ''): boolean {
  return status === 0 || status === 401 || status === 408 || status === 429 || status >= 500 || NETWORK_MESSAGE.test(message);
}

/** Throws a WriteError when a Supabase call failed. */
export function check(result: SupabaseResult): void {
  if (!result.error) return;
  const status = result.status ?? 0;
  const { message, code = '' } = result.error;
  throw new WriteError(message, status, code, isTransientStatus(status, message));
}

export function isTransient(error: unknown): boolean {
  if (error instanceof WriteError) return error.transient;
  // A thrown fetch error (TypeError: Failed to fetch) or anything unknown: assume the network.
  return !(error instanceof Error) || NETWORK_MESSAGE.test(error.message) || error.name === 'TypeError';
}

/**
 * Writes must go out with the user's login. After a long time offline the login token has
 * expired and is refreshed on the first request; until that works, wait instead of writing
 * as an anonymous user (which the database would reject for good).
 */
export async function ensureSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new WriteError('Prijava še ni osvežena', 0, 'no-session', true);
}
