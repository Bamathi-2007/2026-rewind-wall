-- Safe additive migration: store WebP thumbnail storage path on posters table.
-- Existing rows keep NULL until backfilled and seamlessly fall back to storage_path.
-- Preserves all existing records, IDs, themes, ownership, approval statuses, and RLS.

ALTER TABLE public.posters
  ADD COLUMN IF NOT EXISTS thumbnail_path TEXT;
