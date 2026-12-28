import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { imageDimensionsFromData } from "npm:image-dimensions@2.6.0";
import { sendViaGmailApi } from "../_shared/gmailSender.ts";

const BUCKET_NAME = "rewind-posters";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_THUMBNAIL_SIZE = 200 * 1024;
const REQUIRED_WIDTH = 1080;
const REQUIRED_HEIGHT = 1350;
const THUMBNAIL_WIDTH = 336;
const THUMBNAIL_HEIGHT = 420;
const STORAGE_CACHE_CONTROL = "3600";
const UPLOAD_DEADLINE = Date.parse("2026-12-31T22:00:00+05:30");
const ALLOWED_EMAIL_DOMAIN = "kpriet.ac.in";
const ADMIN_EMAIL = "designclub@kpriet.ac.in";
const PREVIEW_URL_EXPIRY = 900; // 15 minutes

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_THEMES = [
  "sports",
  "cinema-entertainment",
  "world-events",
  "technology",
  "achievements",
  "culture-lifestyle",
  "gaming",
  "other",
] as const;

const ALLOWED_TYPES: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function jsonResponse(data: unknown, status: number) {
  const body = typeof data === "string" ? { message: data } : data;
  return Response.json(body, { status, headers: corsHeaders });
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
        <a href="${escapeHtml(params.reviewUrl)}" style="display:inline-block;padding:11px 18px;background:#1e2843;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;margin-right:10px;">Approve in Admin Review</a>
        <a href="${escapeHtml(params.reviewUrl)}" style="display:inline-block;padding:11px 18px;background:#8b1e2b;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;">Reject in Admin Review</a>
      </div>
      <p style="margin-top:14px;color:#5a6275;font-size:12px;">Sign in with <strong>${ADMIN_EMAIL}</strong> to approve or reject this submission.</p>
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
        return jsonResponse("Only POST requests are allowed.", 405);
      }

      const contentLength = Number(req.headers.get("content-length") ?? "0");
      if (Number.isFinite(contentLength) && contentLength > MAX_FILE_SIZE + 65_536) {
        return jsonResponse("The uploaded payload is too large (max 5 MB).", 413);
      }

      try {
        // 0. Verify authenticated @kpriet.ac.in user from Bearer token.
        const authHeader = req.headers.get("authorization") ?? "";
        const token = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";

        if (!token) {
          return jsonResponse("Please sign in with your @kpriet.ac.in Google account.", 401);
        }

        const { data: authData, error: authError } =
          await ctx.supabaseAdmin.auth.getUser(token);

        if (authError || !authData.user) {
          return jsonResponse("Invalid or expired session. Please sign in again.", 401);
        }

        const authUser = authData.user;
        const email = typeof authUser.email === "string" ? authUser.email.trim().toLowerCase() : "";
        const atIdx = email.lastIndexOf("@");
        const domain = atIdx > 0 ? email.slice(atIdx + 1) : "";

        if (domain !== ALLOWED_EMAIL_DOMAIN) {
          return jsonResponse("Only @kpriet.ac.in Google accounts can upload posters.", 403);
        }

        const emailVerified = Boolean(
          authUser.email_confirmed_at ||
            authUser.confirmed_at ||
            authUser.user_metadata?.email_verified === true,
        );

        if (!emailVerified) {
          return jsonResponse("Your institutional email address must be verified.", 403);
        }

        const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
        const rawProfileName =
          typeof meta.full_name === "string" && meta.full_name.trim()
            ? meta.full_name.trim()
            : typeof meta.name === "string" && meta.name.trim()
              ? meta.name.trim()
              : "";

        if (!rawProfileName) {
          return jsonResponse("Your Google profile must include a name to upload a poster.", 400);
        }

        const designerName = rawProfileName.slice(0, 120);
        const uploadedBy = authUser.id;

        // 1. Read the submitted form.
        const formData = await req.formData();

        const file = formData.get("file");
        const thumbnail = formData.get("thumbnail");
        const theme = formData.get("theme");
        const rawPosterName = formData.get("poster_name");

        if (!(file instanceof File)) {
          return jsonResponse("Please select an image file.", 400);
        }

        if (!(thumbnail instanceof File) || thumbnail.size === 0) {
          return jsonResponse("Poster thumbnail is required.", 400);
        }

        if (thumbnail.size > MAX_THUMBNAIL_SIZE || thumbnail.type !== "image/webp") {
          return jsonResponse("Poster thumbnail must be a WebP image up to 200 KB.", 400);
        }

        const candidatePosterName = typeof rawPosterName === "string" && rawPosterName.trim()
          ? rawPosterName.trim()
          : file.name.trim();
        const basePosterName = candidatePosterName.split(/[/\\]/).pop() ?? "";
        const sanitizedPosterName = Array.from(basePosterName)
          .filter((ch) => {
            const code = ch.charCodeAt(0);
            return code >= 32 && code !== 127;
          })
          .join("")
          .slice(0, 255);
        const posterName = sanitizedPosterName || null;

        if (typeof theme !== "string" ||
            !ALLOWED_THEMES.includes(
              theme as typeof ALLOWED_THEMES[number]
            )) {
          return jsonResponse("Please select a valid poster theme.", 400);
        }

        // 2. Validate file size.
        if (file.size === 0) {
          return jsonResponse("The selected file is empty.", 400);
        }

        if (file.size > MAX_FILE_SIZE) {
          return jsonResponse("The image must be 5 MB or smaller.", 400);
        }

        // 3. Validate the actual image format and dimensions.
        const imageBytes = new Uint8Array(await file.arrayBuffer());
        const imageInfo = imageDimensionsFromData(imageBytes);

        if (!imageInfo) {
          return jsonResponse(
            "Invalid or unsupported image. Upload a JPEG, PNG, or WebP.",
            400
          );
        }

        const expectedMimeType = ALLOWED_TYPES[imageInfo.type];

        if (!expectedMimeType || file.type !== expectedMimeType) {
          return jsonResponse(
            "The image content does not match its file type.",
            400
          );
        }

        if (
          imageInfo.width !== REQUIRED_WIDTH ||
          imageInfo.height !== REQUIRED_HEIGHT
        ) {
          return jsonResponse(
            "Image dimensions must be exactly 1080 × 1350 pixels.",
            400
          );
        }

        // Validate binary WebP thumbnail format and dimensions (336 × 420 px).
        const thumbnailBytes = new Uint8Array(await thumbnail.arrayBuffer());
        const thumbInfo = imageDimensionsFromData(thumbnailBytes);
        if (
          !thumbInfo ||
          thumbInfo.type !== "webp" ||
          thumbInfo.width !== THUMBNAIL_WIDTH ||
          thumbInfo.height !== THUMBNAIL_HEIGHT
        ) {
          return jsonResponse(
            "Poster thumbnail must be a valid 336 × 420 WebP image.",
            400
          );
        }

        // 4. Check the upload deadline using the database.
        const { data: eventConfig, error: configError } =
          await ctx.supabaseAdmin
            .from("event_config")
            .select("upload_deadline, upload_enabled")
            .limit(1)
            .maybeSingle();

        if (configError) {
          console.error("Event configuration error:", configError);
          return jsonResponse("Could not verify upload availability.", 500);
        }

        if (!eventConfig) {
          return jsonResponse("Event configuration was not found.", 500);
        }

        const currentTime = Date.now();
        const deadline = new Date(eventConfig.upload_deadline).getTime();

        if (
          !eventConfig.upload_enabled ||
          currentTime >= deadline ||
          currentTime >= UPLOAD_DEADLINE
        ) {
          return jsonResponse("Poster uploads are now closed.", 403);
        }

        // 5. Create unique storage paths for original and thumbnail.
        const extension = imageInfo.type === "jpeg"
          ? "jpg"
          : imageInfo.type;
        const assetId = crypto.randomUUID();

        const storagePath = `${assetId}.${extension}`;
        const thumbnailPath = `thumbs/${assetId}.webp`;

        // 6. Upload the original image to private Supabase Storage with cache headers.
        const { error: uploadError } =
          await ctx.supabaseAdmin.storage
            .from(BUCKET_NAME)
            .upload(storagePath, imageBytes, {
              contentType: expectedMimeType,
              cacheControl: STORAGE_CACHE_CONTROL,
              upsert: false,
            });

        if (uploadError) {
          console.error("Storage upload error:", uploadError);
          return jsonResponse("Image upload failed. Please try again.", 500);
        }

        // 6b. Upload the optimized WebP thumbnail. Never leave an orphaned original.
        const { error: thumbUploadError } =
          await ctx.supabaseAdmin.storage
            .from(BUCKET_NAME)
            .upload(thumbnailPath, thumbnailBytes, {
              contentType: "image/webp",
              cacheControl: STORAGE_CACHE_CONTROL,
              upsert: false,
            });

        if (thumbUploadError) {
          console.error("Thumbnail upload error:", thumbUploadError);
          await ctx.supabaseAdmin.storage.from(BUCKET_NAME).remove([storagePath]);
          return jsonResponse("Thumbnail upload failed. Please try again.", 500);
        }

        // Recheck the fixed deadline after storage upload and before publishing metadata.
        if (Date.now() >= UPLOAD_DEADLINE) {
          try {
            const { error: cleanupError } =
              await ctx.supabaseAdmin.storage
                .from(BUCKET_NAME)
                .remove([storagePath, thumbnailPath]);

            if (cleanupError) {
              console.error("Storage cleanup error after upload deadline:", cleanupError);
            }
          } catch (cleanupError) {
            console.error("Storage cleanup error after upload deadline:", cleanupError);
          }

          return jsonResponse("Poster uploads are now closed.", 403);
        }

        // 7. Save pending poster metadata in the database.
        const submittedAt = new Date().toISOString();
        const { data: poster, error: insertError } =
          await ctx.supabaseAdmin
            .from("posters")
            .insert({
              storage_path: storagePath,
              thumbnail_path: thumbnailPath,
              theme,
              poster_name: posterName,
              designer_name: designerName,
              uploaded_by: uploadedBy,
              approval_status: "pending",
              submitted_at: submittedAt,
              admin_email_status: "pending",
            })
            .select("id, storage_path, thumbnail_path, theme, approval_status, submitted_at")
            .single();

        if (insertError) {
          console.error("Poster database error:", insertError);

          // Remove both uploaded files if metadata insertion fails.
          const { error: cleanupError } =
            await ctx.supabaseAdmin.storage
              .from(BUCKET_NAME)
              .remove([storagePath, thumbnailPath]);

          if (cleanupError) {
            console.error("Storage cleanup error:", cleanupError);
          }

          return jsonResponse(
            "Could not save your poster. Please try again.",
            500
          );
        }

        // 8. Notify Admin (non-blocking for submission persistence; failures are recorded for retry).
        let emailStatus: "sent" | "failed" = "failed";
        let emailError: string | null = null;
        let emailMessageId: string | null = null;

        const { data: signedData } = await ctx.supabaseAdmin.storage
          .from(BUCKET_NAME)
          .createSignedUrl(storagePath, PREVIEW_URL_EXPIRY);

        const appUrl =
          Deno.env.get("APP_PUBLIC_URL")?.trim() ||
          req.headers.get("origin")?.trim() ||
          "https://2026-rewind-wall.vercel.app";

        const emailResult = await sendAdminNotificationEmail({
          posterId: poster.id,
          posterName,
          designerName,
          theme,
          submittedAt: poster.submitted_at,
          previewUrl: signedData?.signedUrl ?? null,
          reviewUrl: `${appUrl.replace(/\/$/, "")}/?admin=review`,
        });

        if (emailResult.ok) {
          emailStatus = "sent";
          emailMessageId = emailResult.messageId;
        } else {
          emailStatus = "failed";
          emailError = emailResult.error;
          console.error("Admin notification email failed:", emailError);
        }

        await ctx.supabaseAdmin
          .from("posters")
          .update({
            admin_email_status: emailStatus,
            admin_email_sent_at: emailStatus === "sent" ? new Date().toISOString() : null,
            admin_email_error: emailError,
            admin_email_message_id: emailMessageId,
          })
          .eq("id", poster.id);

        // 9. Confirm pending submission.
        return jsonResponse(
          {
            message: "Poster submitted for approval!",
            poster: {
              id: poster.id,
              storagePath: poster.storage_path,
              theme: poster.theme,
              approvalStatus: poster.approval_status,
            },
            emailNotificationStatus: emailStatus,
          },
          201
        );

      } catch (error) {
        console.error("Unexpected upload error:", error);
        return jsonResponse(
          "Something went wrong while uploading your poster.",
          500
        );
      }
    }
  ),
};
