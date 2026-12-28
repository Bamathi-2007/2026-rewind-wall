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
  "Cache-Control": "no-store",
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
            .select("id, storage_path, thumbnail_path, theme")
            .eq("approval_status", "approved")
            .order("id", { ascending: true });

        if (postersError) {
          console.error("Poster retrieval error:", postersError);
          return jsonResponse(
            { message: "Could not retrieve posters." },
            500
          );
        }

        const rows = posters ?? [];
        if (rows.length === 0) {
          return jsonResponse({
            released: true,
            publicRelease: new Date(MIDNIGHT_IST).toISOString(),
            posters: [],
          });
        }

        // Batch-generate signed URLs in a single Storage API request.
        const allPaths: string[] = [];
        for (const poster of rows) {
          allPaths.push(poster.storage_path);
          if (poster.thumbnail_path) {
            allPaths.push(poster.thumbnail_path);
          }
        }

        const { data: signedEntries, error: signedError } =
          await ctx.supabaseAdmin.storage
            .from(BUCKET_NAME)
            .createSignedUrls(allPaths, SIGNED_URL_EXPIRY);

        if (signedError || !signedEntries) {
          console.error("Batch signed URL error:", signedError);
          return jsonResponse(
            { message: "Could not generate poster image URLs." },
            500
          );
        }

        const urlByPath = new Map<string, string>();
        for (const entry of signedEntries) {
          if (entry.path && entry.signedUrl && !entry.error) {
            urlByPath.set(entry.path, entry.signedUrl);
          }
        }

        const postersWithUrls = rows.map((poster) => {
          const imageUrl = urlByPath.get(poster.storage_path);
          if (!imageUrl) {
            throw new Error(`Missing signed URL for poster ${poster.id}`);
          }
          const thumbnailUrl = (poster.thumbnail_path && urlByPath.get(poster.thumbnail_path)) || imageUrl;

          return {
            id: poster.id,
            storagePath: poster.storage_path,
            theme: poster.theme,
            imageUrl,
            thumbnailUrl,
          };
        });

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
