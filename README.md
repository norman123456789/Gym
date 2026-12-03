# Gym Log

Installable gym tracker: per-set weight and reps, rest timer, notes on how you felt, last-time lookup, personal bests, weekly plan, progress charts, and friends who can see each other's stats.

Static site, no build step. Accounts, workouts and friends live in Supabase; the app keeps a local copy so it opens offline.

## Layout
- `index.html` shell, `css/app.css` design system
- `js/util.js` helpers and stats (volume, e1RM, PRs, streaks), `js/data.js` storage, sync and Supabase, `js/ui.js` shared components, `js/screens.js` every screen, `js/main.js` router
- `sw.js` offline cache. Bump `CACHE` whenever you change any file so phones pick up the update.

## Setup
1. Create a free project at supabase.com.
2. SQL Editor > New query > paste all of `schema.sql` > Run.
3. Authentication > SMTP Settings: add a custom SMTP provider (Supabase's built-in sender only emails your own team members, so friends never get their code). Gmail with an app password works.
4. Authentication > Email Templates: in both "Confirm signup" and "Magic Link", put `Your code: {{ .Token }}` in the body and save.
5. Authentication > URL Configuration: set Site URL to your hosted address (e.g. https://yourname.pages.dev).
6. Project Settings > API: copy the Project URL and the publishable key into `config.js`. Never use the secret / `service_role` key.
7. Push to GitHub. Cloudflare Pages: build command none, output directory `/`.

Without step 6 the app still works, phone-only.

## Data
Entries are `{id, ts, exercise, sets:[{w,r}], notes}`. Older entries stored as `weight/reps/sets` numbers are still read correctly. Me > Export backup downloads everything as JSON.
