# CLO3D Investigation — index & verdict

Subject: [CLO3D](https://www.clo3d.com/en) (desktop 3D fashion design).
Objective: a very similar capability on Android, on a **Redmi Note 10 Pro**, preferably free.
Date: 28 December 2026. Evidence classes used throughout: **VERIFIED** (direct source) ·
**OBSERVED** (seen in this repo/accounts) · **INFERRED** (plausible from evidence) ·
**HYPOTHETICAL** (needs a test) · **UNKNOWN**.

## One-paragraph verdict

A 1:1 CLO3D clone on the Redmi Note 10 Pro is **not feasible** — CLO3D requires a desktop
OS, 16 GB RAM minimum (64 GB recommended) and delivers its simulation/rendering on a
discrete GPU [docs 01/06]. What **is** feasible, free, and already 70% present in your own
accounts is a **phone-first fitting-room layer**: parametric 2D blocks on the phone
(Aldrich engine + PatternDraft AI already exist in your Linear/Drive/Supabase history),
a lightweight drape preview, your own 0.5 MB GLB avatars for a 3D orbit view, and
production-grade simulation left to a desktop (CLO3D trial / Blender) or those engines.
FashionIQ (this repo) becomes the operating system that ties product → pattern →
fitting → tech pack → costing together. A working first slice of that layer is built
in this branch: **FashionIQ → Fitting Room** (public demo at `#/fitting-demo`).

## Documents

| # | Document | Question it answers |
|---|---|---|
| 01 | [Executive Investigation Report](01-executive-report.md) | What is CLO3D, what makes it work, should we clone it? |
| 02 | [System Deconstruction Specification](02-system-deconstruction.md) | Every component, workflow and data flow, evidenced |
| 03 | [Technical Architecture Specification](03-architecture.md) | The proposed Android-first alternative |
| 04 | [Reconstruction Blueprint](04-reconstruction-blueprint.md) | Replicate / simplify / improve / replace / exclude |
| 05 | [Development Roadmap](05-roadmap.md) | Phased tasks, dependencies, acceptance criteria |
| 06 | [Risk & Feasibility Assessment](06-risk-feasibility.md) | Honest costing, hardware limits, top-3 blockers |
| 07 | [Opportunity & Improvement Report](07-opportunities.md) | Where the alternative can beat CLO3D for your market |
| 08 | [Free APIs & Connectors Catalogue](08-free-apis.md) | Every free web/social/3D API worth using — and the traps |
| 09 | [Connector Audit](09-connector-audit.md) | What was actually found in Linear, Supabase, Drive, Notion, Figma, Vercel… |
| 10 | [Engine Decision](10-engine-decision.md) | Canonical engine chosen: PatternDraft AI (Aldrich = reference library) — owner approvals of 28 Dec and their outcomes |

## The short list (do these first)

1. **Canonical engine decided 28 Dec (doc 10): PatternDraft AI** — its code survives as a git bundle in
   Drive (`patterndraft-full-history-2026-11-17.bundle`, 828 KB); the Aldrich CAD engine
   (closest to CLO3D on paper, source not located) becomes the menswear block/check-figure
   reference library to port from. Restore of its paused Supabase project needs the owner
   dashboard click (connector restore was denied 403). **[Owner action]**
2. **Adopt your GLB avatars** — six Male-28 avatars (SA/Caucasian × Lean/Average/Athletic,
   509–636 KB each) already sit in Drive/`CLO3D_Male_Fit_Avatars_Master/3D_Models_GLB`.
   They are phone-sized. Phase 2 of the roadmap puts them in Supabase Storage behind the
   existing `business-files` policies and renders them with lazy-loaded three.js.
3. **Keep CLO3D where it belongs** — desktop fabrication sign-off (14-day trial exists;
   Individual is US$50/mo or US$450/yr VERIFIED). Exchange via DXF-AAMA/ASTM + OBJ/glTF,
   which CLO supports; never via its proprietary project format.
4. **Do not budget on “free” social APIs without reading doc 08** — Instagram/TikTok/
   Pinterest all gate publishing behind app review; Bluesky + YouTube are the genuinely
   free, usable starting points; X free tier is effectively read-crippled.
