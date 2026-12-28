# 03 · Technical Architecture Specification — the Android-first alternative

Design rule: **the phone previews and records decisions; production simulation happens
where the compute is.** Working name: *Fitting Room* (FashionIQ module).

```mermaid
flowchart TB
  subgraph Phone["Redmi Note 10 Pro · FashionIQ PWA (installable, offline-capable)"]
    UI["React+TS screens<br/>Fitting Room · Products · Tech packs"]
    ENG["Pattern engine (pure TS)<br/>blocks · grading · ease · SA · SVG/DXF"]
    PREV["Drape preview (Canvas2D)<br/>heuristic — labelled as such"]
    GL["3D viewer (lazy three.js)<br/>user GLB avatars + garment shells"]
    POSE["MediaPipe Pose (Phase 4)<br/>on-device, photo → measurements"]
    DB_L["Local: localStorage/IndexedDB<br/>specs, avatars cache, queue"]
  end
  subgraph Cloud["Free-tier cloud"]
    SB["Supabase · FashionIQ project<br/>Postgres RLS · Auth · Storage (business-files)"]
    EF["Edge Functions<br/>AI proxy (existing) · DXF checks · render queue"]
    EXT["PatternDraft FastAPI (revived)<br/>photo→draft, human review"]
  end
  subgraph Desktop["Production sign-off (not on phone)"]
    CLO["CLO3D desktop (trial/licence)<br/>DXF-AAMA/ASTM + OBJ/glTF exchange"]
    ALD["Aldrich CAD engine<br/>79 styles · DXF/SVG/PDF · APK/Vercel"]
  end
  UI --> ENG --> PREV
  UI --> GL
  POSE --> ENG
  UI <--> DB_L
  DB_L <--> SB
  SB --> EF --> EXT
  ENG -. "SVG / DXF / JSON spec" .-> CLO
  ENG -. "same exports" .-> ALD
  EXT -. "draft SVG + spec" .-> ENG
```

## 5. Stack decisions (all FREE/LOCAL unless noted)

| Layer | Choice | Why | Cost class |
|---|---|---|---|
| App shell | Existing FashionIQ: React 19 + TypeScript + Vite, installable PWA (`manifest.webmanifest`, `sw.js` already in repo) | Already built, tested, phone-first; no new toolchain | LOCAL/FREE |
| Android wrap (optional) | Keep PWA; sideload APK later via your `west-apk-studio` GitHub-Actions builder, or Capacitor (MIT) if native APIs are needed | PWA avoids Play fees/policy; your Actions APK pipeline already exists | FREE |
| Pattern engine | Pure TS module (`src/lib/fitting.ts` — shipped this branch: blocks, ease, SA outline, SVG + minimal DXF writers). Evaluate **FreeSewing** (MIT, JS parametric patterns) for richer blocks; evaluate **Seamly2D/Valentina** (GPLv3 desktop) for desktop drafting — do not embed GPL code in the phone app | Testable on-device maths; licence-clean | LOCAL/FREE |
| Drape preview | Canvas 2D front-view figure + wrinkle-density heuristic (documented in code/tests) | Works in every mobile browser, no WebGL thermal/battery cost; honest labelling | LOCAL/FREE |
| 3D viewer (Phase 2) | three.js (MIT) lazy chunk + GLTFLoader; Draco/meshopt decompression; your Drive GLB avatars (0.5–0.6 MB). Babylon.js (Apache-2.0) is the credible alternative | glTF is the avatar currency you already have; lazy load keeps first-paint small on the Redmi | LOCAL/FREE |
| Pose capture (Phase 4) | MediaPipe Tasks Vision Pose Landmarker via `@mediapipe/tasks-vision` (Lite model ≈10 MB, Apache-2.0 samples) | On-device, private, designed for phones; photo→landmarks→measurement *prompts* (never silent auto-fit) | LOCAL/FREE |
| Backend | Existing Supabase project `qdmktidktzrcgfbesmnq` (ACTIVE_HEALTHY): Postgres move of specs, RLS per business, Storage `business-files` (10 MB/object cap in current migration) | Zero new infra; permissions already enforced in Postgres | FREE tier (limits in doc 06) |
| AI draft (revive) | PatternDraft FastAPI from your Drive git bundle, hosted where its deploy actually lands (Vercel was 0 deployments; re-verify) | Reuse > rebuild; human-review gate already designed | FREE tier |
| Hosting | Cloudflare Pages free (per existing PROJECT-PLAN analysis) — **not** Vercel Hobby for commercial use | Static Vite output matches current build | FREE tier |

## Database design (additive, Phase 3)

```
products (exists) ──< product_versions (exists)
                         │ 1─1 (new)
                    fitting_specs
                      id · business_id · product_id · version_id? 
                      garment · body JSONB · ease · stretch_pct · fabric
                      seam_allowance · colour · pattern_print
                      pieces JSONB (names/qty/size/grain) · summary JSONB
                      glb_avatar_key? · preview_png_key? · svg_key? · dxf_key?
                      source ('manual'|'photo'|'imported') · created_by · created_at
avatars (new, business-scoped or global seed)
                      id · label · storage_path · height_cm · kind ('SA'|'Caucasian'…)
                      measurements JSONB (30-point datasheet) · sha256
```
Rules: RLS mirrors existing memberships/roles (Sales must not see cost-bearing specs —
reuse the `version_summaries` pattern); specs are versioned snapshots, never mutated
after a tech pack references them; files live in `business-files/{bid}/fitting/…`.

## API design

| Endpoint | Kind | Notes |
|---|---|---|
| `fitting_specs` CRUD via PostgREST + RLS | internal | No custom API needed for v1 |
| `POST /functions/v1/fitting-check` | Supabase Edge Function | Validates a spec (ease ranges, missing measurements) server-side; returns findings — logic duplicated from TS lib, kept small |
| PatternDraft `/v1/generate`, `/v1/review/verdict` | existing FastAPI (revive) | Photo→draft → human verdict flips disclosure state (already designed/tested in that repo per Linear) |
| CLO3D exchange | files, not API | DXF-AAMA/ASTM out; OBJ/glTF avatars in. No CLO API embedding; no `.ZPRJ` parsing |

## Security / offline / scale
- AuthN/Z: existing Supabase email auth + Postgres RLS; **never** trust the client for prices (existing rule: AI never supplies authoritative figures — same for fit verdicts).
- Offline-first: PWA service worker caches app shell; specs queue in IndexedDB/localStorage and sync when online; GLB avatars cached after first load (your bundle is ~3.5 MB for all six — cache greedily).
- Storage hygiene: compress previews (existing image downscale pattern in Products), cap DXF/SVG sizes, signed URLs for private files.
- Evolution path: multi-size grading review grid → marker/nesting on desktop → (only if a real solver is ever justified) server-side Blender cloth renders queued from the phone.

## UI definition (phone-first, one decision per screen)
1. **Garment** — tabs (Top / Trouser / Legging) + fabric + colour/print + ease/stretch.
2. **Measure** — cm fields (thumb-sized), avatar preset picker (your 6 GLBs), “from photo” (Phase 4).
3. **Preview** — front drape canvas; verdict badge (compression/close/regular/relaxed) + ease + wrinkle estimate, with the honesty caption always visible.
4. **Pattern** — SVG pieces to scale, SA toggle, cut list; export SVG/DXF/JSON; PNG of preview.
5. **File** — attach snapshot to product/version; note the CLO3D reference string if present.
Navigation adds one item (“Fitting Room ◐”) to the existing shell — shipped in this branch, including a public `#/fitting-demo` route that needs no login (for client previews).
