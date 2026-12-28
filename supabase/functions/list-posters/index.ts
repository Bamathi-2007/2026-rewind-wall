import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const BUCKET_NAME = "rewind-posters";
const SIGNED_URL_EXPIRY = 3600;
const COUNTDOWN_START = Date.parse("2026-12-31T23:00:00+05:30");
const MIDNIGHT_IST = Date.parse("2027-01-01T00:00:00+05:30");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: corsHeaders,
  });
}

export default {
  fetch: withSupabase(
    { auth: "publishable" },
    async (req, ctx) => {
      if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
      }

      if (req.method !== "GET" && req.method !== "POST") {
        return jsonResponse({ message: "Method not allowed." }, 405);
      }

      try {
        // Keep the wall visible except during the intentional glass-lock hour.
        const currentTime = Date.now();
        if (currentTime >= COUNTDOWN_START && currentTime < MIDNIGHT_IST) {
          return jsonResponse({
            released: false,
            locked: true,
            publicRelease: new Date(MIDNIGHT_IST).toISOString(),
            posters: [],
          });
        }

        // Retrieve approved poster records only (never pending or rejected).
        const { data: posters, error: postersError } =
          await ctx.supabaseAdmin
            .from("posters")
            .select("id, storage_path, theme")
            .eq("approval_status", "approved")
            .order("id", { ascending: true });

        if (postersError) {
          console.error("Poster retrieval error:", postersError);
          return jsonResponse(
            { message: "Could not retrieve posters." },
            500
          );
        }

        // Generate temporary URLs for private images.
        const postersWithUrls = await Promise.all(
          (posters ?? []).map(async (poster) => {
            const { data, error } =
              await ctx.supabaseAdmin.storage
                .from(BUCKET_NAME)
                .createSignedUrl(poster.storage_path, SIGNED_URL_EXPIRY);

            if (error) {
              console.error("Signed URL error:", poster.id, error);
              throw new Error("Could not generate poster image URL.");
            }

            return {
              id: poster.id,
              storagePath: poster.storage_path,
              theme: poster.theme,
              imageUrl: data.signedUrl,
            };
          })
        );

        return jsonResponse({
          released: true,
          publicRelease: new Date(MIDNIGHT_IST).toISOString(),
          posters: postersWithUrls,
        });

      } catch (error) {
        console.error("Unexpected retrieval error:", error);
        return jsonResponse(
          { message: "Something went wrong while retrieving posters." },
          500
        );
      }
    }
  ),
};
