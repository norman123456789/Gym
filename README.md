# Formly

Installable training and nutrition tracker: per-set weight and reps, rest timer, notes on how you felt, last-time lookup, personal bests, weekly plan, calorie/macro/water tracker, progress charts, and friends who can see each other's stats.

Static site, no build step. Accounts, workouts and friends live in Supabase; the app keeps a local copy so it opens offline.

## Layout
- `index.html` shell, `css/app.css` design system
- `js/util.js` helpers and stats (volume, e1RM, PRs, streaks), `js/data.js` storage, sync and Supabase, `js/ui.js` shared components, `js/screens.js` workout screens, `js/food.js` + `js/food-screens.js` nutrition (data layer and screens), `js/barcode.js` EAN/UPC decoder and product lookup, `js/scanner.js` camera scanner screen, `js/main.js` router
- `sw.js` offline cache. Bump `CACHE` whenever you change any file so phones pick up the update.

## Setup
1. Create a free project at supabase.com.
2. SQL Editor > New query > paste all of `schema.sql` > Run.
3. Authentication > Sign In / Providers > Email: keep Email enabled, turn **Confirm email** off, set minimum password length to 8.
4. Authentication > URL Configuration: set Site URL to your hosted address (e.g. https://yourname.pages.dev).
5. Project Settings > API: copy the Project URL and the publishable key into `config.js`. Never use the secret / `service_role` key.
6. Push to GitHub. Cloudflare Pages: build command none, output directory `/`.

Without step 5 the app still works, phone-only.

Emails are not verified and there is no password reset. Add custom SMTP and turn confirmation back on before a public release.

## Food
Food, water and calorie goals are private: friends can't see them. Tables `food_entries`, `nutrition_days`, `nutrition_prefs` are at the end of `schema.sql` (owner-only RLS). 

Barcode: Food > Add food > Scan barcode. It reads EAN/UPC codes with the phone's own detector where there is one, otherwise with the decoder in `js/barcode.js` (iPhone Safari has none). A scan looks in your own log first, then Open Food Facts (free, crowd-sourced, patchy for NZ products). Anything not found is entered once and saved against the barcode. Product data is from Open Food Facts contributors under the ODbL licence. There is also a photo fallback and typing the number.

## Data
Entries are `{id, ts, exercise, sets:[{w,r}], notes}`. Older entries stored as `weight/reps/sets` numbers are still read correctly. Me > Export backup downloads everything as JSON.
