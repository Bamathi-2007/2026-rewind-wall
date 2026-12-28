import assert from 'node:assert/strict';
import { Poster } from '../src/models/Poster.ts';
import { evictCachedPosterUrl, getCachedPosters, mergeWithCachedUrls } from '../src/services/PosterCache.ts';

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  },
};

let passed = 0;
function test(name, callback) {
  store.clear();
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('reuses valid cached signed URLs (original and thumbnail) across page refreshes', () => {
  const firstFetch = [
    new Poster(
      'p1',
      'https://cdn.example/p1.jpg?token=orig1',
      'sports',
      'https://cdn.example/thumbs/p1.webp?token=thumb1',
    ),
  ];
  mergeWithCachedUrls(firstFetch);

  const cached = getCachedPosters();
  assert.equal(cached.length, 1);
  assert.equal(cached[0].imagePath, 'https://cdn.example/p1.jpg?token=orig1');
  assert.equal(cached[0].thumbnailPath, 'https://cdn.example/thumbs/p1.webp?token=thumb1');

  const secondFetch = [
    new Poster(
      'p1',
      'https://cdn.example/p1.jpg?token=orig2',
      'sports',
      'https://cdn.example/thumbs/p1.webp?token=thumb2',
    ),
  ];
  const merged = mergeWithCachedUrls(secondFetch);
  assert.equal(merged[0].imagePath, 'https://cdn.example/p1.jpg?token=orig1');
  assert.equal(merged[0].thumbnailPath, 'https://cdn.example/thumbs/p1.webp?token=thumb1');
});

test('evicts expired or broken signed URL and accepts fresh URL', () => {
  mergeWithCachedUrls([
    new Poster('p1', 'https://cdn.example/p1.jpg?token=old', 'sports', 'https://cdn.example/p1.webp?token=old'),
  ]);
  evictCachedPosterUrl('p1');
  assert.equal(getCachedPosters().length, 0);

  const merged = mergeWithCachedUrls([
    new Poster('p1', 'https://cdn.example/p1.jpg?token=fresh', 'sports', 'https://cdn.example/p1.webp?token=fresh'),
  ]);
  assert.equal(merged[0].imagePath, 'https://cdn.example/p1.jpg?token=fresh');
  assert.equal(merged[0].thumbnailPath, 'https://cdn.example/p1.webp?token=fresh');
});

test('ignores expired cache entries based on TTL', () => {
  store.set('rewind-wall-poster-cache-v2', JSON.stringify([
    {
      id: 'p1',
      theme: 'sports',
      imagePath: 'https://cdn.example/expired.jpg',
      thumbnailPath: 'https://cdn.example/expired.webp',
      expiresAt: Date.now() - 1000,
    },
  ]));
  assert.equal(getCachedPosters().length, 0);
});

console.log(`${passed} poster cache checks passed.`);
