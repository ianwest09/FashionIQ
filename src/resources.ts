// Field and column definitions for schema-driven screens.
import type { FieldDef } from './ui/kit';
import type { ResourceProps } from './ui/Resource';

export const EVIDENCE = ['verified', 'user_info', 'research', 'assumption', 'estimate'];
export const PRICE_BASIS = ['estimated', 'quoted', 'confirmed', 'actual'];
export const CURRENCIES = ['ZAR', 'USD', 'EUR', 'GBP', 'BWP', 'NAD', 'KES', 'NGN', 'CNY', 'INR'];

type F = FieldDef;
const t = (name: string, label: string, extra: Partial<F> = {}): F => ({ name, label, ...extra });
const ta = (name: string, label: string, extra: Partial<F> = {}) => t(name, label, { type: 'textarea', ...extra });
const n = (name: string, label: string, extra: Partial<F> = {}) => t(name, label, { type: 'number', ...extra });
const d = (name: string, label: string, extra: Partial<F> = {}) => t(name, label, { type: 'date', ...extra });
const s = (name: string, label: string, options: F['options'], extra: Partial<F> = {}) => t(name, label, { type: 'select', options, ...extra });
const req = { required: true };
const cur = (def = 'ZAR') => s('currency', 'Currency', CURRENCIES, { required: true, def });
const evidence = (def: string) => s('evidence', 'How do you know this?', EVIDENCE, { required: true, def });

type R = Omit<ResourceProps, 'match' | 'fixed'>;
export const R = {
  personas: { table: 'customer_personas', title: 'Customer profiles', noun: 'Profile', area: 'work',
    fields: [t('name', 'Profile name', req), ta('demographics', 'Demographics (age, life stage, income)'), ta('lifestyle', 'Lifestyle, interests, attitude'),
      t('geography', 'Location and climate'), ta('needs', 'Needs and frustrations'), ta('buying_behaviour', 'How and where they buy'),
      n('price_min', 'Comfortable price from'), n('price_max', 'Comfortable price to'), cur(), evidence('assumption')],
    columns: [{ key: 'name', label: 'Profile' }, { key: 'needs', label: 'Needs' }, { key: 'price_max', label: 'Up to', kind: 'money' }, { key: 'evidence', label: 'Basis', kind: 'badge' }] } as R,
  research: { table: 'research_notes', title: 'Market research', noun: 'Finding', area: 'work',
    empty: 'No research yet. Record competitor prices, demand signals and conversations, each with its source.',
    fields: [t('title', 'Title', req), s('topic', 'Topic', ['market', 'competitor', 'customer', 'trend', 'material', 'regulation'], { required: true, def: 'market' }),
      ta('finding', 'What you found', req), t('competitor_name', 'Competitor'), t('product_category', 'Product category'), n('observed_price', 'Observed price'), cur(), s('confidence', 'Confidence', ['low', 'medium', 'high']), t('source_name', 'Source (who or where)'), t('source_url', 'Source link', { type: 'url' }), d('observed_on', 'Observed on'), evidence('research')],
    columns: [{ key: 'title', label: 'Finding' }, { key: 'topic', label: 'Topic', kind: 'badge' }, { key: 'source_name', label: 'Source' }, { key: 'evidence', label: 'Basis', kind: 'badge' }] } as R,
  strategy: { table: 'strategy_items', title: 'Strategy & SWOT', noun: 'Item', area: 'work',
    fields: [s('quadrant', 'Type', ['strength', 'weakness', 'opportunity', 'threat', 'goal'], req), ta('statement', 'Statement', req), evidence('assumption')],
    columns: [{ key: 'quadrant', label: 'Type', kind: 'badge' }, { key: 'statement', label: 'Statement' }, { key: 'evidence', label: 'Basis', kind: 'badge' }] } as R,
  finance: { table: 'financial_entries', title: 'Financial plan', noun: 'Figure', area: 'finance', empty: 'No figures yet (or your role cannot see finances).',
    fields: [s('kind', 'Type', ['startup_cost', 'monthly_fixed_cost', 'monthly_revenue_forecast', 'cash_on_hand', 'funding', 'expense'], req), t('description', 'Description', req),
      n('amount', 'Amount', req), cur(), s('basis', 'How firm is it?', PRICE_BASIS, { required: true, def: 'estimated' }), d('entry_date', 'Date')],
    columns: [{ key: 'description', label: 'Description' }, { key: 'kind', label: 'Type', kind: 'badge' }, { key: 'amount', label: 'Amount', kind: 'money' }, { key: 'basis', label: 'Basis', kind: 'badge' }] } as R,
  collections: { table: 'collections', title: 'Collections', noun: 'Collection', area: 'brand',
    fields: [t('name', 'Name', req), t('code', 'Collection code'), t('season', 'Season'), n('year', 'Year'), ta('objective', 'Objective (specific and measurable)'), ta('target_customer', 'Target customer'),
      n('price_min', 'Price from'), n('price_max', 'Price to'), cur(), t('palette', 'Colour palette'), t('key_shapes', 'Key shapes'),
      d('design_deadline', 'Design deadline'), d('production_deadline', 'Production deadline'), d('launch_date', 'Launch date'),
      s('status', 'Status', ['concept', 'development', 'sampling', 'production', 'launched', 'archived'], { required: true, def: 'concept' })],
    columns: [{ key: 'name', label: 'Collection' }, { key: 'season', label: 'Season' }, { key: 'launch_date', label: 'Launch', kind: 'date' }, { key: 'status', label: 'Status', kind: 'badge' }] } as R,
  suppliers: { table: 'suppliers', title: 'Suppliers & manufacturers', noun: 'Supplier', area: 'production', order: 'name',
    empty: 'No suppliers yet. FASHION IQ never invents suppliers: add ones you have contacted.',
    fields: [t('name', 'Name', req), s('kind', 'Type', ['supplier', 'manufacturer'], { required: true, def: 'supplier' }), t('contact_person', 'Contact person'),
      t('email', 'Email', { type: 'email' }), t('phone', 'Phone'), t('website', 'Website'), ta('address', 'Address'), t('location', 'City or area'), t('country', 'Country'), t('services', 'Materials or services (CMT, full package…)'),
      n('moq', 'Minimum order quantity'), n('lead_time_days', 'Lead time (days)'), t('payment_terms', 'Payment terms'), cur(), s('status', 'Status', ['active', 'inactive', 'under_review'], { required: true, def: 'active' }), s('rating', 'Your rating', ['1', '2', '3', '4', '5']),
      s('verification', 'Verification', ['unverified', 'verified'], { required: true, def: 'unverified' }), t('verification_note', 'How was it verified?'), ta('notes', 'Notes')],
    columns: [{ key: 'name', label: 'Name' }, { key: 'kind', label: 'Type', kind: 'badge' }, { key: 'lead_time_days', label: 'Lead (days)' }, { key: 'moq', label: 'MOQ' }, { key: 'status', label: 'Status', kind: 'badge' }, { key: 'verification', label: 'Verified', kind: 'badge' }] } as R,
  materials: { table: 'materials', title: 'Materials library', noun: 'Material', area: 'material', order: 'name',
    fields: [t('name', 'Name', req), t('code', 'Material code'), s('category', 'Category', ['fabric', 'trim', 'label', 'packaging', 'other'], { required: true, def: 'fabric' }), t('composition', 'Composition'),
      n('weight_gsm', 'Weight (gsm)'), n('width_cm', 'Width (cm)'), t('colour', 'Colour'), t('finish', 'Finish'), t('stretch', 'Stretch'), n('moq', 'Minimum order quantity'), n('lead_time_days', 'Lead time (days)'), s('unit', 'Unit', ['m', 'yd', 'kg', 'piece', 'cone', 'set'], { required: true, def: 'm' }),
      n('unit_price', 'Price per unit'), cur(), s('price_basis', 'Price is', PRICE_BASIS, { required: true, def: 'estimated' }), s('verification', 'Verification', ['unverified', 'verified'], { required: true, def: 'unverified' }), ta('care', 'Care')],
    columns: [{ key: 'name', label: 'Material' }, { key: 'composition', label: 'Composition' }, { key: 'unit_price', label: 'Price', kind: 'money' }, { key: 'price_basis', label: 'Basis', kind: 'badge' }] } as R,
  customers: { table: 'customers', title: 'Customers', noun: 'Customer', area: 'sales', order: 'name', empty: 'No customers yet (or your role cannot see them).',
    fields: [t('name', 'Name', req), s('kind', 'Type', ['retail', 'wholesale'], { required: true, def: 'retail' }), t('email', 'Email', { type: 'email' }), t('phone', 'Phone'), t('city', 'City'),
      { name: 'marketing_consent', label: 'Agreed to receive marketing', type: 'checkbox' }, ta('notes', 'Notes')],
    columns: [{ key: 'name', label: 'Name' }, { key: 'kind', label: 'Type', kind: 'badge' }, { key: 'city', label: 'City' }, { key: 'phone', label: 'Phone' }] } as R,
  tasks: { table: 'tasks', title: 'Tasks', noun: 'Task', area: 'work',
    fields: [t('title', 'Task', req), ta('detail', 'Detail'), d('due_date', 'Due'), s('priority', 'Priority', ['low', 'normal', 'high'], { required: true, def: 'normal' }), s('status', 'Status', ['open', 'done'], { required: true, def: 'open' })],
    columns: [{ key: 'title', label: 'Task' }, { key: 'due_date', label: 'Due', kind: 'date' }, { key: 'priority', label: 'Priority', kind: 'badge' }, { key: 'status', label: 'Status', kind: 'badge' }] } as R,
};
export const fieldHelpers = { t, ta, n, d, s, cur };
