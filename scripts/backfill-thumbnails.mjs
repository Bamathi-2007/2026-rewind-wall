/**
 * Safe, idempotent backfill script for generating 336x420 WebP thumbnails
 * for existing posters in the private `rewind-posters` Supabase Storage bucket.
 *
 * Usage (requires explicit approval & server-side env vars; never run in browser):
 *   npm install --no-save sharp
 *   $env:SUPABASE_URL="https://<project-ref>.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"
 *   node scripts/backfill-thumbnails.mjs
 *
 * Preserves all existing poster IDs, originals, themes, ordering, metadata, and approval status.
 */
import { createClient } from '@supabase/supabase-js';

const BUCKET_NAME = 'rewind-posters';
const THUMB_WIDTH = 336;
const THUMB_HEIGHT = 420;
const TARGET_BYTES = 45 * 1024;
const QUALITY_STEPS = [82, 72, 62, 52, 42];

function getThumbnailPath(originalStoragePath) {
  const filename = originalStoragePath.split('/').pop() ?? originalStoragePath;
  const stem = filename.replace(/\.[^.]+$/, '');
  return `thumbs/${stem}.webp`;
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
    process.exit(1);
  }

  let sharp;
  try {
    ({ default: sharp } = await import('sharp'));
  } catch {
    console.error('Missing optional dependency "sharp". Run: npm install --no-save sharp');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: posters, error } = await supabase
    .from('posters')
    .select('id, storage_path, thumbnail_path')
    .is('thumbnail_path', null)
    .order('id', { ascending: true });

  if (error) {
    throw error;
  }

  console.log(`Found ${posters?.length ?? 0} poster(s) needing WebP thumbnails.`);

  let updated = 0;
  let failed = 0;

  for (const poster of posters ?? []) {
    try {
      const { data: fileBlob, error: dlErr } = await supabase.storage
        .from(BUCKET_NAME)
        .download(poster.storage_path);

      if (dlErr || !fileBlob) {
        throw dlErr ?? new Error('Empty download');
      }

      const inputBuffer = Buffer.from(await fileBlob.arrayBuffer());
      let thumbBuffer = null;

      for (const quality of QUALITY_STEPS) {
        thumbBuffer = await sharp(inputBuffer)
          .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover' })
          .webp({ quality })
          .toBuffer();
        if (thumbBuffer.byteLength <= TARGET_BYTES) {
          break;
        }
      }

      const thumbPath = getThumbnailPath(poster.storage_path);

      const { error: upErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(thumbPath, thumbBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600',
          upsert: true,
        });

      if (upErr) {
        throw upErr;
      }

      const { error: dbErr } = await supabase
        .from('posters')
        .update({ thumbnail_path: thumbPath })
        .eq('id', poster.id);

      if (dbErr) {
        throw dbErr;
      }

      updated += 1;
      console.log(
        `✓ ${poster.id.slice(0, 8)} → ${thumbPath} (${Math.round(thumbBuffer.byteLength / 1024)} KB, original ${Math.round(inputBuffer.byteLength / 1024)} KB)`,
      );
    } catch (err) {
      failed += 1;
      console.error(`✗ ${poster.id.slice(0, 8)} failed:`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`Backfill complete: ${updated} updated, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void main();
