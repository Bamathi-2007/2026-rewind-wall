import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';
import { validateInstitutionalUser, type VerifiedProfile } from '../services/authValidation';
import { AuthContext } from './authContextStore';

function readOAuthCallbackError(): string {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const rawDesc = search.get('error_description') || hash.get('error_description');
  const rawErr = search.get('error') || hash.get('error');
  if (!rawDesc && !rawErr) return '';
  return rawDesc ? decodeURIComponent(rawDesc.replace(/\+/g, ' ')) : 'Google sign-in could not be completed.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<VerifiedProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(() => (typeof window === 'undefined' ? '' : readOAuthCallbackError()));

  const applySession = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.user) {
      setSession(null);
      setProfile(null);
      return;
    }

    const check = validateInstitutionalUser(nextSession.user);
    if (!check.valid) {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setError(check.reason);
      return;
    }

    setSession(nextSession);
    setProfile(check.profile);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;

    async function initAuth() {
      try {
        const { data, error: sessionErr } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionErr) {
          setError(sessionErr.message || 'Could not restore sign-in session.');
          setSession(null);
          setProfile(null);
        } else {
          await applySession(data.session);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Authentication initialization failed.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void initAuth();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      void applySession(nextSession).finally(() => {
        if (active) setLoading(false);
      });
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [applySession]);

  const signInWithGoogle = useCallback(async () => {
    setError('');
    setLoading(true);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: {
          hd: 'kpriet.ac.in',
          prompt: 'select_account',
        },
      },
    });
    if (oauthErr) {
      setError(oauthErr.message || 'Could not start Google sign-in.');
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setError('');
    const { error: signOutErr } = await supabase.auth.signOut();
    if (signOutErr) {
      setError(signOutErr.message || 'Could not sign out.');
      return;
    }
    setSession(null);
    setProfile(null);
  }, []);

  const clearError = useCallback(() => setError(''), []);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        accessToken: session?.access_token ?? null,
        profile,
        loading,
        error,
        signInWithGoogle,
        signOut,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
