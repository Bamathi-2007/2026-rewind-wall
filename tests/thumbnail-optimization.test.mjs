import assert from 'node:assert/strict';
import { Poster } from '../src/models/Poster.ts';
import {
  getThumbnailPath,
  isValidThumbnailFile,
  shouldFetchWallForPhaseTransition,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_MAX_BYTES,
  THUMBNAIL_WIDTH,
} from '../src/services/thumbnailGenerator.ts';

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('generates deterministic WebP thumbnail path from original storage path', () => {
  assert.equal(getThumbnailPath('abc-123.png'), 'thumbs/abc-123.webp');
  assert.equal(getThumbnailPath('abc-123.jpg'), 'thumbs/abc-123.webp');
  assert.equal(getThumbnailPath('folder/xyz-789.webp'), 'thumbs/xyz-789.webp');
});

test('enforces 336x420 target dimensions and valid WebP size limits', () => {
  assert.equal(THUMBNAIL_WIDTH, 336);
  assert.equal(THUMBNAIL_HEIGHT, 420);
  assert.equal(isValidThumbnailFile(32 * 1024, 'image/webp'), true);
  assert.equal(isValidThumbnailFile(0, 'image/webp'), false);
  assert.equal(isValidThumbnailFile(THUMBNAIL_MAX_BYTES + 1, 'image/webp'), false);
  assert.equal(isValidThumbnailFile(32 * 1024, 'image/png'), false);
});

test('preserves separate original URL for lightbox and thumbnail URL for wall cards', () => {
  const poster = new Poster('id-1', 'https://cdn.example/original.png', 'sports', 'https://cdn.example/thumb.webp');
  assert.equal(poster.thumbnailPath, 'https://cdn.example/thumb.webp');
  assert.equal(poster.imagePath, 'https://cdn.example/original.png');

  const legacyFallback = new Poster('id-2', 'https://cdn.example/legacy.jpg', 'other');
  assert.equal(legacyFallback.thumbnailPath, 'https://cdn.example/legacy.jpg');
});

test('skips redundant wall fetches on upload-open -> preparation and celebration -> public-wall', () => {
  assert.equal(shouldFetchWallForPhaseTransition('upload-open', 'preparation'), false);
  assert.equal(shouldFetchWallForPhaseTransition('celebration', 'public-wall'), false);
  assert.equal(shouldFetchWallForPhaseTransition('countdown', 'celebration'), true);
  assert.equal(shouldFetchWallForPhaseTransition('countdown', 'public-wall'), true);
  assert.equal(shouldFetchWallForPhaseTransition('preparation', 'countdown'), false);
});

console.log(`${passed} thumbnail optimization checks passed.`);
