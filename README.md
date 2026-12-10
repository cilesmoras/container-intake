# Container Intake

Shared web app for encoding a container's costing Excel into the POS: several people search
by tape number, claim an item, copy computed prices into the POS, and record the item code.
See `SPEC.md` for the decisions behind it.

## Run locally
1. `npm install`
2. Fill `.env.local`:
   - `SUPABASE_URL` — project URL
   - `SUPABASE_SECRET_KEY` — Supabase → Project Settings → API Keys → Secret key (`sb_secret_…`). Server-only.
   - `SESSION_SECRET` — any random 32+ char string (`openssl rand -hex 32`)
3. `npm run dev` → http://localhost:3000. The first visitor creates the admin account.

Database schema: `supabase/migrations/0001_init.sql`.

## Tests
`npx vitest run` — pricing/rounding, Excel parsing against `data/BESTWAY FINAL INVOICE 2.xls`, search.

## Deploy (Vercel, free)
Import the repo, set the same three env vars, deploy. Encoders use Chrome/Edge on Windows;
the **Pop out** button opens an always-on-top mini window (Document Picture-in-Picture).
