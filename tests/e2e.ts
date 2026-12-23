// Browser walkthrough on a phone-sized screen against the local emulator. Run: npm run test:e2e
import chromium from '@sparticuz/chromium';
import puppeteer, { type ElementHandle, type Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startEmulator } from './emulator';

const shots = 'tests/artifacts'; mkdirSync(shots, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
process.env.VITE_SUPABASE_URL = 'http://localhost:54321';
const { db, server } = await startEmulator();
const vite = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await vite.listen();
const APP = 'http://localhost:5199/';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
const errors: string[] = [];

async function newPage(width = 393, height = 851) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? d.defaultValue() : undefined));
  page.on('pageerror', (e) => errors.push(String(e)));
  return page;
}
async function until<T>(what: string, fn: () => Promise<T>, ms = 8000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v as NonNullable<T>; } catch { /* re-render */ } await sleep(80); }
  throw new Error(`Timed out waiting for ${what}`);
}
const body = (p: Page) => p.evaluate(() => document.body.innerText);
const sees = (p: Page, text: string) => until(`text "${text}"`, async () => (await body(p)).toLowerCase().includes(text.toLowerCase()));
async function click(p: Page, text: string, scope?: string) {
  await until(`button "${text}"${scope ? ` in ${scope}` : ''}`, () => p.evaluate((text, scope) => {
    const roots = scope ? [...document.querySelectorAll('.card,.modal')].filter((c) => c.querySelector(':scope > .card-head h2')?.textContent?.startsWith(scope)) : [document.body];
    for (const r of roots) {
      const el = [...r.querySelectorAll<HTMLElement>('button,a,label.button')].find((e) => e.textContent!.trim().startsWith(text) && e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
      if (el) { el.click(); return true; }
    }
    return false;
  }, text, scope));
  await sleep(120);
}
/** Fill the form in the card/modal titled `scope` (or the first form), then submit it. */
async function form(p: Page, scope: string | null, values: Record<string, string | boolean>, submit = true) {
  const root = await until(`form in ${scope}`, async () => (await p.evaluateHandle((scope) => {
    if (!scope) return document.querySelector('form');
    return [...document.querySelectorAll('.card,.modal')].find((c) => c.querySelector(':scope > .card-head h2')?.textContent?.startsWith(scope))?.querySelector('form') ?? null;
  }, scope)).asElement() as ElementHandle<Element> | null);
  for (const [name, value] of Object.entries(values)) {
    const el = await until(`field ${name}`, () => root.$(`[name="${name}"]`));
    const tag = await el.evaluate((e) => (e as HTMLInputElement).tagName + ':' + (e as HTMLInputElement).type);
    if (tag.startsWith('SELECT')) {
      const v = await until(`option ${value} of ${name}`, () => el.evaluate((e, want) => [...(e as HTMLSelectElement).options].find((o) => o.value === want || o.text.startsWith(want as string))?.value, value));
      await el.select(v);
    } else if (tag.endsWith('checkbox')) { await el.evaluate((e) => (e as HTMLInputElement).click()); }
    else await el.evaluate((e, v) => {
      const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(e, v);
      e.dispatchEvent(new Event('input', { bubbles: true }));
    }, value as string);
  }
  if (submit) {
    await (await root.$('.form-foot button'))!.evaluate((b) => (b as HTMLButtonElement).click());
    await sleep(450);
    const alert = await p.evaluate(() => [...document.querySelectorAll('.alert')].map((a) => a.textContent).join(' | '));
    assert.equal(alert, '', `error after submitting ${scope}: ${alert}`);
  }
}
const go = async (p: Page, hash: string) => { await p.goto(`${APP}#${hash}`); await sleep(350); };
const shot = (p: Page, n: string) => p.screenshot({ path: `${shots}/${n}.png` as `${string}.png` });
const noSideScroll = async (p: Page, where: string) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 1, `${where} scrolls sideways by ${over}px`);
};
const step = (s: string) => console.log('✓', s);

let p!: Page;
try {
  p = await newPage();
  await p.goto(APP); await sees(p, 'Sign in'); await shot(p, '01-signin');
  await click(p, 'Create account'); await form(p, null, { full_name: 'Thandi M', email: 'thandi@example.test', password: 'long-password', confirm: 'long-password' });
  await sees(p, 'Set up your business'); await form(p, null, { name: 'Test Atelier' }); await sees(p, 'Decision Centre'); step('register and create business');

  // A generated square stands in for a logo file.
  await go(p, '/settings'); await sees(p, 'Documents and branding');
  const logo = `${shots}/logo.png`;
  writeFileSync(logo, Buffer.from((await p.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 80, height: 40 }); const x = c.getContext('2d')!; x.fillStyle = '#1b2a41'; x.fillRect(0, 0, 80, 40); return c.toDataURL('image/png'); })).split(',')[1], 'base64'));
  await (await p.$('input[name="logo"]') as ElementHandle<HTMLInputElement>).uploadFile(logo);
  await sees(p, 'Remove logo');
  await form(p, 'Documents and branding', { document_prefix: 'ta', default_payment_terms: '50% deposit, balance on delivery', document_footer: 'Thank you for supporting local makers.', brand_accent: '#336655' });
  await form(p, 'Pricing defaults', { overhead_per_unit: '35' }); await sees(p, 'Pricing defaults saved');
  await shot(p, '02a-settings'); await noSideScroll(p, 'settings');
  await p.reload(); await sees(p, 'Documents and branding');
  assert.equal(await p.$eval('[name="document_prefix"]', (e) => (e as HTMLInputElement).value), 'TA'); step('settings: logo, numbering, footer, payment terms, pricing defaults');
  await go(p, '/products?tab=Materials'); await click(p, '+ Material'); await form(p, 'New material', { name: 'Cotton twill', composition: '100% cotton', unit_price: '77.70' });

  await go(p, '/business'); await form(p, 'Business builder', { description: 'Linen womenswear', target_market: 'Working women in Cape Town' });
  await go(p, '/business?tab=Research'); await click(p, '+ Finding'); await form(p, 'New finding', { title: 'Market visit', finding: 'Linen dresses seen on two stalls', source_name: 'Own visit' });
  await go(p, '/business?tab=Finances'); await click(p, '+ Figure'); await form(p, 'New figure', { kind: 'monthly_fixed_cost', description: 'Studio rent', amount: '4500' });
  await go(p, '/business?tab=Finances'); await sees(p, 'Cash runs out'); await p.type('input[name="planned_units"]', '90'); await sees(p, 'R50.00');
  await click(p, 'Use for new cost sheets'); await sees(p, 'currently start with R50.00'); await noSideScroll(p, 'finances'); await p.screenshot({ path: `${shots}/02b-finances.png`, fullPage: true });
  // Put the earlier default back so the worked costing example below stays the same.
  await go(p, '/settings'); await form(p, 'Pricing defaults', { overhead_per_unit: '35' }); step('overhead per garment and cash flow plan');
  await go(p, '/business?tab=Reality+Check'); await sees(p, 'Missing information'); await noSideScroll(p, 'reality check'); await shot(p, '03-reality');
  await click(p, 'Save as report'); await sees(p, 'Print / Save as PDF'); step('business intelligence and reality check report');

  await go(p, '/production?tab=Suppliers'); await click(p, '+ Supplier'); await form(p, 'New supplier', { name: 'Test CMT', kind: 'manufacturer', lead_time_days: '14' });
  await go(p, '/products'); await click(p, '+ Product'); await form(p, 'New product', { name: 'Wrap Dress', sku: 'WD-01', category: 'Dress' });
  await click(p, 'Wrap Dress'); await click(p, '+ Start version 1'); await sees(p, 'Version 1 specification');
  await form(p, 'Version 1 specification', { design_spec: 'Midi wrap dress', construction_spec: 'French seams', care_instructions: 'Cold wash', size_range: 'S,M,L', base_size: 'M' });
  await click(p, 'Materials'); await click(p, '+ Line'); await form(p, 'New line', { component: 'Linen shell', consumption: '2.5', wastage_pct: '4', unit_price: '89.90' }); await sees(p, 'R233.74');
  await click(p, 'Construction'); await click(p, '+ Operation'); await form(p, 'New operation', { name: 'Sew', seam_type: 'French', stitch_type: '301', minutes: '42.5', rate_per_minute: '1.35' }); await sees(p, 'R57.38');
  await click(p, 'Measurements'); await click(p, '+ Point'); await form(p, 'New point', { code: 'A', name: 'Chest', base_value: '50', grade_step: '2.5' }); await sees(p, '47.5');
  await click(p, 'Validator'); await sees(p, 'required checks pass'); await shot(p, '04-validator'); await noSideScroll(p, 'validator');
  await click(p, 'Submit for approval'); await sees(p, 'In review'); await click(p, 'Approve'); await sees(p, 'Changes need a new version'); await shot(p, '05-product'); step('product, BOM, construction, grading, approval');
  await click(p, 'Samples'); await click(p, '+ Sample'); await form(p, 'New sample', { reference: 'S-1', sample_type: 'pre_production', status: 'approved' }); await sees(p, 'S-1'); step('approved sample');

  await go(p, '/costing'); await form(p, 'New cost sheet', { version_id: 'Wrap Dress', retail_markup: '2.2' });
  await sees(p, 'R326.12'); await sees(p, 'R1 434.93'); await shot(p, '06-costsheet'); await noSideScroll(p, 'cost sheet');
  await click(p, 'Approve costs'); await sees(p, 'Frozen');
  await click(p, 'What-if'); await sees(p, 'What-if simulator');
  await p.evaluate(() => { const i = [...document.querySelectorAll('label')].find((l) => l.textContent!.startsWith('Discount'))!.querySelector('input')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, '50'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sees(p, 'R717.47'); await shot(p, '07-whatif'); step('costing, approval, what-if');

  await go(p, '/production?tab=Quotations');
  for (const price of ['92.50', '88.00']) { await click(p, '+ Quotation'); await form(p, 'New quotation', { supplier_id: 'Test CMT', description: 'Linen per metre', quantity: '100', unit: 'm', unit_price: price }); }
  await sees(p, 'Comparison: Linen per metre'); step('quotations and comparison');

  await go(p, '/production?tab=Purchase+orders'); await form(p, 'New purchase order', { supplier_id: 'Test CMT' }); await sees(p, 'TA-PO-0001');
  await click(p, '+ Line'); await form(p, 'New line', { description: 'Linen', quantity: '100', unit_price: '89.90' }); await sees(p, 'R8 990.00');
  await click(p, 'Request approval'); await click(p, 'Approve'); await click(p, 'Mark as issued'); await sees(p, 'Issued');
  await form(p, 'Supplier payments', { amount: '990' }); await sees(p, 'outstanding R8 000.00'); await shot(p, '07b-po'); await noSideScroll(p, 'purchase order');
  await click(p, 'Revise'); await sees(p, 'Draft'); await sees(p, 'Linen'); step('purchase order approval, payment, revision');

  await go(p, '/production'); await form(p, 'Plan production', { version_id: 'Wrap Dress', manufacturer_id: 'Test CMT', quantity: '20', due_date: '2027-03-01' });
  await sees(p, 'Production Risk Monitor'); await sees(p, 'Materials not confirmed');
  await click(p, 'Request approval'); await click(p, 'Approve production'); await click(p, 'Start production'); await sees(p, 'In progress');
  await click(p, '+ Inspection'); await form(p, 'New inspection', { inspected_qty: '20', passed_qty: '18', result: 'conditional' });
  await click(p, '+ Defect'); await form(p, 'New defect', { inspection_id: 'Final', category: 'seams_stitching', description: 'Skipped stitches', quantity: '2' });
  await sees(p, 'Skipped stitches'); await shot(p, '08-production'); await noSideScroll(p, 'production'); step('production, risk monitor, QC');

  await go(p, '/customers'); await click(p, '+ Customer'); await form(p, 'New customer', { name: 'Lerato' });
  await go(p, '/customers?tab=Sales'); await form(p, 'New sale', { customer_id: 'Lerato' });
  await click(p, '+ Item'); await form(p, 'New item', { product_id: 'Wrap Dress', quantity: '2', unit_price: '1450' }); await sees(p, 'R2 900.00');
  await click(p, 'Confirm sale'); await sees(p, 'Record payment'); await form(p, 'Payments', { amount: '1000' }); await sees(p, 'R1 900.00');
  await go(p, '/customers?tab=Inventory'); await form(p, 'Add variant', { product_id: 'Wrap Dress', size: 'M', colour: 'Ivory' }); await form(p, 'Record stock movement', { item_id: 'Wrap Dress', kind: 'production_in', quantity: '18' });
  await until('stock 18', () => p.evaluate(() => document.querySelector('td[data-label="On hand"]')?.textContent?.startsWith('18')));
  await go(p, '/customers?tab=Feedback'); await click(p, '+ Feedback'); await form(p, 'New feedback', { product_id: 'Wrap Dress', kind: 'return', reason: 'too small', detail: 'Tight at chest' });
  await go(p, '/customers?tab=Performance'); await sees(p, 'Return rate 50.0%'); step('customers, sales, payments, stock, failure analysis');

  await go(p, '/passports'); await form(p, 'New passport', { version_id: 'Wrap Dress' }); await sees(p, 'Public fields');
  await click(p, 'Publish'); const link = await until('public link', () => p.evaluate(() => document.querySelector<HTMLAnchorElement>('.qr a[target]')?.href));
  await shot(p, '09-passport');
  const anon = await newPage(); await anon.goto(link); await sees(anon, 'Digital Garment Passport'); await sees(anon, 'Linen shell');
  assert.ok(!(await body(anon)).includes('89.90'), 'cost leaked'); await shot(anon, '10-public'); step('passport publish, QR, anonymous view');

  // Every document type: identity, logo, reference, date, version, subject and approval.
  const first = async (sql: string) => (await db.query<{ id: string }>(sql)).rows[0]?.id;
  await go(p, '/costing?tab=What-if+simulator'); await sees(p, 'Saved scenarios');
  await p.type('input[placeholder="Scenario name"]', 'Base plan'); await click(p, 'Save scenario'); await sees(p, 'Report');
  const outputs: [string, string, string | undefined][] = [
    ['business_plan', 'BP', 'current'], ['report', 'RP', await first('select id from assessments limit 1')], ['product_brief', 'PB', await first('select id from products limit 1')],
    ['tech_pack', 'TP', await first('select id from product_versions limit 1')], ['measurement_chart', 'MC', await first('select id from product_versions limit 1')],
    ['cost_sheet', 'CS', await first('select id from cost_sheets limit 1')], ['pricing_report', 'PS', await first('select id from pricing_scenarios limit 1')],
    ['quotation', 'QT', await first('select id from quotations limit 1')], ['supplier_comparison', 'SC', await first('select id from quotations limit 1')],
    ['purchase_order', 'PO', await first(`select id from purchase_orders where number='TA-PO-0001'`)], ['production_sheet', 'MS', await first('select id from production_orders limit 1')],
    ['qc_report', 'QC', await first('select id from production_orders limit 1')], ['passport', 'GP', await first('select id from passports limit 1')],
  ];
  for (const [kind, code, id] of outputs) {
    assert.ok(id, `no record for ${kind}`);
    await go(p, `/doc/${kind}/${id}`); await sees(p, `TA-${code}-0001`);
    const text = (await body(p)).toLowerCase();
    for (const part of ['test atelier', 'reference', 'date', 'version', 'approval', 'thank you for supporting local makers']) assert.ok(text.includes(part), `${kind} is missing ${part}`);
    await until(`logo on ${kind}`, () => p.evaluate(() => (document.querySelector('.doc-logo') as HTMLImageElement | null)?.naturalWidth));
    await noSideScroll(p, kind);
    if (kind === 'purchase_order') {
      await shot(p, '11a-po-document');
      const csv = await p.evaluate(async () => {
        let blob: Blob | undefined; const real = URL.createObjectURL;
        URL.createObjectURL = (b) => { blob = b as Blob; return real(b); };
        [...document.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Spreadsheet'))!.click();
        URL.createObjectURL = real; return blob!.text();
      });
      assert.ok(csv.includes('"Reference","TA-PO-0001"') && csv.includes('"Order total"'), csv);
    }
  }
  await go(p, `/doc/cost_sheet/${outputs[5][2]}`); await sees(p, 'TA-CS-0001'); await click(p, 'Save snapshot'); await click(p, 'Save snapshot'); await sleep(500);
  await go(p, '/documents'); await sees(p, 'TA-CS-0001 · copy 2'); await click(p, 'Cost sheet (confidential)'); await sees(p, 'Saved copy 2'); step('all 13 document types, CSV, numbered saved copies');

  for (const [path, expect] of [['/academy/costing', 'AI-assisted method'], ['/documents', 'Saved snapshots'], ['/settings', 'Audit trail'], ['/', 'Decision Centre']] as const) { await go(p, path); await sees(p, expect); await noSideScroll(p, path); }
  await shot(p, '02-dashboard');
  await go(p, '/academy/costing'); await click(p, 'Mark complete'); await sees(p, 'Mark incomplete');
  await go(p, '/assistant'); await sees(p, 'rule analyst'); await click(p, 'Run rule analyst'); await sees(p, 'Next actions'); await click(p, 'Send for approval'); await sees(p, 'Business Analyst recommendation'); await shot(p, '11-assistant'); await noSideScroll(p, 'assistant');
  step('academy, documents, settings, dashboard, assistant');

  await go(p, '/products?tab=Library'); await click(p, 'Wrap Dress'); await click(p, 'Tech pack'); await sees(p, 'Bill of materials'); await sees(p, 'Measurement chart'); await click(p, 'Save snapshot'); await shot(p, '12-techpack'); await noSideScroll(p, 'tech pack'); step('tech pack export view');

  // Second tenant sees nothing; invited viewer is read-only
  await go(p, '/settings'); await form(p, 'Team', { email: 'viewer@example.test' });
  const q = await newPage(); await q.goto(APP); await click(q, 'Create account'); await form(q, null, { full_name: 'Viewer', email: 'viewer@example.test', password: 'long-password', confirm: 'long-password' });
  await sees(q, 'Invitations for you'); await click(q, 'Accept'); await sees(q, 'Decision Centre');
  await go(q, '/products'); await sees(q, 'Wrap Dress'); assert.ok(!(await body(q)).includes('+ Product'));
  await go(q, '/costing'); await sees(q, 'does not include costing'); step('invitation and viewer restrictions');
  await go(p, '/settings'); await p.reload(); await sleep(500); await click(p, 'Edit roles');
  const tick = async (role: string) => { await p.evaluate((role) => (document.querySelector(`.modal input[name="role_${role}"]`) as HTMLInputElement).click(), role); await sleep(100); };
  await tick('sales_manager'); await shot(p, '12a-roles'); await noSideScroll(p, 'role editor'); await click(p, 'Save roles'); await sees(p, 'Sales manager'); await shot(p, '12b-team'); await noSideScroll(p, 'team');
  await go(q, '/products'); await q.reload(); await sleep(400); await click(q, 'Wrap Dress'); await sees(q, 'does not include tech packs'); await shot(q, '12c-sales-product');
  assert.ok(!(await body(q)).includes('Tech pack\n') && !(await body(q)).includes('Midi wrap dress'), 'Sales sees tech pack content');
  await go(q, '/products?tab=Materials'); await sees(q, 'does not include purchase prices'); await sees(q, 'Cotton twill');
  assert.ok(!(await body(q)).includes('77.70') && !(await body(q)).includes('R77'), 'Sales sees a purchase price'); await shot(q, '12d-sales-materials');
  await go(q, '/production'); await sees(q, 'Wrap Dress'); await go(q, '/'); await sees(q, 'Decision Centre'); await go(q, '/assistant'); step('role change to Sales hides tech packs');
  await click(p, 'Edit roles'); await tick('designer'); await click(p, 'Save roles'); await sees(p, 'Designer');
  await go(q, '/products'); await q.reload(); await sleep(400); await click(q, 'Wrap Dress'); await sees(q, 'Version 1 specification'); step('second role adds access');
  const o = await newPage(); await o.goto(APP); await click(o, 'Create account'); await form(o, null, { full_name: 'Other', email: 'other@example.test', password: 'long-password', confirm: 'long-password' });
  await sees(o, 'Set up your business'); await form(o, null, { name: 'Other Label' }); await go(o, '/products'); await sees(o, 'No products yet'); step('tenant isolation in the UI');

  const d = await newPage(1366, 900); await d.goto(APP); await form(d, null, { email: 'thandi@example.test', password: 'long-password' }); await sees(d, 'Decision Centre'); await shot(d, '13-desktop');
  await go(d, '/products?tab=Materials'); await click(d, '+ Material'); await form(d, 'New material', { name: 'Alpaca blend', unit_price: '89.90' }); await click(d, 'Price history'); await sees(d, 'R89.90 per m');
  await go(d, '/products'); await click(d, 'Wrap Dress'); await click(d, 'Duplicate'); await sees(d, 'Wrap Dress (copy)'); step('price history and duplicate');
  await go(d, '/settings'); await form(d, 'Documents and branding', { measurement_unit: 'in' });
  await go(d, '/products'); await click(d, 'Wrap Dress (copy)'); await click(d, '+ Start version 1'); await sees(d, 'Version 1 specification');
  await click(d, 'Measurements'); await click(d, '+ Point'); await sees(d, 'Base size value (in)'); step('inches apply to new versions');
  await go(d, '/business?tab=Brand'); await form(d, 'Brand foundation', { name: 'First' }); await sees(d, '+ New brand'); await click(d, '+ New brand'); await form(d, 'Brand foundation', { name: 'Second' }); await click(d, 'First'); step('multiple brands');
  await go(d, '/'); await sees(d, 'Owed to suppliers'); await shot(d, '14-dashboard'); step('dashboard money cards');
  assert.deepEqual(errors, [], 'browser errors'); console.log('\nAll browser checks passed.');
} catch (e) {
  if (p) { await shot(p, 'failure'); console.log((await body(p)).slice(0, 1500)); }
  console.log('browser errors:', errors); console.error(e); process.exitCode = 1;
} finally {
  await browser.close(); await vite.close(); server.close(); process.exit();
}
