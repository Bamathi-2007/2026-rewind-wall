import assert from 'node:assert/strict';
import {
  buildRawMimeMessage,
  refreshGmailAccessToken,
  sendViaGmailApi,
} from '../supabase/functions/_shared/gmailSender.ts';

const baseConfig = {
  clientId: 'client-id-123',
  clientSecret: 'super-secret-xyz',
  refreshToken: 'refresh-token-abc',
  senderEmail: 'sender@gmail.com',
};

const basePayload = {
  to: 'designclub@kpriet.ac.in',
  posterId: '11111111-2222-3333-4444-555555555555',
  posterName: 'annual-day.png',
  designerName: 'Ananya Sharma',
  theme: 'culture-lifestyle',
  submittedAt: '2026-12-31T16:25:00.000Z',
  previewUrl: 'https://example.supabase.co/storage/v1/object/sign/rewind-posters/p.png?token=short',
  reviewUrl: 'https://2026-rewind-wall.vercel.app/?admin=review',
};

let passed = 0;
async function test(name, callback) {
  await callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

await test('refreshes Gmail access token and sends HTML MIME notification', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'fresh-access-token' }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'gmail-msg-001' }), { status: 200 });
  };

  const result = await sendViaGmailApi(baseConfig, basePayload, mockFetch);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.messageId, 'gmail-msg-001');
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer fresh-access-token');
});

await test('handles token refresh failure without exposing secrets', async () => {
  const mockFetch = async () =>
    new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Token expired' }), {
      status: 400,
    });

  const res = await refreshGmailAccessToken(baseConfig, mockFetch);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /Token expired/);
    assert.equal(res.error.includes(baseConfig.clientSecret), false);
    assert.equal(res.error.includes(baseConfig.refreshToken), false);
  }
});

await test('handles Gmail send failure cleanly and succeeds on retry', async () => {
  let attempt = 0;
  const mockFetch = async (url) => {
    if (url.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 });
    }
    attempt += 1;
    if (attempt === 1) {
      return new Response(JSON.stringify({ error: { message: 'Temporary rate limit' } }), { status: 429 });
    }
    return new Response(JSON.stringify({ id: 'gmail-msg-retry' }), { status: 200 });
  };

  const first = await sendViaGmailApi(baseConfig, basePayload, mockFetch);
  assert.equal(first.ok, false);
  if (!first.ok) {
    assert.match(first.error, /Temporary rate limit/);
  }

  const retry = await sendViaGmailApi(baseConfig, basePayload, mockFetch);
  assert.equal(retry.ok, true);
  if (retry.ok) {
    assert.equal(retry.messageId, 'gmail-msg-retry');
  }
});

await test('encodes base64url MIME message with UTF-8 subject and HTML body', async () => {
  const raw = buildRawMimeMessage({
    from: 'sender@gmail.com',
    to: 'designclub@kpriet.ac.in',
    subject: '2026 Rewind · Review',
    html: '<p>Hello Admin</p>',
  });
  assert.equal(raw.includes('+'), false);
  assert.equal(raw.includes('/'), false);
  assert.equal(raw.includes('='), false);
});

console.log(`${passed} Gmail API sender checks passed.`);
