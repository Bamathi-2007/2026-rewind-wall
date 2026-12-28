import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { sendViaGmailApi } from "../_shared/gmailSender.ts";

const BUCKET_NAME = "rewind-posters";
const ADMIN_EMAIL = "designclub@kpriet.ac.in";
const PREVIEW_URL_EXPIRY = 900; // 15 minutes

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function jsonResponse(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders });
}

function formatIstTimestamp(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(iso)) + " IST";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function sendAdminNotificationEmail(params: {
  posterId: string;
  posterName: string | null;
  designerName: string;
  theme: string;
  submittedAt: string;
  previewUrl: string | null;
  reviewUrl: string;
}): Promise<{ ok: true; messageId: string | null } | { ok: false; error: string }> {
  const gmailClientId = Deno.env.get("GMAIL_OAUTH_CLIENT_ID")?.trim();
  const gmailClientSecret = Deno.env.get("GMAIL_OAUTH_CLIENT_SECRET")?.trim();
  const gmailRefreshToken = Deno.env.get("GMAIL_REFRESH_TOKEN")?.trim();
  const gmailSenderEmail = Deno.env.get("GMAIL_SENDER_EMAIL")?.trim();

  if (gmailClientId && gmailClientSecret && gmailRefreshToken) {
    return await sendViaGmailApi(
      {
        clientId: gmailClientId,
        clientSecret: gmailClientSecret,
        refreshToken: gmailRefreshToken,
        senderEmail: gmailSenderEmail || undefined,
      },
      {
        to: ADMIN_EMAIL,
        posterId: params.posterId,
        posterName: params.posterName,
        designerName: params.designerName,
        theme: params.theme,
        submittedAt: params.submittedAt,
        previewUrl: params.previewUrl,
        reviewUrl: params.reviewUrl,
      },
    );
  }

  // Fallback to Resend until Gmail secrets are configured and Resend removal is approved.
  const apiKey = Deno.env.get("RESEND_API_KEY")?.trim();
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || "2026 Rewind Wall <onboarding@resend.dev>";

  if (!apiKey) {
    return { ok: false, error: "Gmail OAuth secrets are not configured in Supabase secrets." };
  }

  const submittedIst = formatIstTimestamp(params.submittedAt);
  const safePosterName = escapeHtml(params.posterName || "Untitled poster");
  const safeDesigner = escapeHtml(params.designerName);
  const safeTheme = escapeHtml(params.theme.replaceAll("-", " "));
  const safePreviewLink = params.previewUrl
    ? `<p style="margin:14px 0;"><a href="${escapeHtml(params.previewUrl)}" style="color:#1e2843;font-weight:700;">Open Temporary Poster Preview (expires in 15 min)</a></p>`
    : "";

  const html = `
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
        <a href="${escapeHtml(params.reviewUrl)}" style="display:inline-block;padding:11px 18px;background:#1e2843;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;">Review in Admin Panel</a>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [ADMIN_EMAIL],
        subject: `[2026 Rewind Wall] Pending Poster Review · ${params.designerName}`,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, error: `Email provider error (${res.status}): ${errText.slice(0, 200)}` };
    }

    const body = (await res.json()) as { id?: string };
    return { ok: true, messageId: typeof body.id === "string" ? body.id : null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to reach email provider.",
    };
  }
}

export default {
  fetch: withSupabase(
    { auth: "publishable" },
    async (req, ctx) => {
      if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
      }

      if (req.method !== "POST") {
        return jsonResponse({ message: "Method not allowed." }, 405);
      }

      try {
        const authHeader = req.headers.get("authorization") ?? "";
        const token = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";

        if (!token) {
          return jsonResponse({ message: "Authentication required." }, 401);
        }

        const { data: authData, error: authError } =
          await ctx.supabaseAdmin.auth.getUser(token);

        if (authError || !authData.user) {
          return jsonResponse({ message: "Invalid or expired session." }, 401);
        }

        const authUser = authData.user;
        const email = typeof authUser.email === "string" ? authUser.email.trim().toLowerCase() : "";
        const emailVerified = Boolean(
          authUser.email_confirmed_at ||
            authUser.confirmed_at ||
            authUser.user_metadata?.email_verified === true,
        );

        if (!emailVerified || email !== ADMIN_EMAIL) {
          return jsonResponse({ message: "Forbidden: Admin access only." }, 403);
        }

        const body = (await req.json().catch(() => ({}))) as {
          action?: string;
          posterId?: string;
        };
        const action = body.action ?? "list";

        if (action === "list") {
          const { data: rows, error: listError } = await ctx.supabaseAdmin
            .from("posters")
            .select(
              "id, storage_path, theme, poster_name, designer_name, approval_status, submitted_at, reviewed_at, reviewed_by_email, admin_email_status, admin_email_error",
            )
            .order("submitted_at", { ascending: false });

          if (listError) {
            console.error("Admin list error:", listError);
            return jsonResponse({ message: "Could not load submissions." }, 500);
          }

          const submissions = await Promise.all(
            (rows ?? []).map(async (row) => {
              const { data: signed } = await ctx.supabaseAdmin.storage
                .from(BUCKET_NAME)
                .createSignedUrl(row.storage_path, PREVIEW_URL_EXPIRY);

              return {
                id: row.id,
                theme: row.theme,
                posterName: row.poster_name,
                designerName: row.designer_name,
                approvalStatus: row.approval_status,
                submittedAt: row.submitted_at,
                reviewedAt: row.reviewed_at,
                reviewedByEmail: row.reviewed_by_email,
                adminEmailStatus: row.admin_email_status,
                adminEmailError: row.admin_email_error,
                previewUrl: signed?.signedUrl ?? "",
              };
            }),
          );

          return jsonResponse({ submissions }, 200);
        }

        if (action === "approve" || action === "reject") {
          const posterId = typeof body.posterId === "string" ? body.posterId.trim() : "";
          if (!posterId) {
            return jsonResponse({ message: "Poster ID is required." }, 400);
          }

          const nextStatus = action === "approve" ? "approved" : "rejected";
          const reviewedAt = new Date().toISOString();

          // Atomic conditional update prevents duplicate or concurrent approve/reject races.
          const { data: updated, error: updateError } = await ctx.supabaseAdmin
            .from("posters")
            .update({
              approval_status: nextStatus,
              reviewed_at: reviewedAt,
              reviewed_by: authUser.id,
              reviewed_by_email: email,
            })
            .eq("id", posterId)
            .eq("approval_status", "pending")
            .select("id, approval_status, reviewed_at, reviewed_by_email")
            .maybeSingle();

          if (updateError) {
            console.error("Admin moderation update error:", updateError);
            return jsonResponse({ message: "Could not update poster status." }, 500);
          }

          if (!updated) {
            const { data: existing } = await ctx.supabaseAdmin
              .from("posters")
              .select("id, approval_status")
              .eq("id", posterId)
              .maybeSingle();

            if (!existing) {
              return jsonResponse({ message: "Poster submission not found." }, 404);
            }

            return jsonResponse(
              {
                message: `This poster has already been ${existing.approval_status}.`,
              },
              409,
            );
          }

          return jsonResponse({
            message: nextStatus === "approved" ? "Poster approved." : "Poster rejected.",
            poster: {
              id: updated.id,
              approvalStatus: updated.approval_status,
              reviewedAt: updated.reviewed_at,
              reviewedByEmail: updated.reviewed_by_email,
            },
          });
        }

        if (action === "retry-email") {
          const posterId = typeof body.posterId === "string" ? body.posterId.trim() : "";
          if (!posterId) {
            return jsonResponse({ message: "Poster ID is required." }, 400);
          }

          const { data: row, error: fetchError } = await ctx.supabaseAdmin
            .from("posters")
            .select("id, storage_path, theme, poster_name, designer_name, submitted_at, admin_email_status")
            .eq("id", posterId)
            .maybeSingle();

          if (fetchError || !row) {
            return jsonResponse({ message: "Poster submission not found." }, 404);
          }

          if (row.admin_email_status === "sent") {
            return jsonResponse({ message: "Admin notification email was already sent." }, 200);
          }

          const { data: signedData } = await ctx.supabaseAdmin.storage
            .from(BUCKET_NAME)
            .createSignedUrl(row.storage_path, PREVIEW_URL_EXPIRY);

          const appUrl =
            Deno.env.get("APP_PUBLIC_URL")?.trim() ||
            req.headers.get("origin")?.trim() ||
            "https://2026-rewind-wall.vercel.app";

          const emailResult = await sendAdminNotificationEmail({
            posterId: row.id,
            posterName: row.poster_name,
            designerName: row.designer_name || "Unknown",
            theme: row.theme,
            submittedAt: row.submitted_at,
            previewUrl: signedData?.signedUrl ?? null,
            reviewUrl: `${appUrl.replace(/\/$/, "")}/?admin=review`,
          });

          if (!emailResult.ok) {
            await ctx.supabaseAdmin
              .from("posters")
              .update({
                admin_email_status: "failed",
                admin_email_error: emailResult.error,
              })
              .eq("id", row.id);
            return jsonResponse({ message: emailResult.error }, 502);
          }

          await ctx.supabaseAdmin
            .from("posters")
            .update({
              admin_email_status: "sent",
              admin_email_sent_at: new Date().toISOString(),
              admin_email_error: null,
              admin_email_message_id: emailResult.messageId,
            })
            .eq("id", row.id);

          return jsonResponse({ message: "Admin notification email sent." }, 200);
        }

        return jsonResponse({ message: "Unsupported admin action." }, 400);
      } catch (error) {
        console.error("Unexpected admin-posters error:", error);
        return jsonResponse({ message: "Admin request failed." }, 500);
      }
    },
  ),
};
