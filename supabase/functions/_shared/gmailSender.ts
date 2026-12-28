export interface GmailConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail?: string;
}

export interface EmailNotificationPayload {
  to: string;
  posterId: string;
  posterName: string | null;
  designerName: string;
  theme: string;
  submittedAt: string;
  previewUrl: string | null;
  reviewUrl: string;
}

export type EmailSendResult =
  | { ok: true; messageId: string | null }
  | { ok: false; error: string };

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function formatIstTimestamp(iso: string): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(new Date(iso)) + " IST"
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function buildAdminNotificationHtml(params: EmailNotificationPayload): string {
  const submittedIst = formatIstTimestamp(params.submittedAt);
  const safePosterName = escapeHtml(params.posterName || "Untitled poster");
  const safeDesigner = escapeHtml(params.designerName);
  const safeTheme = escapeHtml(params.theme.replaceAll("-", " "));
  const safePreviewLink = params.previewUrl
    ? `<p style="margin:14px 0;"><a href="${escapeHtml(params.previewUrl)}" style="color:#1e2843;font-weight:700;">Open Temporary Poster Preview (expires in 15 min)</a></p>`
    : "";

  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f7f8fa;color:#1e2843;border-radius:10px;">
      <h2 style="margin:0 0 8px;">New Poster Submission — Pending Admin Approval</h2>
      <p style="margin:0 0 18px;color:#5a6275;font-size:14px;">A new memory poster has been submitted to the 2026 Rewind Wall and requires Admin review.</p>
      <table style="width:100%;border-collapse:collapse;background:#ffffff;border-radius:8px;overflow:hidden;font-size:14px;">
        <tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;color:#5a6275;">Submission ID</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;font-family:monospace;">${escapeHtml(params.posterId)}</td></tr>
        <tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;color:#5a6275;">Poster Name</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;">${safePosterName}</td></tr>
        <tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;color:#5a6275;">Designer Name</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;"><strong>${safeDesigner}</strong></td></tr>
        <tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;color:#5a6275;">Theme</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;text-transform:capitalize;">${safeTheme}</td></tr>
        <tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;color:#5a6275;">Submitted (IST)</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f4;">${escapeHtml(submittedIst)}</td></tr>
        <tr><td style="padding:10px 14px;color:#5a6275;">Status</td><td style="padding:10px 14px;"><strong>Pending approval</strong></td></tr>
      </table>
      ${safePreviewLink}
      <div style="margin-top:20px;">
        <a href="${escapeHtml(params.reviewUrl)}" style="display:inline-block;padding:11px 18px;background:#1e2843;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;margin-right:10px;">Approve in Admin Review</a>
        <a href="${escapeHtml(params.reviewUrl)}" style="display:inline-block;padding:11px 18px;background:#8b1e2b;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;">Reject in Admin Review</a>
      </div>
      <p style="margin-top:14px;color:#5a6275;font-size:12px;">Sign in with <strong>${escapeHtml(params.to)}</strong> to approve or reject this submission.</p>
    </div>
  `;
}

export function buildRawMimeMessage(params: {
  from?: string;
  to: string;
  subject: string;
  html: string;
}): string {
  const utf8Subject = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`;
  const headers = [
    ...(params.from ? [`From: ${params.from}`] : []),
    `To: ${params.to}`,
    `Subject: ${utf8Subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "",
    params.html,
  ];
  const rawBytes = new TextEncoder().encode(headers.join("\r\n"));
  return toBase64Url(rawBytes);
}

export async function refreshGmailAccessToken(
  config: GmailConfig,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  try {
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: "refresh_token",
    });

    const response = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || typeof data.access_token !== "string" || !data.access_token) {
      const reason = data.error_description || data.error || `HTTP ${response.status}`;
      return { ok: false, error: `Gmail token refresh failed: ${reason}` };
    }

    return { ok: true, accessToken: data.access_token };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gmail token refresh network error.",
    };
  }
}

export async function sendViaGmailApi(
  config: GmailConfig,
  payload: EmailNotificationPayload,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
): Promise<EmailSendResult> {
  const tokenResult = await refreshGmailAccessToken(config, fetchFn);
  if (!tokenResult.ok) {
    return { ok: false, error: tokenResult.error };
  }

  const raw = buildRawMimeMessage({
    from: config.senderEmail,
    to: payload.to,
    subject: `[2026 Rewind Wall] Pending Poster Review · ${payload.designerName}`,
    html: buildAdminNotificationHtml(payload),
  });

  try {
    const response = await fetchFn(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenResult.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw }),
      },
    );

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok) {
      const detail = data.error?.message || `HTTP ${response.status}`;
      return { ok: false, error: `Gmail send failed: ${detail}` };
    }

    return { ok: true, messageId: typeof data.id === "string" ? data.id : null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gmail API request failed.",
    };
  }
}
