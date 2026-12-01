import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { startRealtime } from "@/data/realtime";

/**
 * True when this device still holds a login. After a while offline the login's access token
 * has expired and cannot be refreshed without signal, so Supabase reports "no session" even
 * though the user never logged out. The app then keeps working from the device cache and the
 * login is refreshed as soon as there is signal again.
 */
function hasStoredLogin(): boolean {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    return !!key && !!localStorage.getItem(key);
  } catch {
    return false;
  }
}

type State = "loading" | "in" | "out";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  // With a login stored on the device, open the app at once: without signal, Supabase keeps
  // retrying an expired login for ~30 s before answering. A login that turns out to be really
  // invalid still sends the user to the login page once Supabase answers.
  const [state, setState] = useState<State>(() => (hasStoredLogin() ? "in" : "loading"));

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") setState("out");
      else if (s) setState("in");
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) return setState("in");
      const offline = !navigator.onLine || (error && isAuthRetryableFetchError(error));
      setState(offline && hasStoredLogin() ? "in" : "out");
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (state === "in") startRealtime();
  }, [state]);

  if (state === "loading") {
    return <div className="min-h-dvh flex items-center justify-center text-muted-foreground">Nalaganje...</div>;
  }
  if (state === "out") return <Navigate to="/auth" replace />;
  return <>{children}</>;
}
