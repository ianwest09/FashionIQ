# FASHION IQ project plan

Prepared 23 December 2026 against the full master brief (sections 1–20). It covers what section 20 asks for
first: analysis, requirements validation, architecture, database design and task plan.
The database design is in [DATABASE.md](DATABASE.md). SRS 1.0 status is in [SRS-status.md](SRS-status.md).

## 1. Analysis

Sections 1–8 and most of section 9 were already received and built (pull request #1). Sections 9 (rest) to 20
arrived afterwards. This is therefore a plan to finish an existing application, not to start one.

What the later sections add: document identity and numbering rules, a fuller Settings area, phased delivery,
quality and security rules, research records, project registers, Android-only owner constraints, 17 acceptance
criteria and a list of written deliverables.

### Already done on live accounts
Section 14 says not to connect to live third-party accounts without explicit authorisation. These happened
before that instruction arrived:

| Account | What was done |
|---|---|
| Supabase `qdmktidktzrcgfbesmnq` | Three migrations applied; `assistant` edge function deployed (now version 2). No user data existed. |
| GitHub (public repository) | Branch pushed; pull request #1 opened, not merged. |
| Linear, Notion | One status update each on 23 December. |
| Dropbox | The supplied manual was downloaded for reference. It is not committed. |

Nothing has been hosted and no money has been spent. From now on, live actions wait for your go-ahead
(register entry D-07).

## 2. Requirements validation

### Conflicts and ambiguities
| ID | Issue | Proposed handling |
|---|---|---|
| Q-1 | SRS 1.0 makes release R1 a downloadable toolkit. This brief's Phase 1 is the app and does not mention a toolkit. | **Decided 23 Dec:** app first, toolkit later (T-11.4). |
| Q-2 | The brief prefers React or Next.js. The build is React with Vite. | Keep Vite: static files, cheaper to host, less data on a phone. |
| Q-3 | SRS gives Viewers read access to financial reports; the build hides them. | Keep hidden until you say otherwise. |
| Q-4 | Sales cannot open tech packs but can see material purchase prices. | **Decided 23 Dec:** hidden. Built, tested and applied to the live database. |
| Q-5 | "PDF export" is done through the browser's Save as PDF. | Keep unless you want one-tap file download. |
| Q-6 | Terms acceptance at sign-up has no terms to accept. | **Needs your text** (and a privacy notice for POPIA). |
| Q-7 | The SRS copy stops inside the production stages list. | **Needs the rest of the SRS.** |

### Section 18 acceptance criteria
"Local" means automated tests against a real Postgres engine and a stand-in for Supabase, in a phone-sized
browser. Nothing has been tried by a person on the live project or on the Redmi Note 10 Pro.

| # | Criterion | State |
|---|---|---|
| 1 | Register and log in | Passes local; live untested and limited by email setup (R-01) |
| 2 | Create a business | Passes local |
| 3 | Manage business settings | Passes local; AI settings wait for a provider (T-10.1) |
| 4 | Create and manage a brand | Passes local |
| 5–8 | Products, versions, materials, BOM | Passes local |
| 9–10 | Product cost and selling price | Passes local and unit tests |
| 11 | Save and retrieve records | Passes local |
| 12 | Generate business documents | Passes local: all 13 types in the browser; PDF is the browser's Save as PDF, not tried on a phone |
| 13–14 | Isolation and permissions | Passes database tests |
| 15 | Works on Android | Phone-sized browser only; not tried on a device |
| 16 | Usable without AI | Passes: rule analyst needs no provider |
| 17 | Important changes traceable | Passes: audit log, version locking |

### Missing or partial against the brief
| Area | Gap |
|---|---|
| Settings (§10) | AI settings; brand colours apply to documents only, not the app |
| Documents (§9) | Spreadsheet export is CSV, not a native spreadsheet file; no one-tap PDF |
| Commercial | Cash flow plan uses the Financial plan figures only, not customer or purchase orders |
| Product | No drawing, pattern or CLO3D export uploads; one image per product; no collection budget; no leather or interlining category |
| Sales | No discounts on sales, reserved stock or sales attribution |
| Platform | No notifications; lessons are in code, not a database table; no imperial units |
| Deliverables (§19) | User guide, administrator guide, deployment guide, security review, performance notes, release report |

## 3. Architecture

```
Android phone / tablet / desktop browser
  React + TypeScript single-page app (installable PWA, static files)
        |  HTTPS, user's session token
        v
  Supabase
    Auth ............ email and password, reset, optional Google
    PostgreSQL ...... source of truth; row level security, approval triggers, audit log
    Storage ......... private bucket, one folder per business
    Edge function ... AI proxy; provider address, key and model held as secrets
                          |
                          v
                 any OpenAI-compatible provider (optional)
```

Rules that shape it:
- The database enforces permissions and approvals; the screens only mirror them.
- Money is calculated in the database (`numeric`) and, for what-if previews, with decimal arithmetic. AI never
  supplies an authoritative figure.
- The app works with the AI switched off.
- Roles come from the memberships table, never from editable profile data.
- No server or computer of yours is needed.

### Free-tier limits that affect a launch
| Service | Limit | Effect |
|---|---|---|
| Supabase Free | Built-in email: 2 an hour, team addresses only [S2, S3] | Customers cannot confirm sign-up until an email sender (SMTP) is added |
| Supabase Free | No backups [S1, S2] | Data loss cannot be undone; needs our own export routine before real data |
| Supabase Free | Pauses after a quiet week [S1, S4] | App stops until resumed from the dashboard |
| Supabase Free | 500 MB database, 1 GB files, 2 projects [S1] | Enough to start; images must stay compressed |
| Vercel Hobby | Non-commercial use only [S5] | Not suitable for a paid product |
| Cloudflare Pages Free | No commercial restriction found in its limits [S6] | Recommended host |
| Gemini free tier | Content may be used to improve Google products [S7] | Not suitable for business or customer data |
| Groq free tier | About 8,000 tokens a minute, 200,000 a day, shared by all users [S7, S8] | Recommended to start; light use only |

## 4. Task plan

Status words: NOT STARTED, IN PROGRESS, REVIEW REQUIRED, REVISION REQUIRED, COMPLETED, APPROVED, BLOCKED.
Built work is REVIEW REQUIRED: only you can mark it APPROVED.

### Built, awaiting your review
| Task | Workstream and description | Depends on | Deliverable and acceptance | Testing | Status |
|---|---|---|---|---|---|
| T-03.0 | 03 Database: schema, rules, RLS | — | Migrations; cross-business access impossible | `tests/rls.test.ts` | REVIEW REQUIRED |
| T-04.0 | 04 Auth and roles, several per person | T-03.0 | Sign-up, invitations, Sales restriction | Database and browser tests | REVIEW REQUIRED |
| T-05.0 | 05 Core app: navigation, dashboard, business, brand | T-04.0 | Connected screens on a phone | Browser walkthrough | REVIEW REQUIRED |
| T-06.0 | 06 Products, versions, tech packs, samples, validator | T-05.0 | Approved versions locked | Both | REVIEW REQUIRED |
| T-07.0 | 07 Costing, pricing, what-if | T-06.0 | Exact results for worked examples | `tests/calc.test.ts`, browser | REVIEW REQUIRED |
| T-08.0 | 08 Suppliers, purchasing, production, QC | T-07.0 | Approval before commitment | Both | REVIEW REQUIRED |
| T-09.0 | 09 Customers, sales, stock, failure analysis | T-05.0 | Balances and stock reconcile | Browser | REVIEW REQUIRED |
| T-10.0 | 10 Rule analyst, AI proxy, academy, passports | T-06.0 | Useful with no AI key | Browser | REVIEW REQUIRED |

### Remaining, in proposed order
| Task | Workstream and description | Depends on | Deliverable and acceptance | Testing | Status |
|---|---|---|---|---|---|
| T-01.1 | 01 Settle Q-2, Q-3, Q-5 to Q-7 | — | Decisions recorded here | — | BLOCKED (owner) |
| T-05.1 | 05 Settings: logos, colours, units, terms, pricing defaults, numbering, footer | — | Each setting saves and takes effect | Database, browser | REVIEW REQUIRED |
| T-11.1 | 11 Document identity: logo, reference, date, version, approval on all 13 outputs | T-05.1 | Every output shows the §9 fields | Browser test per type | REVIEW REQUIRED |
| T-12.1 | 12 Browser tests for quotation, cost report and every document | T-11.1 | All §12 examples pass | Browser | REVIEW REQUIRED |
| T-07.1 | 07 Overhead allocation and cash flow plan | T-05.1 | Per-unit overhead derived from monthly costs, shown with its assumptions | Unit, database | REVIEW REQUIRED |
| T-06.1 | 06 File uploads: drawings, patterns, CLO3D exports, more images; more material categories; collection budget | T-05.1 | Files private per business and role; tech pack shows images | Storage permission tests | NOT STARTED |
| T-09.1 | 09 Sale discounts, reserved stock, sales attribution | — | Totals and availability correct | Unit, database | NOT STARTED |
| T-05.2 | 05 In-app notifications | — | Pending approvals and due dates, per role | Database, browser | NOT STARTED |
| T-05.3 | 05 Smaller first download (about 209 kB compressed JavaScript today) | — | Screens load on demand | Build size, browser | NOT STARTED |
| T-04.1 | 04 Security review and POPIA checklist (not a legal assessment) | T-06.1 | Written findings, defects logged | Permission tests | NOT STARTED |
| T-13.1 | 13 Host on Cloudflare Pages | Permission given; needs a Cloudflare account | Public address; installs on your phone | Smoke test | BLOCKED (account access) |
| T-13.2 | 13 Email sender and auth site addresses | T-13.1, an email provider account | Outside address can register and reset a password | Live test | BLOCKED (email provider account) |
| T-13.3 | 13 Backup and restore routine | — | A restore is rehearsed successfully | Restore drill | NOT STARTED |
| T-10.1 | 10 Connect an AI provider and add AI settings | Provider key | Answers labelled unverified; app fine if provider fails | Live test | BLOCKED (owner) |
| T-12.2 | 12 Real-device test on the Redmi Note 10 Pro | T-13.2 | You complete the §12 workflows | Manual | BLOCKED (T-13.2) |
| T-14.1 | 14 User, administrator and deployment guides | T-13.2 | A new user can follow them | Review | NOT STARTED |
| T-14.2 | 14 Test results, performance notes, release readiness report | All above | Every §18 criterion has evidence | — | NOT STARTED |
| T-11.4 | 11 Downloadable toolkit (SRS R1) | Q-1 | Handbook, templates, calculators | Review | NOT STARTED |

Workstream 02 (design) continues inside each task; its existing colour and type direction is under T-05.0.

## 5. Registers

### Project register
| Item | Value |
|---|---|
| Repository | `ianwest09/FashionIQ` (public) |
| Current change | Pull request #1, open |
| Database project | Supabase `qdmktidktzrcgfbesmnq` |
| Hosting | None yet |

### Decision register
| ID | Date | Decision | Reason | Approved by owner |
|---|---|---|---|---|
| D-01 | 23 Dec 2026 | React, TypeScript, Vite | Static hosting, small and fast | Not yet |
| D-02 | 23 Dec 2026 | Permissions enforced in PostgreSQL | Screens cannot be trusted | Not yet |
| D-03 | 23 Dec 2026 | Provider-independent AI proxy; rule analyst fallback | No paid dependency | Not yet |
| D-04 | 23 Dec 2026 | One approved fit, size set or pre-production sample releases production | SRS leaves "mandatory approvals" undefined | Yes |
| D-05 | 23 Dec 2026 | Finance approves but cannot edit purchase orders | Separation of duties | Yes |
| D-06 | 23 Dec 2026 | Several roles per person; Viewer stands alone | SRS; stops Viewer lifting the Sales restriction | Roles yes; Viewer rule not yet |
| D-07 | 23 Dec 2026 | No further live deployment or account changes without authorisation | Brief §14 and §20 | — |
| D-08 | 23 Dec 2026 | App first; toolkit later | Owner's choice (Q-1) | Yes |
| D-09 | 23 Dec 2026 | Material purchase prices hidden from Sales | Owner's choice (Q-4) | Yes |
| D-10 | 23 Dec 2026 | Hosting and email set-up permitted | Needed for launch; no paid service approved | Yes |
| D-11 | 23 Dec 2026 | A document's version is its saved-copy number; product and cost versions are shown separately | Live documents change with their records | Not yet |
| D-12 | 23 Dec 2026 | Apply the settings migration to the live database | Needed by the updated app | Yes |

### Risk register
| ID | Risk | Likelihood / impact | Response |
|---|---|---|---|
| R-01 | Sign-up email does not arrive for real users | Certain until fixed / High | T-13.2 |
| R-02 | Data lost with no backup | Low / High | T-13.3; paid plan once there are customers (needs approval) |
| R-03 | Free project pauses | Likely while quiet / Medium | Resume from dashboard; reconsider at launch |
| R-04 | Confidential data sent to an AI provider that trains on it | Medium / High | Choose provider by data terms; show the choice in settings |
| R-05 | Only tested against a stand-in | Medium / High | T-13.2 then T-12.2 before inviting anyone |
| R-06 | Public repository exposes design | Certain / Low to medium | No secrets are committed; make private if the product is commercial (your choice) |

### Defect register
| ID | Defect | Severity | Status |
|---|---|---|---|
| F-01 | Finance could not approve purchase orders after a permission change | High | Fixed, tested |
| F-02 | AI function still read the old single-role column | High | Fixed, deployed; live call untested |
| F-03 | Earlier prototype migration `20261223005606` is in database history but not the repository | Medium | Open: reconcile before `supabase db push` |
| F-04 | No automated checks run on pull requests | Low | Open |

### Change log and releases
| Change | Content |
|---|---|
| `e0c1f04`, `cf2f10f` | First build and live schema |
| `a86055b`, `083be07` | SRS 1.0 alignment |
| `ef8c93a` | Several roles; Sales restriction |
| `T-05.1` change | Settings, document identity and numbering, Sales price restriction. Live migration applied with approval. |
| `T-07.1` change | Overhead per garment from monthly costs; 12-month cash flow plan. Part of the same migration. |

No release has been made.

## 6. Research record
Accessed 23 December 2026. Pages marked "third party" are summaries and should be rechecked on the vendor's own
page before money or customers depend on them.

| Ref | Source | Type | Decision it supports |
|---|---|---|---|
| S1 | https://supabase.com/pricing | Vendor | Plan limits |
| S2 | https://www.pogan-cristian.com/supabase-free-plan-limits | Third party | Team-only email, no backups |
| S3 | https://supabase.com/docs/guides/deployment/going-into-prod | Vendor | Add own email sender |
| S4 | https://supabase.com/docs/guides/platform/free-project-pausing | Vendor | Pausing |
| S5 | https://oxypages.com/blog/vercel-hobby-plan | Third party, quotes Vercel terms | Do not use Vercel Hobby |
| S6 | https://thesearchsherpa.com/vercel-vs-netlify-vs-cloudflare-pages/ | Third party | Cloudflare Pages |
| S7 | https://blog.laozhang.ai/en/posts/free-ai-api-tiers-compared | Third party | AI data terms and limits |
| S8 | https://fireplexity.org/groq-free-tier/ | Third party | Groq limits |

Only search-result extracts of these pages were read. The research covers launch limits; it is not a review
of all the technical documentation section 14 lists.

## 7. CLO3D / Fitting Room investigation (28 Dec 2026)

Full investigation in [clo-investigation/](clo-investigation/README.md): executive report,
deconstruction, architecture, blueprint, roadmap, risk assessment, opportunities, a free
APIs catalogue (`08-free-apis.md`) and a connector audit (`09-connector-audit.md`).

Verdict: a 1:1 CLO3D clone cannot run on the Redmi Note 10 Pro (CLO needs 16 GB RAM min +
desktop GPU). FashionIQ gets a phone-first **Fitting Room** instead: parametric blocks,
ease verdicts, a clearly-labelled drape *preview* (heuristic, not simulation), and
SVG/DXF-prototype/JSON/PNG exports (`src/lib/fitting.ts`, `src/pages/FittingRoom.tsx`,
public demo at `#/fitting-demo`). This extends T-06.1 (file uploads / CLO3D exports —
now partially answered by exports *from* FashionIQ; no CLO3D connection is claimed).

| Task | Work | Status |
|---|---|---|
| IAN-96 | Phase 0: canonical pattern-engine decision; restore PatternDraft bundle from Drive; GLB avatar rights | IN PROGRESS: engine decided (D-13), avatar rights confirmed (D-14); empty `patterndraft-ai-restored` created then paused by agent to free the slot (D-16/D-17) — original patterndraft-ai restored via dashboard by owner + verified by agent 28 Dec 2026 (ACTIVE_HEALTHY; 17 public tables / 54 rows; 2 auth users; 3 storage objects); Drive bundle cloned into workspace `google_drive/pattern-draft` (gitignored) + verified 28 Dec 2026 — API pytest 59 passed/2 skipped, ML workbench 28/28, API boots in deterministic mode; secret scan clean (no JWTs/DB passwords in tree or git history). Remaining: GitHub home for PatternDraft code (owner decision — agent token cannot create repos), DB-password reset flagged in repo README (owner dashboard), schema drift (live DB 17 tables vs migrations 001–002 in bundle), Vercel API git-connect/redeploy, Flutter APK via CI once homed; owner chose public GitHub repo `ianwest09/patterndraft-ai` (D-18) — owner created repo `patterndraft-ai` + uploaded bundle; session token still cannot push (403, D-18) so Plan B temporary CI in FashionIQ ran green and built the APK artifact (run 52355554219, expires 2027-01-11) — proper history mirror pending a write-capable token/session |
| IAN-95 | Phase 2: three.js GLB avatar viewer (lazy) using Drive avatar suite | NOT STARTED |
| IAN-97 | Phase 3: `fitting_specs` Supabase sync + tech-pack integration | NOT STARTED |
| IAN-98 | Phase 4: MediaPipe pose measurement spike | NOT STARTED |

Connector notes: Figma needs reconnect (Invalid scope); Vercel token lacks scope; the
patterndraft-ai Supabase project is INACTIVE/paused and was not restored (D-07).

### Decisions from the CLO3D investigation (28 Dec 2026)
| ID | Decision | Reason / evidence | Approved |
|---|---|---|---|
| D-13 | Canonical pattern engine = **PatternDraft AI** (revived from Drive git bundle). Aldrich CAD Engine = menswear block/check-figure reference library to port from, once its source is located. FashionIQ Fitting Room = preview + business-record layer only; CLO3D remains desktop sign-off via DXF/glTF | Aldrich is closest to CLO3D's 2D drafting on paper, but its source/live state could not be verified; PatternDraft's code, tests and export pipeline are provably recoverable and phone-first. Full scoring in `docs/clo-investigation/10-engine-decision.md` | Agent recommendation; owner asked “which fits CLO3D best” — confirm or overturn |
| D-14 | The six Drive GLB avatars (SA/Caucasian Male-28) may be used inside FashionIQ | Owner confirmation, 28 Dec 2026 | Yes |
| D-15 | Restore patterndraft-ai Supabase project. Connector attempt denied (403) despite owner being Org Owner; **owner to restore via Supabase dashboard**, then agent verifies read-only | Connector credential lacks lifecycle permission; repeated attempts forbidden by the denial | Yes (owner); superseded by D-16 |
| D-16 | New project path (28 Dec 2026): pause NOKT Field Log to free the free-plan active-project slot; create `patterndraft-ai-restored` (`wdjqkbmubukplupssusw`, eu-west-2, PG 17.12, ACTIVE_HEALTHY, zero user tables); restore the owner's Dropbox backup `db_cluster-27-11-2026-06-19-00.backup.gz` into it via `scripts/restore-supabase-backup.sh` (public schema; sandbox cannot reach dropbox.com). NOKT pause is reversible — restore it later (pause patterndraft-restored first) or upgrade to Pro | Free plan allows 2 active projects (FashionIQ + NOKT were active); original patterndraft-ai remains INACTIVE as the untouched safety copy | Yes (owner choice, 28 Dec 2026) |
| D-17 | Phone-only restore path (28 Dec 2026): owner has no PC access. Agent paused the empty `patterndraft-ai-restored` to free the slot; **owner restores the original `patterndraft-ai` (`ktunxlrqejpipcjmxxtn`) via the Supabase dashboard** (connector restore denied 403, D-15). The original's data is frozen at pause-time, which is newer than or equal to the 27 Nov 2026 Dropbox backup (`db_cluster-27-11-2026@06-19-00.backup.gz`, 93,571 bytes, verified in owner's Dropbox); the backup file stays untouched as insurance. Cloud-conversion alternatives rejected: sandbox cannot reach dropbox.com or the DB host, the GitHub token cannot create repos or store secrets, and the public repo must never expose the backup link or data. `scripts/restore-supabase-backup.sh` retained for the day a PC is available. **Outcome 28 Dec 2026: owner restored via dashboard; agent verified ACTIVE_HEALTHY with db/rest/auth/storage all healthy — 17 public tables, 54 rows (e.g. agent_factory_registry 19, measurement_profiles 8, validation_runs 1), 2 auth users, 3 storage objects. PatternDraft env unchanged (original URL/keys)** |
| D-18 | PatternDraft code gets its own **public** GitHub repo `ianwest09/patterndraft-ai` (28 Dec 2026): owner creates the empty repo from phone (agent token cannot create repos — verified 403); agent then mirrors the full bundle history (18 commits, main `588316b`, CI workflow included) to `origin`. Secret scan found no credentials in tree/history; the README-flagged DB-password reset stays a separate owner dashboard action | Owner choice via ask_user, 28 Dec 2026; bundle cloned + tests verified in workspace. **Push attempt 28 Dec 2026 denied 403 — the Arena GitHub token is scoped to FashionIQ only (owner-created `patterndraft-ai` repo verified empty/public). Fix path: owner widens the GitHub app installation to all repositories, agent retries; fallback if the session token cannot refresh: owner uploads the `.bundle` file via web UI and CI builds from the bundle. **28 Dec 2026 update: owner widened the installation to all repos; push still 403 (this session's token was minted before the widening). Plan B activated: owner uploads the `.bundle` into `patterndraft-ai`; temporary FashionIQ workflow `.github/workflows/patterndraft-build.yml` unbundles it and runs the full CI (API/ML/mobile tests + debug APK artifact) until a token with write access can mirror real history. **Outcome 28 Dec 2026: Plan B SUCCESS — owner uploaded bundle (828,232 B verified in repo); temporary CI run 52355554219 ALL GREEN (api/ml/mobile/mobile-build-apk); `patterndraft-debug-apk` artifact built (81,252,135 B, expires 2027-01-11). Source fixes to fold in when mirroring properly: file_picker compileSdk 34→36 or dep upgrade, `flutter analyze --no-fatal-infos`, explicit Android SDK 36/35 CI setup. Diag issues #2–#5 closed. Sign-in fix 28 Dec 2026: first APK lacked dart-defines (`SUPABASE_URL`/key empty → Supabase never initialized; `PD_API_BASE` defaulted to emulator 10.0.2.2:8000) so sign-in could not work. RLS verified ON for all 17 tables with policies on every table; rebuilt with publishable key + project URL + Vercel API base baked in — run 52365247263 ALL GREEN, artifact 81,254,096 B (exp 2027-01-11). Remaining: owner uninstalls old APK (fresh debug signature per CI build) + installs new; Vercel Deployment Protection must be disabled by owner for API features (IAN-17); password reset via dashboard if forgotten** | Yes | Owner has no PC; free plan allows 2 active projects | Yes (owner: no PC access, 28 Dec 2026) |
