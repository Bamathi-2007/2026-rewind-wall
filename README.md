# 2026 Rewind Wall

A React, TypeScript and Vite site for sharing 2026 memory posters. Images stay in the private `rewind-posters` Supabase Storage bucket. The browser uses a Supabase publishable key; poster uploads, database writes and signed image URL creation run in Supabase Edge Functions.

## Local setup

1. Install Node.js 22 or newer and run `npm install`.
2. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the Supabase project URL and publishable (or legacy anon) key.
3. Run `npm run dev`.

The development server shows an **Event preview** selector in the page header area. Use it to preview each event phase, or return to **Live event clock**. Simulated upload-open displays a disabled form; the simulator only changes local presentation and is omitted from production builds.

Never put a Supabase service-role key in a `VITE_` variable or frontend file. Edge Functions receive privileged access through Supabase's server-side runtime.

## Event schedule

All times are interpreted as India Standard Time (UTC+05:30). The browser schedule is centralized in `src/services/EventTimeline.ts`; the Edge Functions enforce the upload cutoff and wall lock independently.

| IST time | Behaviour |
| --- | --- |
| Before Dec 31, 2026, 10:00 PM | Upload form and public wall are available |
| Dec 31, 2026, 10:00–11:00 PM | Upload form is removed; wall remains public |
| Dec 31, 2026, 11:00 PM–Jan 1, 2027, 12:00 AM | Countdown and glass lock; poster listing is withheld by the server |
| From Jan 1, 2027, 12:00 AM | Wall is public again; a running page shows a brief celebration |

Keep the `event_config` row aligned with this schedule: `upload_deadline` at Dec 31, 2026 10:00 PM IST, `upload_enabled` true before that deadline, and `public_release` / `celebration_time` at midnight. The upload function checks both this database setting and the fixed 10 PM IST cutoff. The listing function uses the fixed 11 PM to midnight IST lock window so an unrelated upload deadline cannot hide the wall early.

## Supabase setup and deployment

- Create the `posters` and `event_config` tables with the columns used by the functions (`storage_path`, `theme`, and the event configuration fields).
- Create a **private** `rewind-posters` bucket that permits JPEG, PNG and WebP and limits each file to 10 MB.
- Set the event configuration described above. Keep `upload_enabled` true until the deadline; the Edge Function closes uploads at the deadline regardless.
- Deploy both functions from the repository root after authenticating the Supabase CLI:

  ```sh
  npx supabase functions deploy upload-poster
  npx supabase functions deploy list-posters
  ```

- Confirm both deployed functions have JWT verification disabled as configured in `supabase/config.jsonc`; each function uses the publishable key and performs privileged actions server-side.
- In Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the deployment environments, then deploy the Vite app. `vercel.json` provides SPA fallback rewrites, security headers, and immutable font caching. The Supabase URL and publishable key are public client configuration, not secrets.

## Checks

```sh
npm run test:event
npm run lint
npm run build
```

The timeline tests cover upload-open, preparation, countdown, celebration, public-wall, and non-negative countdown values. Deployment checks still need to be completed against the hosted Supabase project: verify the database row, private bucket rules, and function behaviour around 10 PM, 11 PM and midnight IST.
