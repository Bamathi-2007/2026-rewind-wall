export const ALLOWED_EMAIL_DOMAIN = 'kpriet.ac.in';
export const ADMIN_EMAIL = 'designclub@kpriet.ac.in';

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export interface AuthUserLike {
  id?: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface VerifiedProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

export type AuthCheckResult =
  | { valid: true; profile: VerifiedProfile }
  | { valid: false; reason: string };

export function isInstitutionalEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0) return false;
  const domain = trimmed.slice(atIndex + 1);
  return domain === ALLOWED_EMAIL_DOMAIN;
}

export function extractGoogleProfileName(metadata: Record<string, unknown> | null | undefined): string {
  if (!metadata) return '';
  const candidates = [metadata.full_name, metadata.name];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim().slice(0, 120);
    }
  }
  return '';
}

export function extractGoogleAvatarUrl(metadata: Record<string, unknown> | null | undefined): string | null {
  if (!metadata) return null;
  const candidates = [metadata.avatar_url, metadata.picture];
  for (const value of candidates) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) {
      return value.trim();
    }
  }
  return null;
}

export function validateInstitutionalUser(user: AuthUserLike | null | undefined): AuthCheckResult {
  if (!user || !user.id) {
    return { valid: false, reason: 'Please sign in with your @kpriet.ac.in Google account.' };
  }

  const email = typeof user.email === 'string' ? user.email.trim() : '';
  if (!isInstitutionalEmail(email)) {
    return {
      valid: false,
      reason: 'Only @kpriet.ac.in Google accounts are permitted.',
    };
  }

  const isVerified = Boolean(
    user.email_confirmed_at ||
      user.confirmed_at ||
      user.user_metadata?.email_verified === true,
  );

  if (!isVerified) {
    return {
      valid: false,
      reason: 'Your institutional email address must be verified.',
    };
  }

  const fullName = extractGoogleProfileName(user.user_metadata);
  if (!fullName) {
    return {
      valid: false,
      reason: 'Your Google profile must include a full name to upload posters.',
    };
  }

  return {
    valid: true,
    profile: {
      id: user.id,
      email,
      fullName,
      avatarUrl: extractGoogleAvatarUrl(user.user_metadata),
    },
  };
}
