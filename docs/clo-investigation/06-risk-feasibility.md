# 06 · Risk & Feasibility Assessment

## Device reality check (VERIFIED specs vs CLO minimums)
| | Redmi Note 10 Pro | CLO3D minimum | Verdict |
|---|---|---|---|
| RAM | 6/8 GB (OS+apps resident) | 16 GB (64 GB recommended) | ✗ |
| GPU | Adreno 618 (mobile, shared memory) | Discrete, Vulkan 1.3+/OpenGL 1.6+, 12 GB VRAM recommended | ✗ |
| CPU | Kryo 470 (phone) | Ryzen 3000/Core 8th-gen + AVX2 | ✗ (no AVX2/V-Ray path) |
| OS | Android 13 max | Windows 11 / macOS Apple Silicon | ✗ |
| Display/input | 6.67″ touch | FHD+ 3-button mouse | △ (touch only) |
| Storage | 64–256 GB UFS 2.2 | 10–20 GB SSD | ✓ |

Conclusion: CLO3D itself cannot run; a *reduced* web preview can. Anyone promising a
“full CLO clone for Android” on this hardware is misrepresenting one of the two columns.

## Component cost classification
| Component | Class | Hidden costs / limits |
|---|---|---|
| FashionIQ PWA + Fitting Room (shipped) | LOCAL · FREE | Bundle growth hurts older phones — keep 3D lazy |
| three.js / FreeSewing / MediaPipe | LOCAL · FREE (MIT/Apache-2.0) | Model downloads ≈10 MB (pose); licence notices must ship |
| Supabase (FashionIQ) | CLOUD · FREE tier | Pauses after inactivity; 500 MB DB / 1 GB storage class limits; built-in email 2/hr — same constraints already logged in PROJECT-PLAN |
| PatternDraft Supabase | CLOUD · FREE tier, currently INACTIVE | Paused projects must be restored (user action); DB password rotation pending per Linear |
| Cloudflare Pages hosting | CLOUD · FREE tier | Bandwidth/build limits fine for static PWA |
| Vercel (PatternDraft/Aldrich claims) | CLOUD · FREE tier | **Hobby = non-commercial** per existing plan analysis; connector token currently lacks scope (doc 09) |
| CLO3D for sign-off | PAID (US$450/yr Individual) or 14-day trial | Machine time + training; budget only when a garment's value justifies it |
| Blender / Seamly2D / Valentina | SELF-HOSTED (desktop) · FREE | GPL conditions if redistributed; Valentina new binaries are subscription (source stays GPL) |
| Social publishing APIs | FREE tier, gated | App review time is the real cost; quotas in doc 08 |
| Play Store release | PAID (one-time US$25 dev account) | Avoided by PWA/sideload (your west-apk-studio path) |

## Risk register (top risks)
| # | Risk | L×I | Mitigation / alternative |
|---|---|---|---|
| R1 | **Three pattern engines diverge** (FashionIQ blocks vs PatternDraft vs Aldrich) and none is production-true | High×High | Phase-0 canonical-engine decision; FashionIQ blocks explicitly “preview-grade” until then |
| R2 | **Drape heuristic mistaken for simulation** → wrong pattern cut, wasted fabric | Med×High | Labelling in UI/exports/tests; verdict language (“estimate”); toile gate before production (existing sample workflow) |
| R3 | **Licence contamination**: GPL desktop code embedded in phone app, research-only models (SMPL), mirror weights (FashionCLIP lineage flagged in ATL-26), IDM-VTON doubt | Med×High | MIT/Apache components only in-app; desktop GPL tools stay desktop; licence check per asset/model before commercial claims |
| R4 | Free-tier cliffs: Supabase pause/email limits, Vercel non-commercial, API quotas, Pexels key pause | High×Med | Hosting on Cloudflare; own export/backup routine (already T-13.3); quota-aware design (doc 08); never single-thread the business on one free tier |
| R5 | GLB avatar provenance/rights unclear (Drive files, 1980 timestamps on some) | Med×Med | Confirm authorship/licence before shipping in-product; keep customer-upload path so each business owns its avatars |
| R6 | Thermal/battery: WebGL + pose on Adreno 618 throttles mid-fitting | Med×Med | Canvas2D default; 3D lazy + capped DPR/FPS; pose on-demand per photo, not live video |
| R7 | DXF dialect surprises at the factory (AAMA vs ASTM layers/notches, sew-line layer) | Med×High | Calibration-square test import into CLO + factory CAD on a real style before range commitment (Phase 5 acceptance) |
| R8 | POPIA/privacy: body photos + measurements are sensitive personal info | Med×High | On-device pose; explicit consent; photos stored only as signed, business-scoped objects; POPIA checklist already tracked (T-04.1) |

## The three biggest obstacles
1. **Physics gap.** True sewn-cloth simulation is the product CLO actually sells; it is
   decades of solver + fabric-data work and needs a desktop GPU. No free API removes this.
2. **Engine sprawl in your own estate.** PatternDraft (paused DB, undeployed API, skeleton
   Flutter), Aldrich (claimed-complete, unverified live state/source location), ATELIER
   (paid-provider wrapper), FashionIQ (this repo). Consolidation — not new features — is
   the critical path.
3. **Free-tier ceilings.** Compute, storage, email and social quotas all cap out exactly
   when the product succeeds. The architecture must degrade gracefully (offline-first,
   own backups, exportable data) rather than assume unlimited free anything.

## Feasibility verdict
- Phone block/preview/export layer: **FEASIBLE now, R0** (shipped).
- GLB 3D orbit over your avatars: **FEASIBLE** (files already phone-sized).
- Photo-assisted measurements: **FEASIBLE with confidence gates** (spike in Phase 4).
- CLO-fidelity simulation/render on the Redmi: **NOT FEASIBLE** — keep on desktop.
