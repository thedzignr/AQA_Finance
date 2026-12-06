import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

/** Only these accounts may sign in. The client checks before sign-in and
 *  sign-up. The database enforces the same list when an account is created
 *  (0008) and when sign-in updates last_sign_in_at (0012). */
export const ALLOWED_EMAILS = [
  "aqakhtargroup@gmail.com",
  "aqakhtar96@gmail.com",
] as const;

export function isEmailAllowed(email: string): boolean {
  return ALLOWED_EMAILS.includes(email.trim().toLowerCase() as (typeof ALLOWED_EMAILS)[number]);
}

/** Minimum length for a new password. Sign-in still accepts an existing password. */
export const MIN_PASSWORD_LENGTH = 12;

function passwordMeetsMinimum(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

const DISALLOWED_EMAIL = "This email isn't permitted to sign in to this app.";

interface AuthContextValue {
  /** Whether a Supabase project is configured (URL + anon key present). */
  configured: boolean;
  /** True until the initial session check resolves. */
  loading: boolean;
  session: Session | null;
  userId: string | null;
  email: string | null;
  /** Display name from auth metadata, once the user sets one. */
  fullName: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  /** Create an account (allowlisted email only). */
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let signingOutDisallowed = false;
    const applySession = (next: Session | null) => {
      if (next?.user.email && !isEmailAllowed(next.user.email)) {
        setSession(null);
        if (!signingOutDisallowed) {
          signingOutDisallowed = true;
          void supabase.auth.signOut().finally(() => {
            signingOutDisallowed = false;
          });
        }
        return;
      }
      setSession(next);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      applySession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      applySession(s);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  const signIn = useCallback<AuthContextValue["signIn"]>(
    async (email, password) => {
      const clean = email.trim().toLowerCase();
      if (!isEmailAllowed(clean)) return { error: DISALLOWED_EMAIL };
      if (!supabase) return { error: "Supabase is not configured." };
      const { error } = await supabase.auth.signInWithPassword({
        email: clean,
        password,
      });
      return { error: error?.message ?? null };
    },
    [supabase],
  );

  const signUp = useCallback<AuthContextValue["signUp"]>(
    async (email, password) => {
      const clean = email.trim().toLowerCase();
      if (!isEmailAllowed(clean)) return { error: DISALLOWED_EMAIL };
      if (!passwordMeetsMinimum(password)) {
        return { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` };
      }
      if (!supabase) return { error: "Supabase is not configured." };
      const { error } = await supabase.auth.signUp({ email: clean, password });
      return { error: error?.message ?? null };
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setSession(null);
  }, [supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      loading,
      session,
      userId: session?.user.id ?? null,
      email: session?.user.email ?? null,
      fullName: (session?.user.user_metadata?.full_name as string | undefined) ?? null,
      signIn,
      signUp,
      signOut,
    }),
    [loading, session, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
