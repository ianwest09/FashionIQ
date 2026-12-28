# 05 · Development Roadmap — Fitting Room for FashionIQ

Effort is sized for one developer + phone testing. “Acceptance” must be demonstrable on
the Redmi Note 10 Pro (or its exact browser profile) before the next phase depends on it.

## Phase 0 — Decisions & asset recovery (days, R0) · IN PROGRESS this branch
- [x] Investigation docs 01–09; connector audit; free-API catalogue.
- [ ] **Decide the pattern-engine home:** restore PatternDraft from Drive bundle
  (`patterndraft-full-history-2026-11-17.bundle` → `git clone <bundle>`) vs Aldrich repo
  (locate source; Linear claims APK/Vercel live) vs FashionIQ-native blocks only.
  *Acceptance: ONE engine named canonical; the other two marked reference-only.*
- [ ] Confirm rights to reuse the Drive GLB avatars inside FashionIQ, and their licence/provenance.
- [ ] Reset the PatternDraft DB password flagged in Linear (“appeared in build logs”) if that project is revived.
- Risks: three half-built engines (FashionIQ blocks shipped here, PatternDraft, Aldrich)
  diverging. Mitigation: this phase's decision, recorded in PROJECT-PLAN decision register.

## Phase 1 — Fitting Room MVP in FashionIQ ✅ shipped in this branch (verify on device)
- Parametric blocks (top/trouser/legging), ease/stretch, fabric classes; SVG pieces with
  SA outline + grain; Canvas drape preview with documented wrinkle heuristic; exports
  SVG/DXF(prototype)/JSON/PNG; save spec per product in localStorage; public `#/fitting-demo`.
- *Acceptance:* `npm test` green incl. `tests/fitting.test.ts` (16/16 at ship) · `npm run build`
  green · on Redmi: open demo, change hip 98→110, legging preview + SVG + JSON update with
  no reload; airplane-mode reload still works (PWA shell).
- *Known limits to state to users:* DXF is minimal ASCII — verify in CAD/CLO before cutting;
  preview is front-view only; no sewing simulation.

## Phase 2 — Real 3D avatar view (1–2 weeks)
- Upload the 6 Drive GLBs (+30-point datasheets) to Supabase Storage (`business-files`,
  `fitting/avatars/…`, signed URLs); lazy-load three.js GLTFLoader chunk; orbit/pinch UI;
  parametric garment shells (torso tube / leg tubes sized from finished measurements)
  draped over the selected avatar; screenshot export.
- *Acceptance:* cold load on Redmi 4G < ~6 s to first orbit; sustained 30 fps orbit for
  2 min without thermal shutdown; avatar switch (SA Athletic ↔ Caucasian Lean) visibly
  changes shell fit; bundle: three.js only in the lazy chunk (main bundle unchanged).
- *Risks:* GLB provenance/licence; Adreno 618 shader compile jank → cap pixel ratio at 2,
  prefer meshopt/Draco only if file size demands (0.5 MB needs neither).

## Phase 3 — Sync to Supabase & tech-pack integration (1 week)
- `fitting_specs` + `avatars` tables (doc 03), RLS by membership/role, spec snapshot on
  product version approval; preview PNG + SVG stored; ProductDetail “Fitting” tab shows
  history + verdicts; Sales role sees garment summary, never cost-linked detail.
- *Acceptance:* two businesses cannot read each other's specs (RLS test like `tests/rls.test.ts`);
  spec survives app reinstall (server-side); offline queue drains on reconnect.
- *Depends on:* Phase 0 engine decision (import PatternDraft drafts as `source='photo'`).

## Phase 4 — Photo measurement capture (2–3 weeks, spike first)
- MediaPipe Pose Landmarker (lazy, ≈10 MB Lite model, on-device) on a fitting photo:
  landmarks → *suggested* chest/waist/hip/thigh/inseam with per-landmark confidence;
  user confirms/edits every number (tape still wins). Privacy: photo never leaves device
  unless the user explicitly saves evidence.
- *Acceptance:* on 5 test photos, hip/waist suggestions within ±3 cm of tape for ≥4/5 when
  landmarks are confident, and “insufficient confidence” shown otherwise — never a silent number.
- *Risks:* loose clothing occludes landmarks; front-only photo can't give depth — mitigate
  with height calibration + side-photo optional step.

## Phase 5 — Production bridge hardening (ongoing, desktop-assisted)
- DXF-AAMA layer-correct export validated by importing into CLO3D trial + one CAD consumer;
  grading review grid (all sizes at once, like CLO 2026.1); marker/nesting via Deepnest on
  desktop; optional render-queue (Blender headless on a desktop the user owns).
- *Acceptance:* one real garment travels phone → DXF → CLO3D/CAD → back with scale verified
  by a 100 mm calibration square; cost of that loop documented in Rands and hours.

## Phase 6 — Social/web layer (only with app reviews passed — doc 08)
- Bluesky + YouTube trend listening into `research_notes`; Instagram/Pinterest/TikTok
  publishing behind a Supabase Edge Function holding tokens (never in the PWA bundle);
  Pexels/Unsplash imagery with attribution, cached to Storage.
- *Acceptance:* every published post traceable to a product/spec; quota dashboards visible;
  feature flags off by default.

## Testing strategy (all phases)
Unit (pure TS pattern maths — extend `tests/fitting.test.ts`) · RLS/DB (`tests/rls.test.ts`
pattern) · phone-browser e2e (`tests/e2e.ts` pattern) · **manual Redmi pass per phase**
(the existing PROJECT-PLAN already tracks T-12.2 real-device acceptance; FIT phases join it).
