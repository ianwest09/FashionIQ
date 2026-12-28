# FASHION IQ

An operating system for independent fashion businesses: business foundation, products and tech packs,
costing, purchasing, production and QC, customers and sales, garment passports, documents, academy and
an assistant, and a Fitting Room (pattern blocks, ease checks and drape previews — see `docs/clo-investigation/`).

## Run

    npm install
    npm run dev        # http://localhost:5173
    npm run build      # static site in dist/ (any static host; routes use #/)
    # Fitting Room prototype without logging in: open http://localhost:5173/#/fitting-demo

The Supabase URL and publishable key have built-in defaults; see `.env.example` to override them.

## Test

    npm test           # money calculations and row-level security on an in-process Postgres
    npm run test:e2e   # mobile browser walkthrough against a local Supabase stand-in

The browser test needs the Chromium system libraries. If launch fails with `libnspr4.so`, extract
`node_modules/@sparticuz/chromium/bin/al2023.tar.br` and add its `lib/` to `LD_LIBRARY_PATH`.
The stand-in is not Supabase: sign-up email, real Storage and the edge function need a live check.

## Supabase (project `qdmktidktzrcgfbesmnq`)

- `supabase/migrations/20261223013843_srs_alignment.sql` is also applied. Gaps against the SRS are listed in
  `docs/SRS-status.md`.
- `supabase/migrations/20261223015019_multi_role.sql` (several roles per person, Sales restriction) is applied.
- `supabase/migrations/20261223022950_settings_documents.sql` (settings, numbering, Sales price restriction, pricing
  defaults) is applied.
- `supabase/migrations/20261223012612_fashioniq_v2.sql` is applied. It moved the earlier, empty v1
  tables into the `legacy_v1` schema. The v1 migration (`20261223005606`) is in the database history but
  not in this repository, so reconcile that before using `supabase db push`.
- `supabase/functions/assistant` is deployed. To turn on AI answers, set the secrets `AI_BASE_URL`,
  `AI_API_KEY` and `AI_MODEL` (any OpenAI-compatible endpoint). Without them the app uses fixed rule checks.
  Business records in the question context are sent to that provider.

## Before real users

- Auth **Site URL** and redirect allow list must contain the deployed address (currently `localhost:3000`).
- Configure custom SMTP. Supabase's built-in sender is heavily rate limited and meant for testing.

## Hosting (Cloudflare Pages)

Connect this repository under Workers & Pages → Create application → Pages → Import an existing Git repository.
Framework preset `React (Vite)`, build command `npm run build`, output directory `dist`. `.node-version` sets Node 22.
No environment variables are needed: the Supabase address and publishable key have defaults in `src/lib/supabase.ts`.
After the first deployment, set the Supabase Auth site URL and redirect list to the Pages address.
