# 02 · System Deconstruction Specification — CLO3D

Evidence tags per finding. Internal solver details are **INFERRED** from behaviour/docs —
CLO's cloth engine source is proprietary [UNKNOWN].

## 1. User interface
- Twin-window paradigm: **2D pattern window** (draft, grade, lay out for plotter/print) ↔
  **3D window** (avatar, sewn garment, camera, render) with synchronised selection [VERIFIED features].
- Property Editor drives everything (fabric physical properties, avatar skin offset/friction,
  sewing/thread, trims) [OBSERVED via your own Drive avatar README: skin offset 1.0–1.2 mm,
  static friction 0.5 for compression wear].
- 2026.1 adds single-window Pattern Information + per-pattern revision history, 2D grading
  review across sizes, camera import/export across FBX↔glTF [VERIFIED].
- Input assumption: 3-button mouse is a stated requirement; touch is not a design target [VERIFIED sysreq].
- UX lesson for Android: CLO's density is a desktop superpower and a phone impossibility.
  Our alternative must invert it: few controls, one thing on screen (doc 03).

## 2. Application logic (the core loop)
```
measurements/avatar ─► 2D pieces (draft or DXF import, grading rules)
        │                     │ sew/thread definitions, seam allowance, notches, grain
        ▼                     ▼
   fabric physical properties (weight/stretch/bend/shear/friction)
        │                     │
        └──── cloth solver ───┘  drape on avatar, collision with body/self
                      │
        fit evaluation (pressure/tension shown in renders), iterate pattern
                      │
        grading × sizes ─► nesting/print layout ─► DXF/plotter/PDF + tech pack data
```
- Drafting is parametric: change a measurement, the block redraws; grading scales by rules,
  not by copying shapes [INFERRED from Pattern Drafter + grading features].
- Sewing is topological: pieces declare which edges stitch to which, with thread/thread
  properties; simulation starts from a flattened arrangement posed around the avatar [INFERRED].
- Fit judgement is visual + quantitative (tension maps in render) rather than a pass/fail
  number [OBSERVED in product material].

## 3. Backend architecture
- **Local-first desktop app.** No account/server dependency for core simulation [VERIFIED:
  “locally installed… desktop software rather than a hosted SaaS application”].
- Internet required (licensing/updates/library); VM/VDI/cloud installs may run but are
  unsupported [VERIFIED]. Plug-in API/SDK (Windows/macOS) replaces the Library window with
  custom data sources [VERIFIED] — the main sanctioned extension point.
- Companion products (CLO-SET etc.) are separate; do not confuse them with the desktop app.

## 4. Data architecture
- Proprietary project format (work-in-progress garment state) [UNKNOWN internals]; interchange
  is via standards: **DXF-AAMA / DXF-ASTM** for patterns, **OBJ/FBX/LXO/Alembic/glTF** for 3D,
  PDF/plotter for print layout [VERIFIED].
- Material library + Fabric Kit measurements are first-class data: physical parameters per fabric.
- 2026.1 preserves UV/material info when importing OBJ as a garment [VERIFIED] — evidence the
  pipeline treats mesh↔pattern mapping as data, not decoration.

## 5. Technology stack (inferred from requirements)
- Native C++-class application; Vulkan 1.3+ (2026.2+, was OpenGL) graphics/compute;
  CUDA for NVIDIA GPU simulation/render historically; V-Ray renderer (AVX2 required);
  Apple Silicon Metal path (2025.0 render / 2026.1 simulation) [VERIFIED sysreq + features].
- Why it matters: every one of those choices assumes a discrete GPU, 16–64 GB RAM and a
  mains-powered CPU — the exact opposite of a Redmi Note 10 Pro.

## 6. Automation & intelligence
- Parametric Pattern Drafter (avatar measurements → blocks + detail modules) [VERIFIED 2026.1].
- Auto features: nesting optimisation, auto folding, grading review, batch render of graded
  sizes, multiple auto-save [VERIFIED]. No generative-AI core is claimed; intelligence =
  solver + parametrics. (Your PatternDraft AI direction — photo→draft with human review —
  is a genuine differentiator CLO does not headline; see doc 07.)

## 7. Commercial mechanisms
- Subscription tiers (doc 01); switching costs = pattern/fabric libraries, team workflows,
  training (~60 h ramp cited by reviewers), downstream DXF consumers.
- Moat = solver quality + fabric data + ecosystem (render plug-ins, training, community),
  not any single feature. All are expensive to replicate.

## 8. Operational dependencies
- Hardware floor (doc 01), licence server/internet, DXF consumers (Lectra/Gerber/Seamly exports),
  plotter/cutter periphery. Failure mode when GPU/driver mismatches: black 3D window or launch
  crash on integrated graphics [VERIFIED — support-adjacent reporting].

## Workflow trace (one garment, end to end)
1. Import DXF-AAMA pieces or draft from measurements; set seam allowance/notches/grain.
2. Assign fabrics (physical props) + trims; define sewing between edges.
3. Arrange pieces around sized avatar; run simulation; inspect tension/drape.
4. Edit pattern/fabric → re-simulate (seconds on desktop GPU).
5. Grade to size range; review all sizes; nest for marker; export DXF + print layout.
6. Render marketing images (V-Ray); carry material/trim costs to BOM/tech pack.
Steps 1–3 are the irreducible core; 4 is the loop that sells it; 5–6 are production plumbing
your FashionIQ already half-owns (versions, BOM, costing, documents).
