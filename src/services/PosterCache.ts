import { Poster, type PosterTheme } from '../models/Poster.ts';

const CACHE_KEY = 'rewind-wall-poster-cache-v2';
// Supabase list-posters issues 3600s signed URLs; reuse for 50 min to keep browser HTTP cache hits warm.
const SAFE_TTL_MS = 50 * 60 * 1000;

interface CachedPosterEntry {
  id: string;
  theme: PosterTheme;
  imagePath: string;
  thumbnailPath: string;
  expiresAt: number;
}

function readCache(): CachedPosterEntry[] {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is CachedPosterEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as CachedPosterEntry).id === 'string' &&
        typeof (item as CachedPosterEntry).theme === 'string' &&
        typeof (item as CachedPosterEntry).imagePath === 'string' &&
        typeof (item as CachedPosterEntry).expiresAt === 'number' &&
        (item as CachedPosterEntry).expiresAt > now,
    );
  } catch {
    return [];
  }
}

function writeCache(entries: CachedPosterEntry[]) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function getCachedPosters(): Poster[] {
  return readCache().map(
    (entry) => new Poster(entry.id, entry.imagePath, entry.theme, entry.thumbnailPath || entry.imagePath),
  );
}

export function mergeWithCachedUrls(freshPosters: Poster[]): Poster[] {
  const now = Date.now();
  const existing = new Map(readCache().map((entry) => [entry.id, entry]));
  const nextEntries: CachedPosterEntry[] = [];

  const merged = freshPosters.map((poster) => {
    const cached = existing.get(poster.id);
    if (cached && cached.expiresAt > now) {
      nextEntries.push(cached);
      return new Poster(poster.id, cached.imagePath, poster.theme, cached.thumbnailPath || cached.imagePath);
    }
    const entry: CachedPosterEntry = {
      id: poster.id,
      theme: poster.theme,
      imagePath: poster.imagePath,
      thumbnailPath: poster.thumbnailPath || poster.imagePath,
      expiresAt: now + SAFE_TTL_MS,
    };
    nextEntries.push(entry);
    return poster;
  });

  writeCache(nextEntries);
  return merged;
}

export function evictCachedPosterUrl(posterId: string) {
  const remaining = readCache().filter((entry) => entry.id !== posterId);
  writeCache(remaining);
}
