# Database design

Generated from `supabase/migrations/` by `npm run docs:db`. Do not edit by hand.

49 tables, all with row level security. Money is `numeric`; cross-business links are blocked by composite foreign keys on `(business_id, id)`.

## Relationships

Links to `businesses`, which every tenant table has, are left out to keep the diagram readable.

```mermaid
erDiagram
  ai_conversations ||--o{ ai_messages : has
  materials ||--o{ bom_lines : has
  product_versions ||--o{ bom_lines : has
  collections ||--o{ campaigns : has
  product_versions ||--o{ cost_sheets : has
  inspections ||--o{ defects : has
  customers ||--o{ feedback : has
  products ||--o{ feedback : has
  production_orders ||--o{ inspections : has
  products ||--o{ inventory_items : has
  inventory_items ||--o{ inventory_movements : has
  profiles ||--o{ lesson_progress : has
  materials ||--o{ material_prices : has
  suppliers ||--o{ materials : has
  product_versions ||--o{ measurement_points : has
  profiles ||--o{ memberships : has
  product_versions ||--o{ operations : has
  product_versions ||--o{ passports : has
  sales ||--o{ payments : has
  materials ||--o{ po_lines : has
  purchase_orders ||--o{ po_lines : has
  cost_sheets ||--o{ pricing_scenarios : has
  products ||--o{ product_versions : has
  production_orders ||--o{ production_events : has
  product_versions ||--o{ production_orders : has
  suppliers ||--o{ production_orders : has
  collections ||--o{ products : has
  purchase_orders ||--o{ purchase_orders : has
  quotations ||--o{ purchase_orders : has
  suppliers ||--o{ purchase_orders : has
  products ||--o{ quotations : has
  suppliers ||--o{ quotations : has
  products ||--o{ sale_items : has
  sales ||--o{ sale_items : has
  customers ||--o{ sales : has
  product_versions ||--o{ samples : has
  suppliers ||--o{ samples : has
  purchase_orders ||--o{ supplier_payments : has
  profiles ||--o{ tasks : has
```

## Data dictionary

### ai_conversations

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| mode | text | yes |  |
| title | text | yes |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `(private.is_member(business_id) AND (created_by = auth.uid()))`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `ai_conversations (business_id, created_at DESC)`
- `ai_conversations (business_id, id)` unique
- `ai_conversations (id)` unique

### ai_messages

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| conversation_id | uuid | yes |  |
| role | text | yes |  |
| content | text | yes |  |
| provider | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id, conversation_id) REFERENCES ai_conversations(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `(private.is_member(business_id) AND (created_by = auth.uid()))`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `ai_messages (business_id, created_at DESC)`
- `ai_messages (business_id, id)` unique
- `ai_messages (id)` unique

### approval_requests

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| title | text | yes |  |
| recommendation | text | yes |  |
| source | text | yes | `'person'::text` |
| status | text | yes | `'pending'::text` |
| decided_by | uuid |  |  |
| decided_at | timestamp with time zone |  |  |
| decision_note | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `(private.is_member(business_id) AND ((created_by = auth.uid()) OR private.allowed(business_id, 'admin'::text)))`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `approval_requests (business_id, created_at DESC)`
- `approval_requests (business_id, id)` unique
- `approval_requests (id)` unique

### assessments

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| kind | text | yes |  |
| subject_id | uuid |  |  |
| title | text | yes |  |
| result | jsonb | yes |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `(private.is_member(business_id) AND CASE WHEN (kind = 'development_validation'::text) THEN private.allowed(business_id, 'techpack'::text) ELSE ((created_by = auth.uid()) OR private.allowed(business_id, 'money_read'::text) OR (kind = 'production_risk'::text)) END)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `assessments (business_id, created_at DESC)`
- `assessments (business_id, id)` unique
- `assessments (id)` unique

### audit_logs

| Column | Type | Required | Default |
|---|---|---|---|
| id | bigint | yes |  |
| business_id | uuid | yes |  |
| user_id | uuid |  |  |
| action | text | yes |  |
| entity | text | yes |  |
| entity_id | uuid |  |  |
| old_row | jsonb |  |  |
| new_row | jsonb |  |  |
| created_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`

Access rules (row level security):
- SELECT: `private.allowed(business_id, 'admin'::text)`

Indexes:
- `audit_logs (business_id, created_at DESC)`
- `audit_logs (id)` unique

### bom_lines

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| version_id | uuid | yes |  |
| material_id | uuid |  |  |
| component | text | yes |  |
| category | text | yes | `'fabric'::text` |
| consumption | numeric(12,4) | yes |  |
| unit | text | yes | `'m'::text` |
| wastage_pct | numeric(6,3) | yes | `0` |
| unit_price | numeric(14,4) | yes | `0` |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| price_basis | text | yes | `'estimated'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, material_id) REFERENCES materials(business_id, id)`
- `FOREIGN KEY (business_id, version_id) REFERENCES product_versions(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'costing'::text)`
- INSERT: `private.allowed(business_id, 'costing'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'costing'::text)`

Indexes:
- `bom_lines (business_id, created_at DESC)`
- `bom_lines (business_id, id)` unique
- `bom_lines (business_id, version_id)`
- `bom_lines (id)` unique

### brands

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| mission | text |  |  |
| vision | text |  |  |
| brand_values | text |  |  |
| positioning | text |  |  |
| target_customer | text |  |  |
| differentiation | text |  |  |
| tone_of_voice | text |  |  |
| visual_identity | text |  |  |
| story | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| personality | text |  |  |
| colour_palette | text |  |  |
| typography | text |  |  |
| guidelines | text |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'brand'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'brand'::text)`

Indexes:
- `brands (business_id, created_at DESC)`
- `brands (business_id, id)` unique
- `brands (id)` unique

### businesses

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| name | text | yes |  |
| legal_name | text |  |  |
| country | text |  | `'South Africa'::text` |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| vat_registered | boolean | yes | `false` |
| vat_rate | numeric(6,3) | yes | `15` |
| stage | text |  |  |
| business_model | text |  |  |
| description | text |  |  |
| problem_solved | text |  |  |
| target_market | text |  |  |
| revenue_model | text |  |  |
| email | text |  |  |
| phone | text |  |  |
| address | text |  |  |
| created_by | uuid |  |  |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| registration_number | text |  |  |
| business_type | text |  |  |
| tax_reference | text |  |  |
| website | text |  |  |
| logo_path | text |  |  |
| brand_primary | text | yes | `'#1b2a41'::text` |
| brand_accent | text | yes | `'#b06a45'::text` |
| measurement_unit | text | yes | `'cm'::text` |
| default_payment_terms | text |  |  |
| document_prefix | text | yes | `'FIQ'::text` |
| document_start | integer | yes | `1` |
| document_footer | text |  |  |

Foreign keys:
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- SELECT: `private.is_member(id)`
- UPDATE: `private.allowed(id, 'admin'::text)`

Indexes:
- `businesses (id)` unique

### campaigns

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| channel | text |  |  |
| objective | text |  |  |
| message | text |  |  |
| collection_id | uuid |  |  |
| budget | numeric(14,2) |  |  |
| spend | numeric(14,2) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| starts_on | date |  |  |
| ends_on | date |  |  |
| status | text | yes | `'planned'::text` |
| results | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, collection_id) REFERENCES collections(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'sales'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'sales'::text)`

Indexes:
- `campaigns (business_id, created_at DESC)`
- `campaigns (business_id, id)` unique
- `campaigns (id)` unique

### collections

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| season | text |  |  |
| objective | text |  |  |
| target_customer | text |  |  |
| price_min | numeric(14,2) |  |  |
| price_max | numeric(14,2) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| palette | text |  |  |
| key_shapes | text |  |  |
| design_deadline | date |  |  |
| production_deadline | date |  |  |
| launch_date | date |  |  |
| status | text | yes | `'concept'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| code | text |  |  |
| year | integer |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'brand'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'brand'::text)`

Indexes:
- `collections (business_id, created_at DESC)`
- `collections (business_id, id)` unique
- `collections (id)` unique

### cost_sheets

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| version_id | uuid | yes |  |
| name | text | yes | `'Cost sheet'::text` |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| status | text | yes | `'draft'::text` |
| overhead_per_unit | numeric(14,2) | yes | `0` |
| other_per_unit | numeric(14,2) | yes | `0` |
| wholesale_markup | numeric(8,4) | yes | `2` |
| retail_markup | numeric(8,4) | yes | `2` |
| vat_rate | numeric(6,3) | yes | `0` |
| materials_cost | numeric(14,2) | yes | `0` |
| labour_cost | numeric(14,2) | yes | `0` |
| total_cost | numeric(14,2) | yes | `0` |
| wholesale_price | numeric(14,2) | yes | `0` |
| retail_price | numeric(14,2) | yes | `0` |
| retail_price_incl_vat | numeric(14,2) | yes | `0` |
| retail_margin_pct | numeric(8,2) |  |  |
| wholesale_margin_pct | numeric(8,2) |  |  |
| snapshot | jsonb |  |  |
| approved_by | uuid |  |  |
| approved_at | timestamp with time zone |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| manufacturing_per_unit | numeric(14,2) | yes | `0` |
| packaging_per_unit | numeric(14,2) | yes | `0` |
| logistics_per_unit | numeric(14,2) | yes | `0` |
| cost_status | text | yes | `'estimated'::text` |
| effective_date | date | yes | `CURRENT_DATE` |
| source_note | text |  |  |
| pricing_method | text | yes | `'markup'::text` |
| target_wholesale_margin | numeric(6,3) |  |  |
| target_retail_margin | numeric(6,3) |  |  |
| discount_pct | numeric(6,3) | yes | `0` |
| discounted_price | numeric(14,2) | yes | `0` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id, version_id) REFERENCES product_versions(business_id, product_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'finance'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'finance'::text)`

Indexes:
- `cost_sheets (business_id, created_at DESC)`
- `cost_sheets (business_id, id)` unique
- `cost_sheets (business_id, product_id)`
- `cost_sheets (id)` unique

### customer_personas

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| demographics | text |  |  |
| lifestyle | text |  |  |
| geography | text |  |  |
| needs | text |  |  |
| buying_behaviour | text |  |  |
| price_min | numeric(14,2) |  |  |
| price_max | numeric(14,2) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| evidence | text | yes | `'assumption'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `customer_personas (business_id, created_at DESC)`
- `customer_personas (business_id, id)` unique
- `customer_personas (id)` unique

### customers

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| kind | text | yes | `'retail'::text` |
| email | text |  |  |
| phone | text |  |  |
| city | text |  |  |
| marketing_consent | boolean | yes | `false` |
| notes | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'sales'::text)`
- SELECT: `private.allowed(business_id, 'money_read'::text)`
- UPDATE: `private.allowed(business_id, 'sales'::text)`

Indexes:
- `customers (business_id, created_at DESC)`
- `customers (business_id, id)` unique
- `customers (id)` unique

### defects

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| order_id | uuid | yes |  |
| inspection_id | uuid | yes |  |
| category | text | yes |  |
| severity | text | yes | `'minor'::text` |
| quantity | integer | yes | `1` |
| description | text | yes |  |
| corrective_action | text |  |  |
| action_status | text | yes | `'open'::text` |
| action_due | date |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, order_id, inspection_id) REFERENCES inspections(business_id, order_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'quality'::text)`
- SELECT: `private.allowed(business_id, 'quality_read'::text)`
- UPDATE: `private.allowed(business_id, 'quality'::text)`

Indexes:
- `defects (business_id, created_at DESC)`
- `defects (business_id, id)` unique
- `defects (business_id, order_id)`
- `defects (id)` unique

### document_counters

| Column | Type | Required | Default |
|---|---|---|---|
| business_id | uuid | yes |  |
| code | text | yes |  |
| last_no | integer | yes |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`

No direct access from the app.

Indexes:
- `document_counters (business_id, code)` unique

### document_references

| Column | Type | Required | Default |
|---|---|---|---|
| business_id | uuid | yes |  |
| kind | text | yes |  |
| source_id | uuid | yes |  |
| reference | text | yes |  |
| issued_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`

No direct access from the app.

Indexes:
- `document_references (business_id, kind, source_id)` unique

### documents

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| title | text | yes |  |
| kind | text | yes |  |
| content | jsonb |  |  |
| file_path | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| reference | text |  |  |
| version | integer |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `(private.is_member(business_id) AND CASE WHEN (kind = ANY (ARRAY['tech_pack'::text, 'measurement_chart'::text, 'production_sheet'::text])) THEN private.allowed(business_id, 'techpack'::text) WHEN (kind = 'qc_report'::text) THEN private.allowed(business_id, 'quality_read'::text) WHEN (kind = ANY (ARRAY['cost_sheet'::text, 'pricing_report'::text, 'quotation'::text, 'supplier_comparison'::text, 'purchase_order'::text])) THEN private.allowed(business_id, 'costing'::text) ELSE ((created_by = auth.uid()) OR ((kind = ANY (ARRAY['business_plan'::text, 'report'::text])) AND private.allowed(business_id, 'money_read'::text)) OR (kind = ANY (ARRAY['product_brief'::text, 'passport'::text]))) END)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `documents (business_id, created_at DESC)`
- `documents (business_id, id)` unique
- `documents (id)` unique

### feedback

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| customer_id | uuid |  |  |
| kind | text | yes |  |
| reason | text |  |  |
| rating | integer |  |  |
| detail | text | yes |  |
| received_on | date | yes | `CURRENT_DATE` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id)`
- `FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `feedback (business_id, created_at DESC)`
- `feedback (business_id, id)` unique
- `feedback (business_id, product_id)`
- `feedback (id)` unique

### financial_entries

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| kind | text | yes |  |
| description | text | yes |  |
| amount | numeric(14,2) | yes |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| basis | text | yes | `'estimated'::text` |
| entry_date | date | yes | `CURRENT_DATE` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'finance'::text)`
- SELECT: `private.allowed(business_id, 'money_read'::text)`
- UPDATE: `private.allowed(business_id, 'finance'::text)`

Indexes:
- `financial_entries (business_id, created_at DESC)`
- `financial_entries (business_id, id)` unique
- `financial_entries (id)` unique

### inspections

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| order_id | uuid | yes |  |
| inspection_type | text | yes | `'final'::text` |
| inspected_on | date | yes | `CURRENT_DATE` |
| inspected_qty | integer | yes |  |
| passed_qty | integer | yes |  |
| result | text | yes | `'pending'::text` |
| notes | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, order_id) REFERENCES production_orders(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'quality'::text)`
- SELECT: `private.allowed(business_id, 'quality_read'::text)`
- UPDATE: `private.allowed(business_id, 'quality'::text)`

Indexes:
- `inspections (business_id, created_at DESC)`
- `inspections (business_id, id)` unique
- `inspections (business_id, order_id, id)` unique
- `inspections (business_id, order_id)`
- `inspections (id)` unique

### inventory_items

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| size | text | yes | `''::text` |
| colour | text | yes | `''::text` |
| location | text | yes | `'Studio'::text` |
| reorder_level | integer | yes | `0` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `inventory_items (business_id, created_at DESC)`
- `inventory_items (business_id, id)` unique
- `inventory_items (business_id, product_id, size, colour, location)` unique
- `inventory_items (id)` unique

### inventory_movements

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| item_id | uuid | yes |  |
| kind | text | yes |  |
| quantity | integer | yes |  |
| note | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, item_id) REFERENCES inventory_items(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `inventory_movements (business_id, created_at DESC)`
- `inventory_movements (business_id, id)` unique
- `inventory_movements (business_id, item_id)`
- `inventory_movements (id)` unique

### invitations

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| email | text | yes |  |
| status | text | yes | `'pending'::text` |
| expires_at | timestamp with time zone | yes | `(now() + '14 days'::interval)` |
| created_by | uuid |  |  |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| roles | member_role[] | yes |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `(private.has_role(business_id, 'owner'::member_role) OR (private.has_role(business_id, 'administrator'::member_role) AND (NOT ('administrator'::member_role = ANY (roles)))))`
- SELECT: `private.allowed(business_id, 'admin'::text)`
- UPDATE: `private.allowed(business_id, 'admin'::text)`

Indexes:
- `invitations (id)` unique

### lesson_progress

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| user_id | uuid | yes | `auth.uid()` |
| lesson_slug | text | yes |  |
| completed | boolean | yes | `false` |
| exercise_notes | text |  |  |
| updated_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

Access rules (row level security):
- DELETE: `(user_id = auth.uid())`
- INSERT: `(user_id = auth.uid())`
- SELECT: `(user_id = auth.uid())`
- UPDATE: `(user_id = auth.uid())`

Indexes:
- `lesson_progress (id)` unique
- `lesson_progress (user_id, lesson_slug)` unique

### material_prices

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| material_id | uuid | yes |  |
| unit_price | numeric(14,4) | yes |  |
| currency | character(3) | yes |  |
| price_basis | text | yes |  |
| recorded_by | uuid |  | `auth.uid()` |
| recorded_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, material_id) REFERENCES materials(business_id, id) ON DELETE CASCADE`

Access rules (row level security):
- SELECT: `private.allowed(business_id, 'costing'::text)`

Indexes:
- `material_prices (business_id, material_id, recorded_at DESC)`
- `material_prices (id)` unique

### materials

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| category | text | yes | `'fabric'::text` |
| composition | text |  |  |
| weight_gsm | numeric(8,2) |  |  |
| width_cm | numeric(8,2) |  |  |
| colour | text |  |  |
| care | text |  |  |
| supplier_id | uuid |  |  |
| unit | text | yes | `'m'::text` |
| unit_price | numeric(14,4) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| price_basis | text | yes | `'estimated'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| code | text |  |  |
| finish | text |  |  |
| stretch | text |  |  |
| moq | numeric(12,2) |  |  |
| lead_time_days | integer |  |  |
| verification | text | yes | `'unverified'::text` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'material'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'material'::text)`

Indexes:
- `materials (business_id, created_at DESC)`
- `materials (business_id, id)` unique
- `materials (id)` unique

### measurement_points

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| version_id | uuid | yes |  |
| code | text | yes |  |
| name | text | yes |  |
| how_to_measure | text |  |  |
| tolerance | numeric(6,2) | yes | `0.5` |
| base_value | numeric(8,2) | yes |  |
| grade_step | numeric(6,2) | yes | `0` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, version_id) REFERENCES product_versions(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'design'::text)`
- INSERT: `private.allowed(business_id, 'design'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'design'::text)`

Indexes:
- `measurement_points (business_id, created_at DESC)`
- `measurement_points (business_id, id)` unique
- `measurement_points (business_id, version_id)`
- `measurement_points (id)` unique
- `measurement_points (version_id, code)` unique

### memberships

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| user_id | uuid | yes |  |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| roles | member_role[] | yes |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

Access rules (row level security):
- DELETE: `((user_id = auth.uid()) OR private.has_role(business_id, 'owner'::member_role) OR (private.has_role(business_id, 'administrator'::member_role) AND (NOT (roles && '{owner,administrator}'::member_role[]))))`
- INSERT: `private.has_role(business_id, 'owner'::member_role)`
- SELECT: `private.is_member(business_id)`
- UPDATE: `(private.has_role(business_id, 'owner'::member_role) OR (private.has_role(business_id, 'administrator'::member_role) AND (NOT (roles && '{owner,administrator}'::member_role[]))))`

Indexes:
- `memberships (business_id, user_id)` unique
- `memberships (id)` unique
- `memberships (user_id)`

### operations

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| version_id | uuid | yes |  |
| seq | integer | yes | `10` |
| name | text | yes |  |
| seam_type | text |  |  |
| stitch_type | text |  |  |
| stitches_per_inch | numeric(5,1) |  |  |
| minutes | numeric(10,3) | yes | `0` |
| rate_per_minute | numeric(14,4) | yes | `0` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, version_id) REFERENCES product_versions(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'costing'::text)`
- INSERT: `private.allowed(business_id, 'costing'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'costing'::text)`

Indexes:
- `operations (business_id, created_at DESC)`
- `operations (business_id, id)` unique
- `operations (business_id, version_id)`
- `operations (id)` unique

### passports

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| version_id | uuid | yes |  |
| code | text | yes | `replace((gen_random_uuid())::text, '-'::text, ''::text)` |
| status | text | yes | `'draft'::text` |
| public_fields | jsonb | yes | `'{}'::jsonb` |
| internal_notes | text |  |  |
| approved_by | uuid |  |  |
| approved_at | timestamp with time zone |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id, version_id) REFERENCES product_versions(business_id, product_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'passport'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'passport'::text)`

Indexes:
- `passports (business_id, created_at DESC)`
- `passports (business_id, id)` unique
- `passports (code)` unique
- `passports (id)` unique

### payments

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| sale_id | uuid | yes |  |
| amount | numeric(14,2) | yes |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| method | text |  |  |
| paid_on | date | yes | `CURRENT_DATE` |
| reference | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, sale_id) REFERENCES sales(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'money_read'::text)`
- SELECT: `private.allowed(business_id, 'money_read'::text)`
- UPDATE: `private.allowed(business_id, 'money_read'::text)`

Indexes:
- `payments (business_id, created_at DESC)`
- `payments (business_id, id)` unique
- `payments (business_id, sale_id)`
- `payments (id)` unique

### po_lines

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| po_id | uuid | yes |  |
| material_id | uuid |  |  |
| description | text | yes |  |
| quantity | numeric(12,4) | yes |  |
| unit | text | yes | `'unit'::text` |
| unit_price | numeric(14,4) | yes |  |
| line_total | numeric(14,2) |  | `round((quantity * unit_price), 2)` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, material_id) REFERENCES materials(business_id, id)`
- `FOREIGN KEY (business_id, po_id) REFERENCES purchase_orders(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'production'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'production'::text)`

Indexes:
- `po_lines (business_id, created_at DESC)`
- `po_lines (business_id, id)` unique
- `po_lines (business_id, po_id)`
- `po_lines (id)` unique

### pricing_defaults

| Column | Type | Required | Default |
|---|---|---|---|
| business_id | uuid | yes |  |
| pricing_method | text | yes | `'markup'::text` |
| wholesale_markup | numeric(8,4) | yes | `2` |
| retail_markup | numeric(8,4) | yes | `2` |
| target_wholesale_margin | numeric(6,3) |  |  |
| target_retail_margin | numeric(6,3) |  |  |
| overhead_per_unit | numeric(14,2) | yes | `0` |
| planned_units_per_month | integer |  |  |
| updated_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`

Access rules (row level security):
- INSERT: `private.allowed(business_id, 'finance'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'finance'::text)`

Indexes:
- `pricing_defaults (business_id)` unique

### pricing_scenarios

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| cost_sheet_id | uuid | yes |  |
| name | text | yes |  |
| inputs | jsonb | yes |  |
| results | jsonb | yes |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, cost_sheet_id) REFERENCES cost_sheets(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'finance'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'finance'::text)`

Indexes:
- `pricing_scenarios (business_id, created_at DESC)`
- `pricing_scenarios (business_id, id)` unique
- `pricing_scenarios (id)` unique

### product_versions

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| version_no | integer | yes |  |
| status | text | yes | `'draft'::text` |
| design_spec | text |  |  |
| construction_spec | text |  |  |
| material_spec | text |  |  |
| technical_spec | text |  |  |
| care_instructions | text |  |  |
| notes | text |  |  |
| base_size | text |  |  |
| size_range | text |  |  |
| approved_by | uuid |  |  |
| approved_at | timestamp with time zone |  |  |
| approval_note | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| colour_spec | text |  |  |
| label_trim_spec | text |  |  |
| packaging_spec | text |  |  |
| measurement_unit | text | yes |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'design'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'design'::text)`

Indexes:
- `product_versions (business_id, created_at DESC)`
- `product_versions (business_id, id)` unique
- `product_versions (business_id, product_id, id)` unique
- `product_versions (business_id, product_id)`
- `product_versions (id)` unique
- `product_versions (product_id, version_no)` unique

### production_events

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| order_id | uuid | yes |  |
| stage | text | yes |  |
| note | text |  |  |
| units_done | integer |  |  |
| occurred_on | date | yes | `CURRENT_DATE` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, order_id) REFERENCES production_orders(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'production'::text)`

Indexes:
- `production_events (business_id, created_at DESC)`
- `production_events (business_id, id)` unique
- `production_events (id)` unique

### production_orders

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| number | text | yes |  |
| product_id | uuid | yes |  |
| version_id | uuid | yes |  |
| manufacturer_id | uuid |  |  |
| quantity | integer | yes |  |
| status | text | yes | `'planned'::text` |
| stage | text | yes | `'preparation'::text` |
| start_date | date |  |  |
| due_date | date |  |  |
| materials_confirmed | boolean | yes | `false` |
| notes | text |  |  |
| approved_by | uuid |  |  |
| approved_at | timestamp with time zone |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| completed_on | date |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id, version_id) REFERENCES product_versions(business_id, product_id, id)`
- `FOREIGN KEY (business_id, manufacturer_id) REFERENCES suppliers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'production'::text)`

Indexes:
- `production_orders (business_id, created_at DESC)`
- `production_orders (business_id, id)` unique
- `production_orders (business_id, number)` unique
- `production_orders (business_id, product_id)`
- `production_orders (id)` unique

### products

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| collection_id | uuid |  |  |
| name | text | yes |  |
| sku | text | yes |  |
| category | text |  |  |
| collection_role | text |  |  |
| concept | text |  |  |
| description | text |  |  |
| target_retail_price | numeric(14,2) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| status | text | yes | `'concept'::text` |
| image_path | text |  |  |
| clo3d_reference | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| target_customer | text |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, collection_id) REFERENCES collections(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'design'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'design'::text)`

Indexes:
- `products (business_id, created_at DESC)`
- `products (business_id, id)` unique
- `products (business_id, sku)` unique
- `products (id)` unique

### profiles

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes |  |
| email | text |  |  |
| full_name | text |  |  |
| phone | text |  |  |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |

Foreign keys:
- `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`

Access rules (row level security):
- INSERT: `(id = auth.uid())`
- SELECT: `((id = auth.uid()) OR (EXISTS ( SELECT 1 FROM memberships m WHERE ((m.user_id = profiles.id) AND private.is_member(m.business_id)))))`
- UPDATE: `(id = auth.uid())`

Indexes:
- `profiles (id)` unique

### purchase_orders

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| number | text | yes |  |
| supplier_id | uuid | yes |  |
| quotation_id | uuid |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| status | text | yes | `'draft'::text` |
| expected_on | date |  |  |
| terms | text |  |  |
| notes | text |  |  |
| total | numeric(14,2) | yes | `0` |
| approved_by | uuid |  |  |
| approved_at | timestamp with time zone |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| revision_of | uuid |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, revision_of) REFERENCES purchase_orders(business_id, id)`
- `FOREIGN KEY (business_id, supplier_id, quotation_id) REFERENCES quotations(business_id, supplier_id, id)`
- `FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `(private.allowed(business_id, 'production'::text) OR private.allowed(business_id, 'finance'::text))`

Indexes:
- `purchase_orders (business_id, created_at DESC)`
- `purchase_orders (business_id, id)` unique
- `purchase_orders (business_id, number)` unique
- `purchase_orders (id)` unique

### quotations

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| supplier_id | uuid | yes |  |
| product_id | uuid |  |  |
| reference | text |  |  |
| description | text | yes |  |
| quantity | numeric(12,2) | yes |  |
| unit | text | yes | `'unit'::text` |
| unit_price | numeric(14,4) | yes |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| lead_time_days | integer |  |  |
| valid_until | date |  |  |
| terms | text |  |  |
| status | text | yes | `'received'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| received_on | date |  | `CURRENT_DATE` |
| delivery_cost | numeric(14,2) |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)`
- `FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'production'::text)`

Indexes:
- `quotations (business_id, created_at DESC)`
- `quotations (business_id, id)` unique
- `quotations (business_id, supplier_id, id)` unique
- `quotations (id)` unique

### research_notes

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| title | text | yes |  |
| topic | text | yes | `'market'::text` |
| finding | text | yes |  |
| source_name | text |  |  |
| source_url | text |  |  |
| observed_on | date |  |  |
| evidence | text | yes | `'research'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| competitor_name | text |  |  |
| product_category | text |  |  |
| observed_price | numeric(14,2) |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| confidence | text |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `research_notes (business_id, created_at DESC)`
- `research_notes (business_id, id)` unique
- `research_notes (id)` unique

### sale_items

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| sale_id | uuid | yes |  |
| product_id | uuid | yes |  |
| size | text |  |  |
| colour | text |  |  |
| quantity | integer | yes |  |
| unit_price | numeric(14,2) | yes |  |
| line_total | numeric(14,2) |  | `round(((quantity)::numeric * unit_price), 2)` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id) REFERENCES products(business_id, id)`
- `FOREIGN KEY (business_id, sale_id) REFERENCES sales(business_id, id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'sales'::text)`
- INSERT: `private.allowed(business_id, 'sales'::text)`
- SELECT: `private.allowed(business_id, 'money_read'::text)`
- UPDATE: `private.allowed(business_id, 'sales'::text)`

Indexes:
- `sale_items (business_id, created_at DESC)`
- `sale_items (business_id, id)` unique
- `sale_items (business_id, product_id)`
- `sale_items (business_id, sale_id)`
- `sale_items (id)` unique

### sales

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| number | text | yes |  |
| customer_id | uuid |  |  |
| channel | text |  |  |
| sale_date | date | yes | `CURRENT_DATE` |
| due_date | date |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| status | text | yes | `'draft'::text` |
| total | numeric(14,2) | yes | `0` |
| notes | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'sales'::text)`
- SELECT: `private.allowed(business_id, 'money_read'::text)`
- UPDATE: `private.allowed(business_id, 'sales'::text)`

Indexes:
- `sales (business_id, created_at DESC)`
- `sales (business_id, customer_id)`
- `sales (business_id, id)` unique
- `sales (business_id, number)` unique
- `sales (id)` unique

### samples

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| product_id | uuid | yes |  |
| version_id | uuid | yes |  |
| sample_type | text | yes |  |
| status | text | yes | `'requested'::text` |
| requested_on | date |  | `CURRENT_DATE` |
| due_on | date |  |  |
| fit_notes | text |  |  |
| corrections | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| reference | text |  |  |
| supplier_id | uuid |  |  |
| decision_note | text |  |  |
| decided_by | uuid |  |  |
| decided_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, product_id, version_id) REFERENCES product_versions(business_id, product_id, id)`
- `FOREIGN KEY (business_id, supplier_id) REFERENCES suppliers(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'design'::text)`
- SELECT: `private.allowed(business_id, 'techpack'::text)`
- UPDATE: `private.allowed(business_id, 'design'::text)`

Indexes:
- `samples (business_id, created_at DESC)`
- `samples (business_id, id)` unique
- `samples (id)` unique

### strategy_items

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| quadrant | text | yes |  |
| statement | text | yes |  |
| evidence | text | yes | `'assumption'::text` |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `strategy_items (business_id, created_at DESC)`
- `strategy_items (business_id, id)` unique
- `strategy_items (id)` unique

### supplier_payments

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| po_id | uuid | yes |  |
| amount | numeric(14,2) | yes |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| paid_on | date | yes | `CURRENT_DATE` |
| method | text |  |  |
| reference | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (business_id, po_id) REFERENCES purchase_orders(business_id, id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'finance'::text)`
- SELECT: `private.allowed(business_id, 'costing'::text)`
- UPDATE: `private.allowed(business_id, 'finance'::text)`

Indexes:
- `supplier_payments (business_id, po_id)`
- `supplier_payments (id)` unique

### suppliers

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| name | text | yes |  |
| kind | text | yes | `'supplier'::text` |
| contact_person | text |  |  |
| email | text |  |  |
| phone | text |  |  |
| location | text |  |  |
| services | text |  |  |
| moq | integer |  |  |
| lead_time_days | integer |  |  |
| rating | integer |  |  |
| verification | text | yes | `'unverified'::text` |
| verification_note | text |  |  |
| notes | text |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |
| website | text |  |  |
| address | text |  |  |
| country | text |  |  |
| payment_terms | text |  |  |
| currency | character(3) | yes | `'ZAR'::bpchar` |
| status | text | yes | `'active'::text` |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'production'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'production'::text)`

Indexes:
- `suppliers (business_id, created_at DESC)`
- `suppliers (business_id, id)` unique
- `suppliers (id)` unique

### tasks

| Column | Type | Required | Default |
|---|---|---|---|
| id | uuid | yes | `gen_random_uuid()` |
| business_id | uuid | yes |  |
| title | text | yes |  |
| detail | text |  |  |
| due_date | date |  |  |
| priority | text | yes | `'normal'::text` |
| status | text | yes | `'open'::text` |
| assignee_id | uuid |  |  |
| created_by | uuid |  | `auth.uid()` |
| created_at | timestamp with time zone | yes | `now()` |
| updated_at | timestamp with time zone | yes | `now()` |
| deleted_at | timestamp with time zone |  |  |

Foreign keys:
- `FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`
- `FOREIGN KEY (assignee_id) REFERENCES profiles(id)`
- `FOREIGN KEY (created_by) REFERENCES auth.users(id)`

Access rules (row level security):
- DELETE: `private.allowed(business_id, 'admin'::text)`
- INSERT: `private.allowed(business_id, 'work'::text)`
- SELECT: `private.allowed(business_id, 'read'::text)`
- UPDATE: `private.allowed(business_id, 'work'::text)`

Indexes:
- `tasks (business_id, created_at DESC)`
- `tasks (business_id, id)` unique
- `tasks (id)` unique
