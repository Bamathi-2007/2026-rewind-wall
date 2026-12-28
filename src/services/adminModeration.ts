import type { PosterTheme } from '../models/Poster.ts';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type EmailNotificationStatus = 'pending' | 'sent' | 'failed';

export interface AdminSubmission {
  id: string;
  theme: PosterTheme;
  posterName: string | null;
  designerName: string | null;
  approvalStatus: ApprovalStatus;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByEmail: string | null;
  adminEmailStatus: EmailNotificationStatus;
  adminEmailError: string | null;
  previewUrl: string;
}

export function formatIstTimestamp(iso: string | null): string {
  if (!iso) return '—';
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso))} IST`;
}

export function filterSubmissions(
  submissions: AdminSubmission[],
  filter: ApprovalStatus | 'all',
): AdminSubmission[] {
  if (filter === 'all') return submissions;
  return submissions.filter((item) => item.approvalStatus === filter);
}

async function callAdminPosters<T>(accessToken: string, payload: Record<string, unknown>): Promise<T> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error('Supabase configuration is missing.');
  }

  const response = await fetch(`${supabaseUrl}/functions/v1/admin-posters`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) {
    throw new Error(data.message || `Admin request failed (${response.status}).`);
  }
  return data;
}

export async function fetchAdminSubmissions(accessToken: string): Promise<AdminSubmission[]> {
  const data = await callAdminPosters<{ submissions: AdminSubmission[] }>(accessToken, {
    action: 'list',
  });
  return data.submissions ?? [];
}

export async function moderateSubmission(
  accessToken: string,
  posterId: string,
  action: 'approve' | 'reject',
): Promise<void> {
  await callAdminPosters(accessToken, { action, posterId });
}

export async function retryAdminEmail(accessToken: string, posterId: string): Promise<void> {
  await callAdminPosters(accessToken, { action: 'retry-email', posterId });
}
