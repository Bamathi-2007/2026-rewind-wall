-- Safe additive migration for Google OAuth poster attribution and RLS hardening.
-- Preserves all existing poster records, columns, constraints, and indexes.
-- Existing legacy rows keep NULL for uploaded_by, designer_name, and poster_name.
-- All new uploads through upload-poster populate all three fields from verified auth.

ALTER TABLE public.posters
  ADD COLUMN IF NOT EXISTS uploaded_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS designer_name TEXT,
  ADD COLUMN IF NOT EXISTS poster_name TEXT;

CREATE INDEX IF NOT EXISTS posters_uploaded_by_idx
  ON public.posters (uploaded_by);

-- Ensure Row Level Security is enabled on tables so clients cannot bypass Edge Functions.
ALTER TABLE public.posters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_config ENABLE ROW LEVEL SECURITY;

-- Revoke direct write privileges from browser roles; Edge Functions use service_role.
REVOKE INSERT, UPDATE, DELETE ON public.posters FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.event_config FROM anon, authenticated;
