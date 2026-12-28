# 08 · Free APIs & Connectors Catalogue (web · social · 3D)

Rule applied: **FREE = no direct cost under stated conditions**, with the condition written
down. Anything needing app review, a sales call, or “contact us” is flagged — your time is
a cost too. All limits VERIFIED Dec 2026 unless tagged otherwise. Catalogue IDs (A1…) are
stable references for Linear issues/docs.

## A. Social listening & publishing
| ID | API | Use for FashionIQ | Auth / gate | Free limits (VERIFIED) | Risk |
|---|---|---|---|---|---|
| A1 | **Bluesky / AT Protocol** `public.api.bsky.app` | Trend listening (fashion hashtags, competitor posts), brand presence | Public reads: **no auth**. Posts need account/app-password on user's PDS | PDS: 3 000 req/5 min per IP overall; 5 000 pts/hr record ops. Public AppView “generous”, unpublished numbers | Low. Best free starting point |
| A2 | **YouTube Data API v3** | Trend search, own-channel publishing, competitor channel audits (you already audited @thenewblack-ai manually in ATL-27) | Google Cloud API key | 10 000 units/day pooled + **100 search.list/day + 100 uploads/day** separate buckets; extra quota needs compliance audit | Low–med: quota burns fast (search = 1 unit but bucket-capped) |
| A3 | **Instagram Graph API** (Meta) | Product posts/Reels, insights, comments — only for Professional accounts you manage | Meta app + App Review + Business Verification for others' accounts; personal accounts unsupported; Basic Display API is shut down | 100 API-published posts/24 h per account; 400 containers/24 h; call budget 4 800×impressions/24 h | **Med–high: review-gated; container→publish two-step** |
| A4 | **TikTok Content Posting / Display API** | Video posts, display profile/video lists | App approval; **unaudited apps: private (SELF_ONLY) posts only, ≤5 posting users/24 h** | ~15 posts/day/creator; 6 init/min/token | High until audited |
| A5 | **Pinterest API v5** | Idea pins for garments/lookbooks (high fashion intent) | Developer app approval; trial access limits apply | Publishing cap unpublished; token refresh 60-day cycle | Med: approval + opaque limits |
| A6 | **X/Twitter API** | — | Paid tiers dominate | Free tier is write-mostly/read-crippled [INFERRED from current tier structure — verify before planning] | **Do not build on it** |
| A7 | **Mastodon API** | Decentralised brand posting/listening | Any instance account; open API | Instance-dependent | Low value for SA fashion reach; viable niche |
| A8 | **Reddit API** | Customer-language research (r/sewing, r/femalefashionadvice…) | App registration; increased gating since 2023 [verify current terms] | Historically generous; now approval-sensitive | Med |

Publishing architecture note: platform tokens must live in Supabase Edge Function secrets,
never in the PWA bundle. Queue, respect caps, log every post against product/spec IDs.

## B. Web/image/texture data
| ID | API | Use | Free terms (VERIFIED where stated) |
|---|---|---|---|
| B1 | **Unsplash API** | Lookbook/lifestyle imagery | Demo 50 req/hr → production approval 1 000/hr. Must hotlink `photo.urls`, call download-location endpoint, credit with UTM links. Keep “Unsplash” out of app name |
| B2 | **Pexels API** | Same, with video | Default 200/hr, 20 000/mo; higher free on request with attribution. ⚠ One 2026 source reports **new-key issuance paused** — verify before depending |
| B3 | **Openverse (WordPress/CC)** | CC images without keys | No-key tier exists [HYPOTHETICAL limits — verify]; licence varies per image, check each |
| B4 | **Poly Haven** (CC0 HDRIs/textures/models) | Fabric/metal PBR textures for previews | CC0 library, public API [INFERRED no-key — verify rate terms before shipping] |
| B5 | **ambientCG** (CC0) | Fabric PBR maps | CC0 [same verify note] |
| B6 | **Met Museum Open Access API** | Historical garment references/mood | No key, CC0 data [VERIFIED pattern — museum OA standard; confirm per-object rights] |
| B7 | **Wikimedia Commons API** | Reference imagery | Free with attribution per file licence |
| B8 | **NewsAPI / GNews** | Fashion-business news into research notes | Free dev tiers are key-gated, article-count capped, non-commercial-ish [verify current tier before commercial use] |

## C. 3D / pattern / vision (the CLO-adjacent stack)
| ID | Tool/API | Role | Licence/cost |
|---|---|---|---|
| C1 | **three.js** | Lazy 3D viewer (GLB avatars, garment shells) | MIT — free commercial, keep notice [VERIFIED] |
| C2 | **Babylon.js** | Alternative engine (inspector, Havok web physics WASM MIT) | Apache-2.0 [VERIFIED] |
| C3 | **<model-viewer>** (Google) | Drop-in GLB viewer component for quick Phase-2 spike | Apache-2.0 [INFERRED — confirm version licence] |
| C4 | **FreeSewing** (`@freesewing/*`) | In-app parametric blocks richer than ours | MIT [VERIFIED GitHub] |
| C5 | **Seamly2D / Valentina** | Desktop parametric drafting, DXF-AAMA/ASTM out | GPLv3+. ⚠ Valentina ≥1.0 binaries via paid subscription (source free). Desktop-only: do not embed in phone app |
| C6 | **ezdxf** (Python) | DXF validation in CI/desktop checks (layer/scale audits) | MIT [VERIFIED via ecosystem sources] |
| C7 | **MediaPipe Tasks Vision — Pose Landmarker** | Photo→33 landmarks (Lite ≈10 MB .task), on-device | Apache-2.0 samples [VERIFIED]; designed for mobile real-time |
| C8 | **Blender** (headless cloth) | Optional desktop render/sim queue | GPL — output generally outside GPL; keep pipeline desktop-side |
| C9 | **Deepnest** | Marker nesting on desktop | Open source [verify licence/version before commercial reliance] |
| — | **SMPL / SMPL-X body models** | Parametric bodies | ⚠ Research licence — **not free for commercial products**. Your own GLB suite avoids this |
| — | **IDM-VTON / virtual try-on research models** | Photo try-on | ⚠ Licence doubt already flagged in your ATL-26; FashionCLIP mirror lineage also flagged there. Do not ship commercially without re-check |
| — | **SegFormer-B0 (quantized)** | On-device segmentation | Your ATL-26 measured 4.4 MB quantized — fits APK/PWA cache; check model licence per release |

## D. Weather, money, maps, misc business APIs
| ID | API | Use | Terms (VERIFIED) |
|---|---|---|---|
| D1 | **Open-Meteo** | Range planning by SA weather; production timing | **Free tier = non-commercial**, 10 000 calls/day, attribution (CC BY 4.0 data). Commercial = paid plans or self-host (AGPLv3 server) |
| D2 | **Frankfurter** (`api.frankfurter.dev`) | FX for imported fabric/trim pricing | **Free incl. commercial**, no key, no daily cap; reference rates (not live trading); cache recommended |
| D3 | **OpenStreetMap / Nominatim** | Supplier/CMT locators | Free under usage policy: cache, throttle, attribute; heavy use → own tile server |
| D4 | **QRCode.js** (already in repo) | Garment passports | Local, free |
| D5 | **DummyJSON / Fake Store API** | Dev/test catalogue data only | Free test data — **never** present as real products/prices in UI |
| D6 | **ExchangeRate-API / Open Exchange Rates** | FX fallback | Free tiers key-gated and capped [verify]; Frankfurter preferred |
| — | WhatsApp/Twilio/Africa's Talking | Customer messaging | Trial credits ≠ sustainable free; WhatsApp Cloud API conversations billing applies. Treat as PAID, budget per-message |

## E. What NOT to plan on
- Scraping Instagram/Pinterest/TikTok (ToS + breakage) instead of their APIs.
- `pytrends`/unofficial Google Trends scrapers for a commercial product (fragile, ToS risk).
- X free-read at scale; Pinterest/TikTok publishing before audit approval.
- AI image/try-on generation as “free”: provider free tiers are rate-limited, licence-encumbered
  for commercial data (existing PROJECT-PLAN already flags Gemini free-tier data-use terms),
  and no phone in this class renders them locally at usable speed.
- Unlimited anything: every FREE row above has a quota, a review, or a non-commercial clause.

## Suggested adoption order
1. **A1 Bluesky reads + A2 YouTube** → feed `research_notes` (listening first).
2. **B1/B2 imagery with attribution** + **B4/B5 CC0 textures** (after verifying B4/B5 terms).
3. **D2 Frankfurter** into costing (pure win, zero keys).
4. **C1 three.js** Phase-2 viewer; **C7 MediaPipe** Phase-4 spike.
5. Publishing (A3–A5) only behind Edge Functions after app reviews pass.
