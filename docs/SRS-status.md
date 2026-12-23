# SRS 1.0 status (23 December 2026)

Source: the SRS pasted into the build session. The copy received stops inside SCR-SP-004
("Production stages: 1. Planning, 2. Materials pending, 3. Material…"), so anything after that
point has not been checked. The SRS marks itself "Proposed baseline, pending approval" and is not
stored in this repository. This is a summary by module, not a line-by-line traceability matrix.

## Closed in this pass
Password confirmation; fuller business setup and profile; several brands; brand identity fields;
competitor research fields; collection code and year; product target customer and duplicate;
tech pack colour, label/trim, packaging fields and revision history; material code, finish, stretch,
MOQ, lead time, verification and price history; supplier website, country, terms, currency and status;
quote date, delivery cost and expiry flag; all cost categories, cost status, effective date and source;
target-margin pricing and discount; comparison between cost sheets; purchase order revisions and
supplier payments; production release blocked without an approved sample; sample decision who/when;
stricter role permissions; dashboard sales, gross profit, supplier balance, counters and quick actions;
CSV export on lists; installable web app.
Several roles per person (permissions add up); no tech pack access for people who only hold Sales.

## Still open
| Area | Gap |
|---|---|
| Roles | Viewer cannot see financial reports; SRS gives read access (needs your confirmation) |
| Sign-up | No terms acceptance: there are no terms text to accept yet |
| Sign-up | Google sign-in button appears only once Google is configured in Supabase |
| Units | Metric only; no imperial option |
| Files | No logo, brand, material, supplier, quote or collection file uploads; one image per product |
| Tech pack | No separate front and back views or images in the exported PDF |
| Measurements | Tolerance and method are recorded; chart approval follows the product version |
| Production | Stage list not reconciled with SCR-SP-004 (cut off); no separate delivery or quality status |
| Dashboard | No estimated-versus-actual cost card or recent activity feed |
| Recovery | JSON and CSV export only; no in-app restore |
| AI | Built-in rule analyst only until an AI provider key is set |
| Stack | SRS names Next.js/Vercel; the build is Vite/React and is not hosted yet |
| Release R1 | Downloadable handbook, templates, calculators and AI instructions not built |

## Choices (approved 23 December 2026)
- "Mandatory approval" before production release = one approved fit, size set or pre-production sample.
- Finance Managers can still approve purchase orders but not edit them.
- Manufacturing and packaging cost inputs sit alongside labour and BOM lines; enter each cost once.

## Role rules added after approval
- Viewer is read-only and cannot be combined with another role.
- Sales combined with another role (other than Viewer) gets that role's tech pack access.
- Sales still sees version numbers, approval status, the materials library and product briefs.

## Settings and documents (23 December 2026)

- Settings: logo, document colours, measurement unit, default payment terms, pricing defaults, reference prefix, starting number, footer.
- All 13 document types show business identity, reference, date, version, product or counterparty, and approval; each exports to CSV.
- Purchase orders, production orders and sales are numbered in sequence. Existing numbers are kept.
- Material purchase prices are hidden from a person whose only working role is Sales.
- Tested locally. `supabase/migrations/20261223022950_settings_documents.sql` is applied to the live database with the
  owner's approval; its structure matches the tested one. No live sign-up or use has been tried.
- Overhead per garment is derived from monthly fixed costs and planned output; a 12-month cash flow plan is on the Finances tab.
