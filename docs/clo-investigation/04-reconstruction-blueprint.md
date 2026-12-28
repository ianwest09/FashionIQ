# 04 · Reconstruction Blueprint — replicate / simplify / improve / replace / exclude

## A. REPLICATE (the irreducible core)
1. **Measurement → parametric block redraw.** Change a body measurement, every piece
   updates. (FreeSewing/Seamly2D prove the model; our TS blocks are the shipped seed.)
2. **Ease as a first-class decision.** Finished vs body circumference, per garment zone,
   with a plain-language verdict. This is where most sample rounds are wasted.
3. **Avatar-anchored preview.** Garment judged on a body (front now; your GLB avatars in 3D next),
   never as floating rectangles.
4. **Fabric as parameters, not pictures.** Stretch %, stiffness class, colour/print —
   enough to change the preview and the advice.
5. **Production exchange.** SVG (view/print) + DXF-AAMA/ASTM (CAD/CLO) + JSON spec
   (machine-readable record) + PNG (client share). Standards in, proprietary formats out.
6. **Versioned record linked to product/tech pack.** A fitting decision must survive in
   the garment's passport — FashionIQ's existing versions/BOM/costing are the anchor.

## B. SIMPLIFY (same value, less machinery)
- One front-view drape drawing instead of a 3D solver (Phase 1); wrinkle *amount* heuristic
  instead of cloth physics — clearly labelled, never called simulation.
- Three garment families (top, trouser, legging) instead of CLO's open drafting surface.
  Legging first-class because your CLO avatar suite + NOKT activewear focus is compression wear.
- Seam allowance as an indicative offset outline driven by one slider, not CLO's per-edge editor.
- Grading = recompute the block per size from the size's measurements (parametric), not a
  rule-table editor. Slower to author, trivial to run — right trade on a phone.

## C. IMPROVE (where the alternative beats the original)
- **Phone-native capture:** MediaPipe pose from a fitting photo → measurement prompts
  (CLO assumes you measured with a tape and typed numbers on a desktop).
- **Business-context fit:** ease verdict sits next to cost/BOM/version in the same app;
  CLO exports, FashionIQ decides. No CSV archaeology.
- **SA-market avatar presets:** your SA Male-28 datasheets as one-tap bodies.
- **Offline + sideload:** works in a CMT fitting room with bad signal; no licence server.
- **Photo→draft with human review** (PatternDraft): CLO drafts from numbers; you can
  draft from a garment photo and gate claims until a panel reviews.

## D. REPLACE (free/open alternatives)
| CLO capability | Replacement | Class |
|---|---|---|
| 2D drafting (desktop) | Seamly2D / Valentina (GPLv3, desktop); FreeSewing (MIT JS) for in-app blocks | FREE |
| Cloth simulation & render | CLO3D trial/licence *or* Blender cloth (desktop) for sign-off; phone preview is heuristic-only | FREE trial / PAID licence for CLO; Blender FREE (GPL) |
| Avatar library | Your Drive GLB/OBJ suite (already yours) + SMPL-licence caution (doc 08) | FREE (yours) |
| Fabric library | Poly Haven / ambientCG (CC0 textures) + your own Fabric-Kit-style measurements table (doc 08) | FREE |
| Nesting/marker | Deepnest (open-source nesting) on desktop; factory's marker otherwise | FREE (desktop) |
| Hosting/API backend | Supabase free + Cloudflare Pages free (existing choices) | FREE tier |

## E. EXCLUDE (deliberately, at this budget/device)
- CLO `.ZPRJ` project import/export and any proprietary-format reverse engineering.
- Real-time sewn-cloth solver on the phone; V-Ray-class rendering; animation/blend shapes.
- VR/AR try-on, multiplayer co-editing, plug-in SDK.
- Social auto-posting until platform app reviews are passed (doc 08).
- Any “AI fit score” presented as authoritative — the app may *estimate*, humans *decide*
  (existing FashionIQ rule for money, extended to fit).

## What “very similar” honestly means here
Daily loop parity for a small SA brand: measure → block → ease check → visual preview →
export → file to tech pack → cut a toile → record outcome. Missing vs CLO: true drape
physics, arbitrary drafting freedom, render beauty, animation. Those are desktop jobs;
the phone's job is catching bad decisions early and cheaply.
