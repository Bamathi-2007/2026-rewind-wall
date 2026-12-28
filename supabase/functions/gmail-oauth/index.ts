import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const ADMIN_EMAIL = "designclub@kpriet.ac.in";
const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const STATE_TTL_MS = 10 * 60 * 1000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signState(payloadJson: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const payloadB64 = toBase64Url(new TextEncoder().encode(payloadJson));
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64)),
  );
  return `${payloadB64}.${toBase64Url(sig)}`;
}

async function verifyState(token: string, secret: string): Promise<{ exp: number; sub: string } | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64),
    );
    if (!valid) return null;

    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as {
      exp?: number;
      sub?: string;
    };
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp || typeof parsed.sub !== "string") {
      return null;
    }
    return { exp: parsed.exp, sub: parsed.sub };
  } catch {
    return null;
  }
}

function htmlPage(title: string, bodyHtml: string, status = 200): Response {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:40px auto;padding:20px;background:#0f182e;color:#f2f4f4;">${bodyHtml}</body></html>`,
    {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/html; charset=utf-8",
      },
    },
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export default {
  fetch: withSupabase(
    { auth: "publishable" },
    async (req, ctx) => {
      if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
      }

      const url = new URL(req.url);
      const clientId = Deno.env.get("GMAIL_OAUTH_CLIENT_ID")?.trim();
      const clientSecret = Deno.env.get("GMAIL_OAUTH_CLIENT_SECRET")?.trim();
      const stateSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
      const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();

      if (!clientId || !clientSecret || !stateSecret || !supabaseUrl) {
        return Response.json(
          { message: "Gmail OAuth secrets are not configured on the server." },
          { status: 500, headers: corsHeaders },
        );
      }

      const redirectUri = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/gmail-oauth`;

      // 1. Admin-only initiation endpoint (returns Google OAuth URL with CSRF state)
      if (req.method === "POST" || (req.method === "GET" && url.searchParams.get("action") === "start")) {
        const authHeader = req.headers.get("authorization") ?? "";
        const token = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";

        if (!token) {
          return Response.json({ message: "Admin authentication required." }, { status: 401, headers: corsHeaders });
        }

        const { data: authData, error: authError } = await ctx.supabaseAdmin.auth.getUser(token);
        if (authError || !authData.user) {
          return Response.json({ message: "Invalid session." }, { status: 401, headers: corsHeaders });
        }

        const email = (authData.user.email ?? "").trim().toLowerCase();
        const verified = Boolean(
          authData.user.email_confirmed_at ||
            authData.user.confirmed_at ||
            authData.user.user_metadata?.email_verified === true,
        );

        if (!verified || email !== ADMIN_EMAIL) {
          return Response.json({ message: "Forbidden: Admin only." }, { status: 403, headers: corsHeaders });
        }

        const state = await signState(
          JSON.stringify({
            nonce: crypto.randomUUID(),
            sub: authData.user.id,
            exp: Date.now() + STATE_TTL_MS,
          }),
          stateSecret,
        );

        const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", GMAIL_SCOPE);
        authUrl.searchParams.set("access_type", "offline");
        authUrl.searchParams.set("prompt", "consent");
        authUrl.searchParams.set("state", state);

        return Response.json({ authorizeUrl: authUrl.toString() }, { status: 200, headers: corsHeaders });
      }

      // 2. Google OAuth redirect callback
      if (req.method === "GET") {
        const oauthError = url.searchParams.get("error");
        if (oauthError) {
          return htmlPage(
            "Gmail Authorization Cancelled",
            `<h2>Authorization Cancelled</h2><p>${escapeHtml(oauthError)}</p>`,
            400,
          );
        }

        const code = url.searchParams.get("code") ?? "";
        const state = url.searchParams.get("state") ?? "";

        if (!code || !state) {
          return htmlPage("Invalid Callback", "<h2>Invalid OAuth callback</h2><p>Missing authorization code or state.</p>", 400);
        }

        const verifiedState = await verifyState(state, stateSecret);
        if (!verifiedState) {
          return htmlPage("Invalid State", "<h2>CSRF Verification Failed</h2><p>The authorization state is invalid or expired. Please restart from the Admin session.</p>", 403);
        }

        const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }).toString(),
        });

        const tokenData = (await tokenResp.json().catch(() => ({}))) as {
          refresh_token?: string;
          error?: string;
          error_description?: string;
        };

        if (!tokenResp.ok || !tokenData.refresh_token) {
          const msg = tokenData.error_description || tokenData.error || "No refresh_token was returned. Ensure prompt=consent and access_type=offline.";
          return htmlPage("Token Exchange Failed", `<h2>Gmail Token Exchange Failed</h2><p>${escapeHtml(msg)}</p>`, 400);
        }

        return htmlPage(
          "Gmail Sender Authorized",
          `<h2>Gmail Sender Authorized</h2>
           <p>Copy this one-time refresh token and store it securely as a Supabase Edge Function secret:</p>
           <pre style="padding:12px;background:#16223e;border:1px solid #ffffff33;border-radius:6px;overflow-x:auto;user-select:all;">${escapeHtml(tokenData.refresh_token)}</pre>
           <p>Run: <code>npx supabase secrets set GMAIL_REFRESH_TOKEN="&lt;token&gt;"</code></p>
           <p style="color:#b7c2d6;font-size:13px;">Close this tab immediately after saving the secret.</p>`,
        );
      }

      return Response.json({ message: "Method not allowed." }, { status: 405, headers: corsHeaders });
    },
  ),
};
