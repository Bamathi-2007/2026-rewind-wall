import assert from 'node:assert/strict';
import { ADMIN_EMAIL, isAdminEmail } from '../src/services/authValidation.ts';
import { filterSubmissions, formatIstTimestamp } from '../src/services/adminModeration.ts';

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('authorizes only exact admin email designclub@kpriet.ac.in', () => {
  assert.equal(ADMIN_EMAIL, 'designclub@kpriet.ac.in');
  assert.equal(isAdminEmail('designclub@kpriet.ac.in'), true);
  assert.equal(isAdminEmail('DesignClub@KPRIET.AC.IN'), true);
  assert.equal(isAdminEmail('student@kpriet.ac.in'), false);
  assert.equal(isAdminEmail('designclub@gmail.com'), false);
  assert.equal(isAdminEmail(null), false);
});

test('filters submissions by approval status cleanly', () => {
  const sample = [
    {
      id: '1',
      theme: 'sports',
      posterName: 'a.jpg',
      designerName: 'Student A',
      approvalStatus: 'pending',
      submittedAt: '2026-12-31T16:25:00.000Z',
      reviewedAt: null,
      reviewedByEmail: null,
      adminEmailStatus: 'sent',
      adminEmailError: null,
      previewUrl: 'https://example.com/1',
    },
    {
      id: '2',
      theme: 'technology',
      posterName: 'b.jpg',
      designerName: 'Student B',
      approvalStatus: 'approved',
      submittedAt: '2026-12-31T16:20:00.000Z',
      reviewedAt: '2026-12-31T17:00:00.000Z',
      reviewedByEmail: 'designclub@kpriet.ac.in',
      adminEmailStatus: 'sent',
      adminEmailError: null,
      previewUrl: 'https://example.com/2',
    },
    {
      id: '3',
      theme: 'gaming',
      posterName: 'c.jpg',
      designerName: 'Student C',
      approvalStatus: 'rejected',
      submittedAt: '2026-12-31T16:10:00.000Z',
      reviewedAt: '2026-12-31T17:05:00.000Z',
      reviewedByEmail: 'designclub@kpriet.ac.in',
      adminEmailStatus: 'failed',
      adminEmailError: 'Timeout',
      previewUrl: 'https://example.com/3',
    },
  ];

  assert.deepEqual(filterSubmissions(sample, 'pending').map((s) => s.id), ['1']);
  assert.deepEqual(filterSubmissions(sample, 'approved').map((s) => s.id), ['2']);
  assert.deepEqual(filterSubmissions(sample, 'rejected').map((s) => s.id), ['3']);
  assert.deepEqual(filterSubmissions(sample, 'all').map((s) => s.id), ['1', '2', '3']);
});

test('formats submission and decision timestamps in IST', () => {
  assert.equal(formatIstTimestamp(null), '—');
  const formatted = formatIstTimestamp('2026-12-31T16:25:00.000Z');
  assert.match(formatted, /31 Dec 2026/i);
  assert.match(formatted, /09:55\s*pm\s*IST/i);
});

console.log(`${passed} admin approval workflow checks passed.`);
