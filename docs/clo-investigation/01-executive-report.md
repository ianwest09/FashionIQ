# 01 · Executive Investigation Report — CLO3D

## What it is

CLO3D is desktop software for designing garments in 2D and simulating them in 3D on a
virtual avatar, in a single application: draft or import patterns, define fabric
properties, sew pieces together, simulate drape, evaluate fit, grade sizes, render.
It supports DXF-AAMA/ASTM exchange with production CAD, and OBJ/FBX/glTF import/export
for 3D pipelines, plus a Windows/macOS plug-in API/SDK [VERIFIED — CLO features page and
independent review summaries, Dec 2026]. Latest version 2026.1/2026.2 adds GPU simulation
on Apple Silicon, pattern revision history, grading review, new knit stitch types and a
move from OpenGL to Vulkan (2026.2) [VERIFIED — CLO support].

## Why it works / why people pay

- **The loop is the product.** Edit a 2D seam → garment re-drapes on the avatar in real
  time. No other single window in its class collapses sketch → pattern → fit → render
  that fast [OBSERVED from feature descriptions/demos].
- **Fabric is data, not a picture.** Physical properties (weight, stretch, stiffness,
  friction) drive the solver; CLO sells a Fabric Kit to measure your own cloth
  [VERIFIED]. This is the hard-won asset: decades of cloth-solver tuning + material library.
- **Production bridge.** DXF-AAMA/ASTM, grading, nesting/plotter and tech-pack/BOM outputs
  mean the 3D dream connects to a cutting room [VERIFIED]. Switching cost is the pattern
  library and muscle memory, not the file format.
- **Avatar system.** Parametric avatars from measurements, posing/IK, blend shapes
  [VERIFIED features list].

## Commercial facts [VERIFIED]

- Individual: **US$50/month or US$450/year**; Student US$25/$225 with verification;
  14-day trial (payment method required); Enterprise/Academic quote-based.
- System requirements (Dec 2026): Windows 11 24H2 or Apple-Silicon macOS; CPU with AVX2;
  **16 GB RAM minimum, 64 GB recommended; GPU with Vulkan 1.3+ (2026.2+) / OpenGL 1.6+
  earlier; 12 GB VRAM recommended for high-quality V-Ray**; SSD 10–20 GB; internet required.
  Unsupported: Linux, iOS, **Android**, Windows on ARM, virtualised/VDI setups (may run,
  not officially supported). V-Ray needs AVX2. One strong GPU beats two weak ones
  (no multi-GPU rendering).

## The target device changes the answer

Redmi Note 10 Pro: Snapdragon 732G (2×2.3 GHz + 6×1.8 GHz), **Adreno 618 GPU, 6 or 8 GB
RAM**, 6.67″ 1080×2400 120 Hz AMOLED, Android 11→13, 5 020 mAh [VERIFIED — GSMArena/Xiaomi
specs]. Against CLO's minimums that is: ~⅓ the RAM, a phone GPU vs discrete VRAM,
thermal limits CLO never designs for, and no Vulkan-1.3-class desktop driver story.
INFERRED conclusion: real-time, multi-layer, physically-based garment simulation at CLO
fidelity will not run acceptably on this device. A *reduced* simulation (single-layer
Verlet cloth, low-res mesh, capped FPS) is possible in a browser/WebGL — it just is not
production fit sign-off. Doc 06 quantifies this.

## What you already own (the plot twist) [OBSERVED — connector audit, doc 09]

- **PatternDraft AI** (Linear, 92.6%, “started”): Flutter Android + FastAPI + Supabase;
  48/48 backend tests, 14 tables/RLS, SVG/PDF/PNG/DXF exports with calibration gate —
  but Vercel had 0 deployments, the Flutter app was a skeleton, and its Supabase project
  is now **INACTIVE** (paused). Code survives in Drive as git bundles/zips.
- **Aldrich Menswear CAD Engine** (Linear, “completed”): 79 styles, grading Y/R sizes,
  DXF/SVG/A0+A4 PDF pipelines, claimed signed Android APK and Vercel deployment.
  Status in Linear is a claim, not independently re-verified this session [UNKNOWN live state].
- **CLO3D Male Fit Avatar Suite** (Drive): 6 avatars as GLB (509–636 KB) + OBJ/MTL,
  30-point measurement datasheets, lookbooks, offline 3D viewer HTML.
- **ATELIER pilot APK** (Linear ATL, Nov 2026): a 9.6 MB signed sideload APK (minSdk 26)
  wrapping a paid AI-generation provider; includes hard-won licence/spike notes
  (SegFormer-B0 quantized 4.4 MB fits; FashionCLIP 89 MB does not; IDM-VTON licence doubt).
- **FashionIQ** (this repo): the business OS — products (with a `clo3d_reference` text
  field only), versions/tech packs, costing, production, passports. No pattern/3D layer.

## Recommendation

Do not clone CLO3D. Build **Fitting Room** as FashionIQ's pattern/fit layer:
phone-native parametric blocks + honest drape preview now (shipped in this branch),
GLB-avatar 3D view next (Phase 2), MediaPipe measurement capture after (Phase 4),
and keep CLO3D/Blender/PatternDraft/Aldrich for production simulation. This gets ~80% of
the daily value (checks before cutting, client previews, tech-pack evidence) at R0,
on the phone you have. Full reasoning: docs 03–07.
