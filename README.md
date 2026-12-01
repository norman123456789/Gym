# Gym Log

A simple, installable gym tracker. Log exercises with per-set weight and reps, add notes on how you felt, and look back at last time when you pick the exercise again. Data is stored on the device (localStorage) with JSON export/import for backups.

## Use on iPhone
Open the hosted link in Safari, tap Share, then Add to Home Screen.

## Deploy (Cloudflare Pages)
Static site, no build step. Build command: none. Output directory: `/`.

## Updating
Bump `CACHE` in `sw.js` whenever you change any file, so phones pick up the new version.
