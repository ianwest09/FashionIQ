# 09 · Connector Audit — what was actually checked (28 Dec 2026)

Read-only probes unless stated. “Denied” means the connector itself refused (scope/token),
not that the underlying account is empty. Nothing was deployed, merged, or mutated in
Supabase/Drive/Notion/Vercel/Figma during this audit.

| Connector | Result | Evidence (OBSERVED) |
|---|---|---|
| **Linear** | ✅ Working | Teams: ATELIER (`ATL`, “Android fashion studio · TNB-backed, sideload-first pilot”) + IanWest (`IAN`). Projects incl. **PatternDraft AI** (92.6%, Flutter+FastAPI+Supabase, milestones M0–M5 mostly “done” with honest blockers: Vercel 0 deploys, no Flutter SDK ⇒ no APK, DB-password-in-logs risk), **Aldrich Menswear CAD Engine** (claimed completed: 79 styles, APK, Vercel app — *live state not re-verified*), **FashionIQ** (planned, atRisk), **ATELIER v1.0 APK** (pilot.2 signed APK/AAB verified build-side; device install unverified), ATLAS AI (Redmi PWA), SA Clothing 2026, NOKT. ATL spike notes: SegFormer-B0 quantized 4.4 MB fits APK budget; FashionCLIP quantised 89.1 MB + 21.6 MB runtime rejected; IDM-VTON licence concern; store-KPI/teams blocked on provider (ATL-29/30 “do not fake it”) |
| **Supabase** | ✅ Working | 6 projects in org `mlibicvvaeypwjqpfqsp`: **FashionIQ** `qdmktidktzrcgfbesmnq` ACTIVE_HEALTHY (eu-west-2, PG 17.12) — this repo's backend, edge functions `assistant` v2 + `plugin-catalog` v1 ACTIVE; **patterndraft-ai** `ktunxlrqejpipcjmxxtn` **INACTIVE** (paused — migrations call timed out, consistent with pause); StitchCraft Textile App, Atelier Workroom, Soft Furnishings Demo also INACTIVE; NOKT Field Log ACTIVE_HEALTHY. Paused projects were **not** restored (needs your go-ahead) |
| **Google Drive** | ✅ Working | **CLO3D_Male_Fit_Avatars_Master** folder: `3D_Models_GLB` (6 avatars: SA/Caucasian Male-28 Lean/Average/Athletic, 508 736–635 740 B), `3D_Models_OBJ`, `Measurement_Datasheets`, `Interactive_3D_Viewer`, `Visual_Lookbooks`, `README_CLO3D_INSTRUCTIONS.md` (CLO 2025.2 import settings: Y-up, cm 100%, skin offset 1.0–1.2 mm, friction 0.5). Also: `patterndraft-full-history-2026-11-17.bundle` (828 KB git bundle) + build zip (527 KB) + 83 KB build-prompt MD; SA Clothing financial model (Sheet), pitch deck (Slides), business plan (Doc) |
| **Notion** | ✅ Working | Workspace “Ian West Studio Manager” contains: FASHION IQ page, **Aldrich CAD Engine — Technical Specification & Check Figures** page, NOKT scoreboard/CMT pages. No CLO-specific page found by search |
| **Figma** | ❌ Denied | `get_team_projects` refused: “Invalid scope / connection no longer grants access to folders — reconnect Figma”. No files inspected; **reconnect needed** before any design-token work |
| **Vercel** | ❌ Denied | `list_projects` refused: token lacks required permissions/scope. Consistent with PatternDraft's “Vercel: 0 deployments” note. **Token scopes/team need your review**; nothing deployed |
| **Dropbox** | ⏳ Not probed | Enabled in this session, but its tool schema was not loaded this turn (kept context for deliverables). PROJECT-PLAN notes a manual was previously downloaded from Dropbox. Status: **UNKNOWN** contents |
| **Google Calendar** | ⏳ Not probed | Enabled; schema not loaded. **UNKNOWN** — relevant only for booking device-test/fitting sessions |
| **Google Docs / Sheets / Slides** | ◐ Via Drive ✅ | Files surfaced/read through the Drive connector (SA Clothing model/deck/plan above). Native Docs/Sheets/Slides connectors not separately probed: **UNKNOWN** extra surface |

## GitHub (via `gh`, OBSERVED)
Public repos under `ianwest09` include FashionIQ, `west-apk-studio` (“free phone-first
Android APK/AAB builder on GitHub Actions” — your sideload pipeline), `ATLAS-AI`
(Redmi Note 10 Pro app), `atelier_demo`, `nokt_field_log`, Arena wrappers. **No PatternDraft,
Aldrich or ATELIER-production repo is visible** — matching Linear's “workspace only, no remote
yet”. Restoring PatternDraft from the Drive git bundle is therefore Phase 0, task 1.

## Writes performed by this investigation
- This repo (branch `arena/4efd27d1-fashioniq`): Fitting Room prototype + tests + docs 01–09.
- Linear: **one project status update + roadmap issues** on the existing FashionIQ project
  (see PROJECT-PLAN follow-up) — created because you instructed “use all connectors including
  linear”. No Supabase schema, storage, Drive, Notion, Figma or Vercel writes were made.
- Prior standing instruction (PROJECT-PLAN D-07: no live deployment/account changes without
  authorisation) remains in force for infra changes; restoring paused Supabase projects and
  fixing Figma/Vercel scopes need your explicit go-ahead.

## Addendum — owner-approved retries (28 Dec 2026, later same day)
Owner answered: restore patterndraft-ai = yes; fix Figma/Vercel = yes; GLB avatar in-product use = **confirmed**.
| Connector | Retry result |
|---|---|
| Supabase `restore_project(ktunxlrqejpipcjmxxtn)` | ❌ 403 Authentication failed / access denied for this project (do-not-repeat issued). Diagnostics: `get_project` still reads INACTIVE (PG 17.11, eu-west-2); org `mlibicvvaeypwjqpfqsp` “Ian West Studio”, members list shows ianwest09@gmail.com as **Owner** (MFA off). Conclusion: connector credential lacks lifecycle permission; owner must restore in the Supabase dashboard |
| Figma `get_team_projects` | ❌ Same Invalid-scope denial, team `1146006419052593890`. Reconnect did not take effect; owner to disconnect/reconnect in Arena with file/team scopes |
| Vercel | ◐ `get_authenticated_user` now succeeds (ianwest09@gmail.com, defaultTeamId `team_c6FagfR7JAE7fv0sCi4dGiXc`, `limited:true`); `list_projects` (null and default team) and `list_deployments` still denied — token scope fix needed owner-side |
| Drive GLB avatars | ✅ Rights confirmed by owner; Phase 2 unblocked on rights (file transfer still required) |
