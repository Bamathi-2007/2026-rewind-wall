import { createContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { VerifiedProfile } from '../services/authValidation';

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  accessToken: string | null;
  profile: VerifiedProfile | null;
  loading: boolean;
  error: string;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
