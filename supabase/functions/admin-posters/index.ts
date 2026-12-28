import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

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
              "id, storage_path, theme, poster_name, designer_name, approval_status, submitted_at, reviewed_at, reviewed_by_email",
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

        return jsonResponse({ message: "Unsupported admin action." }, 400);
      } catch (error) {
        console.error("Unexpected admin-posters error:", error);
        return jsonResponse({ message: "Admin request failed." }, 500);
      }
    },
  ),
};
