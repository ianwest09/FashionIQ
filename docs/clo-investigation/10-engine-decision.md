# 10 · Engine Decision — which existing engine fits CLO3D best?

Owner questions answered 28 Dec 2026: (2) restore patterndraft-ai — **approved**;
(3) fix Figma/Vercel connectors — **approved**; (4) Drive GLB avatars may be used
in-product — **confirmed**. This doc answers (1) and records the outcome of (2)–(4).

## Two different questions, two answers

**“Which existing thing is most CLO3D-like today?” → Aldrich Menswear CAD Engine, on paper.**
CLO3D's core interchange value is textbook-grade 2D blocks + grading + DXF-AAMA/ASTM.
Aldrich claims exactly that: 79 menswear styles over 11 chapters, 14 sizes (Y88–Y104,
R88–R120) plus bespoke profiles, audited check figures, DXF/SVG/A0/A4-PDF pipelines
(Linear project `bf122e75`, milestones M1–M4 “done”). No other asset you own attempts
that breadth of production pattern drafting.

**“Which should be the canonical engine we build on?” → PatternDraft AI.**
Because a canonical engine must be *code you can verify, run and ship*, and today:
- PatternDraft's source provably exists: Drive holds `patterndraft-full-history-2026-11-17.bundle`
  (828 KB, a cloneable git bundle), a 527 KB build zip and the 83 KB build prompt.
  Aldrich's source was **not located** (no matching GitHub repo under `ianwest09`;
  `atelier_demo` is dated 2026-11-09 and predates it). You cannot build on a Linear claim.
- PatternDraft was designed phone-first (photo/spec → draft → human verdict → exports
  with calibration gate) with a real test suite (48/48 backend tests, `validation_runs`
  persisted, RLS on 14 tables — per its Linear project record). Aldrich's claimed APK/
  Vercel deployment and physical toile validation are **unverified** this session.
- PatternDraft's weakness is the mirror of Aldrich's strength: deterministic blocks only,
  categories hard-gated until proven, jumpsuit score is literature. That is fixable by
  *porting Aldrich's check figures/blocks for menswear categories* — once Aldrich source
  is found. The reverse (retrofitting phone-first review/validation onto Aldrich) is bigger surgery.

## Scoring (1–5, evidence-based; “claimed” capped at 3 where unverified)

| Criterion (weight) | Aldrich | PatternDraft AI | FashionIQ-native blocks |
|---|---|---|---|
| 2D pattern fidelity / blocks breadth | 5 claimed→3 | 3 | 1 |
| Grading (sizes from measurements) | 5 claimed→3 | 3 (XS–XXL + profiles designed) | 1 (recompute only) |
| DXF exchange toward CLO/CAD | 4 claimed→3 | 4 (export + calibration + watermark tests) | 1 (prototype ASCII DXF) |
| Avatar/measurement-driven fit | 4 claimed→3 | 4 (spec normalisation, category gates) | 2 (manual cm fields) |
| Phone-first experience | 3 claimed APK→2 | 4 (Flutter designed; skeleton only) | 5 (PWA shipped + tested here) |
| Verifiable code in hand today | 1 (not located) | 5 (Drive bundle) | 5 (this repo) |
| Validation & human-review loop | 2 claimed toile→2 | 5 (panelist verdict gates claims) | 2 (unit tests for maths) |
| **Weighted verdict** | Reference library | **Canonical engine** | UI/preview layer |

Weights favour verifiable code, phone-first fit and validation — the properties that
decide whether a small team ships. If the goal were “buy the closest CLO clone”, Aldrich
would win; the goal is an Android-first alternative that actually gets finished.

## Decision (recorded as D-13 in PROJECT-PLAN)
1. **Canonical pattern engine: PatternDraft AI** — restore from the Drive git bundle,
   revive its FastAPI + Supabase `patterndraft-ai` project, keep its human-review gate.
2. **Aldrich = reference/block library.** Locate its source (ask: which machine/repo holds
   the signed APK build? Is `patterndrafter.vercel.app` still live?). Port menswear blocks
   and check figures into PatternDraft categories, category by category, behind the same
   validation gate. Do not run two production engines.
3. **FashionIQ Fitting Room = presentation + business-record layer.** It consumes engine
   output (specs, SVG/DXF, preview PNG), shows ease verdicts, and files decisions to the
   product/tech pack. It must never claim production patterns from its heuristic blocks.
4. **CLO3D stays desktop sign-off** via DXF-AAMA/ASTM + glTF exchange (trial first).

## Outcomes of approvals (2)–(4), attempted 28 Dec 2026
| # | Action | Result | Next step (whose) |
|---|---|---|---|
| 2 | Restore Supabase `patterndraft-ai` (`ktun…`, INACTIVE) via connector | ❌ **403 denied** by Supabase connector, despite org listing showing ianwest09 as **Owner** of “Ian West Studio” (`mlibicvvaeypwjqpfqsp`). Read calls (`get_project`) still work; project remains INACTIVE | **Owner (2 min):** supabase.com/dashboard → project list → `patterndraft-ai` → **Restore project**. Then tell us “restored” and we verify tables/migrations read-only |
| 3a | Figma reconnect | ❌ Still “Invalid scope” for team `1146006419052593890` after your yes — the reconnect did not take effect in this session | **Owner:** in Arena app settings, disconnect Figma, reconnect, re-grant file/team scopes; then say “retry Figma” |
| 3b | Vercel token | ◐ Auth now works (`get_authenticated_user` → ianwest09@gmail.com, default team `team_c6FagfR7JAE7fv0sCi4dGiXc`, `limited: true`), but `list_projects`/`list_deployments` still denied | **Owner:** Vercel → Settings → Tokens: check the Arena token's scopes (needs project/deployment read) or reconnect Vercel in Arena granting those scopes |
| 4 | GLB avatar rights | ✅ **Confirmed by owner** — Phase 2 (IAN-95) is unblocked on rights; remaining work is file transfer (upload the 6 GLBs to Supabase Storage) + lazy three.js viewer | Developer: implement viewer accepting signed Storage URLs; owner uploads files or confirms a Drive→Storage transfer method |

Nothing above was silently “fixed”: no second restore attempt will be made against a
403, and Figma/Vercel will not be retried until you confirm the reconnect/token change.
