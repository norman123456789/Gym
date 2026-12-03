# Gym Log

Installable gym tracker: per-set weight and reps, notes on how you felt, last-time lookup, personal bests, and friends who can see each other's stats.

Static site (no build step). Accounts, workouts and friends live in Supabase; the app also keeps a local copy so it opens offline.

## Setup
1. Create a free project at supabase.com.
2. SQL Editor > New query > paste all of `schema.sql` > Run.
3. Authentication > Sign In / Providers > Email: keep Email enabled, turn **Confirm email** off, set minimum password length to 8.
4. Authentication > URL Configuration: set Site URL to your hosted address (e.g. https://yourname.pages.dev).
5. Project Settings > API: copy the Project URL and the `anon` public key into `config.js`. Never use the `service_role` key.
6. Push to GitHub; Cloudflare Pages redeploys.

Without step 5 the app still works, phone-only.

Already ran an older `schema.sql`? Run just the last block ("Weekly training plan") to add the `plans` table. Until you do, plans are saved on the phone only.

## Notes
- Emails are not verified and there is no password reset. Add custom SMTP and turn confirmation back on before a public release.
- Bump `CACHE` in `sw.js` whenever you change any file so phones pick up the update.
