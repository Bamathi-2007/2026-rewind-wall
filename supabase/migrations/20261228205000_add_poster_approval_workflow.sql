-- Safe additive migration for Admin poster approval workflow and email delivery tracking.
-- Existing posters default to 'approved' so already-published wall memories remain visible;
-- new submissions default to 'pending' and must be explicitly approved by Admin.

ALTER TABLE public.posters
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS reviewed_by_email TEXT,
  ADD COLUMN IF NOT EXISTS admin_email_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS admin_email_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_email_error TEXT,
  ADD COLUMN IF NOT EXISTS admin_email_message_id TEXT;

ALTER TABLE public.posters
  ALTER COLUMN approval_status SET DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'posters_approval_status_check'
  ) THEN
    ALTER TABLE public.posters
      ADD CONSTRAINT posters_approval_status_check
      CHECK (approval_status IN ('pending', 'approved', 'rejected'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'posters_admin_email_status_check'
  ) THEN
    ALTER TABLE public.posters
      ADD CONSTRAINT posters_admin_email_status_check
      CHECK (admin_email_status IN ('pending', 'sent', 'failed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS posters_approval_status_submitted_idx
  ON public.posters (approval_status, submitted_at DESC);

ALTER TABLE public.posters ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.posters FROM anon, authenticated;
