import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/context';
import { list, type Row } from '../lib/supabase';
import { Alert, Badge, Card, Page, useLoad } from '../ui/kit';
import {
  DEFAULT_BODY, FABRICS, draftPieces, easeActual, fitVerdict, finishedMain, piecesToDxf, piecesToSvg,
  specToJson, summarise, wrinkleScore,
  type FabricKind, type FitSpec, type GarmentKind,
} from '../lib/fitting';

type ProductRef = { id: string; name: string; sku?: string; clo3d_reference?: string };
const COLOURS = ['#1f3a5f', '#7a1f2b', '#14532d', '#111111', '#b45309', '#e7ddc8', '#5b3a6e', '#0f766e'];
const GARMENTS: { id: GarmentKind; label: string }[] = [
  { id: 'top', label: 'Top / shirt' }, { id: 'trouser', label: 'Trouser' }, { id: 'legging', label: 'Legging (activewear)' },
];
const MEASURE_FIELDS: { key: keyof FitSpec['body']; label: string }[] = [
  { key: 'height', label: 'Height cm' }, { key: 'chest', label: 'Chest cm' }, { key: 'waist', label: 'Waist cm' },
  { key: 'hip', label: 'Hip cm' }, { key: 'thigh', label: 'Thigh cm' }, { key: 'inseam', label: 'Inseam cm' },
  { key: 'torso', label: 'Neck→waist cm' }, { key: 'arm', label: 'Arm cm' }, { key: 'shoulder', label: 'Shoulder cm' },
];

function download(name: string, content: string | Blob, type: string) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Deterministic pseudo-random so the preview is stable between renders. */
const seeded = (seed: number) => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

function drawPreview(canvas: HTMLCanvasElement, spec: FitSpec) {
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const W = canvas.width, H = canvas.height, cx = W / 2;
  const b = spec.body;
  const totalCm = 24 + 4 + b.torso + 20 + b.inseam;
  const u = (H * 0.92) / totalCm; // px per cm
  const topY = H * 0.04;
  const y = (cm: number) => topY + cm * u;
  const shoulderY = y(28), waistY = y(28 + b.torso), hipY = y(28 + b.torso + 18), crotchY = y(28 + b.torso + 28), hemY = y(28 + b.torso + 28 + b.inseam);
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fdfbf7'; ctx.fillRect(0, 0, W, H);
  // body ground + head
  ctx.fillStyle = '#cbb49c'; ctx.strokeStyle = '#8a7a68'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, y(12), 11 * u, 12 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const poly = (pts: [number, number][], fill: string) => {
    ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
  };
  // arms (body)
  ctx.strokeStyle = '#cbb49c'; ctx.lineCap = 'round';
  ctx.lineWidth = 8.5 * u;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx + s * (b.shoulder / 2) * u, shoulderY + 2 * u);
    ctx.lineTo(cx + s * (b.shoulder / 2 + 7) * u, y(28 + b.torso * 0.55)); ctx.lineTo(cx + s * (b.shoulder / 2 + 4) * u, y(28 + b.torso + 14)); ctx.stroke();
  }
  // torso + legs (body)
  poly([[cx - (b.shoulder / 2) * u, shoulderY], [cx + (b.shoulder / 2) * u, shoulderY], [cx + (b.chest / 2) * u, y(28 + b.torso * 0.4)], [cx + (b.waist / 2) * u, waistY], [cx + (b.hip / 2) * u, hipY], [cx + (b.hip / 2) * u, crotchY], [cx - (b.hip / 2) * u, crotchY], [cx - (b.hip / 2) * u, hipY], [cx - (b.waist / 2) * u, waistY], [cx - (b.chest / 2) * u, y(28 + b.torso * 0.4)]], '#cbb49c');
  for (const s of [-1, 1]) {
    const legW = (v: number) => (v / 2) * u;
    poly([[cx + s * 2 * u - (s < 0 ? legW(b.thigh) : 0), hipY], [cx + s * 2 * u + (s > 0 ? legW(b.thigh) : 0), y(28 + b.torso + 24)], [cx + s * (2 + 5.5) * u, hemY], [cx + s * (2 - 5.5) * u, hemY]], '#cbb49c');
  }
  // garment
  const fin = finishedMain(spec), ease = easeActual(spec), score = wrinkleScore(spec);
  const gfill = spec.colour;
  const garmentPoly = (pts: [number, number][]) => { poly(pts, gfill); ctx.save(); ctx.clip(); applyPattern(ctx, spec, W, H); ctx.restore(); };
  if (spec.garment === 'top') {
    const hemY2 = waistY + 12 * u, hw = (fin / 2) * u * 0.94;
    garmentPoly([[cx - (b.shoulder / 2 + 1) * u, shoulderY - 1 * u], [cx + (b.shoulder / 2 + 1) * u, shoulderY - 1 * u], [cx + hw, y(28 + b.torso * 0.4)], [cx + hw + ease * u * 0.4, hemY2], [cx - hw - ease * u * 0.4, hemY2], [cx - hw, y(28 + b.torso * 0.4)]]);
    ctx.strokeStyle = gfill; ctx.lineWidth = 13 * u;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (b.shoulder / 2) * u, shoulderY + 2 * u); ctx.lineTo(cx + s * (b.shoulder / 2 + 6) * u, y(28 + b.torso * 0.5)); ctx.stroke(); }
  } else {
    const isLeg = spec.garment === 'legging';
    const waistFin = isLeg ? b.waist * (1 - spec.stretchPct / 100) : b.waist + spec.ease;
    const thighFin = isLeg ? b.thigh * (1 - spec.stretchPct / 100) : b.thigh + spec.ease * 0.5;
    garmentPoly([[cx - (waistFin / 2) * u, waistY - 3 * u], [cx + (waistFin / 2) * u, waistY - 3 * u], [cx + (waistFin / 2) * u, waistY + 4 * u], [cx - (waistFin / 2) * u, waistY + 4 * u]]);
    for (const s of [-1, 1]) {
      const tw = (thighFin / 2) * u, hw2 = tw * (isLeg ? 0.5 : 0.62), kx = tw * 0.78;
      garmentPoly([[cx + s * 1 * u - (s < 0 ? tw : 0), waistY], [cx + s * 1 * u + (s > 0 ? tw : 0), y(28 + b.torso + 24)], [cx + s * (1 + hw2 / u) * u, hemY], [cx + s * (1 - hw2 / u) * u, hemY]]);
      void kx;
    }
  }
  // wrinkle strokes (amount heuristic only)
  const rnd = seeded(score + spec.garment.length * 7 + Math.round(fin));
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.5, 0.5 * u);
  const n = Math.round(score / 3);
  const zone: [number, number] = spec.garment === 'top' ? [shoulderY, waistY + 12 * u] : [waistY, hemY];
  for (let i = 0; i < n; i++) {
    const wy = zone[0] + rnd() * (zone[1] - zone[0]);
    const wx = cx + (rnd() - 0.5) * fin * u * 0.8;
    const len = (3 + rnd() * 6) * u, horiz = spec.garment !== 'top' || ease < 0;
    ctx.beginPath(); ctx.moveTo(wx - len / 2, wy);
    ctx.quadraticCurveTo(wx, wy + (horiz ? (rnd() - 0.5) * 2 * u : len * 0.35), horiz ? wx + len / 2 : wx + (rnd() - 0.5) * 3 * u, horiz ? wy + (rnd() - 0.5) * 2 * u : wy + len * 0.6);
    ctx.stroke();
  }
  ctx.fillStyle = '#555'; ctx.font = `${Math.max(20, 2.2 * u)}px sans-serif`;
  ctx.fillText(`${GARMENTS.find((g) => g.id === spec.garment)?.label} · ease ${ease} cm · wrinkle est. ${score}/100`, 18, H - 18);
}

function applyPattern(ctx: CanvasRenderingContext2D, spec: FitSpec, W: number, H: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2;
  if (spec.pattern === 'stripes') for (let x = 0; x < W; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  if (spec.pattern === 'check') for (let i = 0; i < W; i += 34) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke(); }
  if (spec.pattern === 'weave') { ctx.fillStyle = 'rgba(0,0,0,0.10)'; for (let y = 0; y < H; y += 7) ctx.fillRect(0, y, W, 2); }
}

export function FittingRoomCore({ products, demo = false }: { products: ProductRef[]; demo?: boolean }) {
  const [spec, setSpec] = useState<FitSpec>({
    garment: 'legging', body: { ...DEFAULT_BODY }, ease: 4, stretchPct: 12,
    fabric: 'knit', seamAllowance: 1, colour: COLOURS[0], pattern: 'weave',
  });
  const [productId, setProductId] = useState('');
  const [saved, setSaved] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const summary = useMemo(() => summarise(spec), [spec]);
  const pieces = useMemo(() => draftPieces(spec), [spec]);
  const svgPreview = useMemo(() => piecesToSvg(spec).replace('<svg ', '<svg style="width:100%;height:auto;display:block" '), [spec]);

  useEffect(() => { if (canvasRef.current) drawPreview(canvasRef.current, spec); }, [spec]);

  const set = (patch: Partial<FitSpec>) => setSpec((s) => ({ ...s, ...patch }));
  const setBody = (key: keyof FitSpec['body'], v: number) => setSpec((s) => ({ ...s, body: { ...s.body, [key]: Number.isFinite(v) ? v : 0 } }));
  const product = products.find((p) => p.id === productId);
  const fileBase = `fitting-${spec.garment}`;
  const save = () => {
    const key = productId ? `fiq.fitting.${productId}` : 'fiq.fitting.loose';
    localStorage.setItem(key, specToJson(spec));
    setSaved(`Saved spec to this phone (${key}). ${product ? 'It stays on this device until the Supabase fitting_specs table lands (Phase 3).' : 'Pick a product above to file it by style.'}`);
  };

  return (
    <Page title="Fitting Room" kicker="Pattern block → drape preview · prototype">
      <p className="lede">Draft a simple block from measurements, check ease and fabric, and preview the drape. This is a <strong>visualisation aid, not CLO3D and not a cloth simulation</strong> — see the honesty notes below. Production sign-off still needs CLO3D/a real engine or a physical toile. Built to complement PatternDraft AI &amp; the Aldrich CAD engine, not replace them.</p>
      <div className="notice">Defaults are a South African male, 178 cm (your CLO3D avatar suite in Drive). Change any measurement and the block, preview and exports update instantly. Everything runs on-device; nothing is uploaded.</div>

      <Card title="1 · Garment & fabric">
        <div className="tabs" role="tablist" aria-label="Garment">
          {GARMENTS.map((g) => <button key={g.id} role="tab" aria-selected={spec.garment === g.id} className={spec.garment === g.id ? 'on' : ''} onClick={() => set({ garment: g.id })}>{g.label}</button>)}
        </div>
        <form className="form" onSubmit={(e) => e.preventDefault()}>
          <label><span>Wearing ease (cm){spec.garment === 'legging' ? ' — unused, stretch drives legging' : ''}</span>
            <input type="number" step="0.5" value={spec.ease} onChange={(e) => set({ ease: parseFloat(e.target.value) || 0 })} /></label>
          <label><span>Stretch / negative ease % (legging)</span>
            <input type="number" step="1" min="0" max="40" value={spec.stretchPct} onChange={(e) => set({ stretchPct: parseFloat(e.target.value) || 0 })} /></label>
          <label><span>Fabric</span>
            <select value={spec.fabric} onChange={(e) => set({ fabric: e.target.value as FabricKind })}>
              {(Object.keys(FABRICS) as FabricKind[]).map((f) => <option key={f} value={f}>{FABRICS[f].label} — {FABRICS[f].hint}</option>)}
            </select></label>
          <label><span>Seam allowance cm</span>
            <input type="number" step="0.5" min="0" max="3" value={spec.seamAllowance} onChange={(e) => set({ seamAllowance: parseFloat(e.target.value) || 0 })} /></label>
          <label><span>Print / weave</span>
            <select value={spec.pattern} onChange={(e) => set({ pattern: e.target.value as FitSpec['pattern'] })} >
              <option value="plain">Plain</option><option value="stripes">Stripes</option><option value="check">Check</option><option value="weave">Weave texture</option>
            </select></label>
          {products.length > 0 && <label><span>File under product</span>
            <select value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">— loose spec —</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` (${p.sku})` : ''}</option>)}
            </select></label>}
        </form>
        <div className="actions" style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {COLOURS.map((c) => (
            <button key={c} aria-label={`Colour ${c}`} aria-pressed={spec.colour === c} onClick={() => set({ colour: c })}
              style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: spec.colour === c ? '3px solid #111' : '1px solid #999' }} />
          ))}
        </div>
        {product?.clo3d_reference && <p className="muted" style={{ marginTop: 8 }}>Product CLO3D reference on file: <em>{product.clo3d_reference}</em></p>}
      </Card>

      <Card title="2 · Body measurements (cm)">
        <form className="form" onSubmit={(e) => e.preventDefault()}>
          {MEASURE_FIELDS.map((f) => (
            <label key={f.key}><span>{f.label}</span>
              <input type="number" step="0.5" value={spec.body[f.key]} onChange={(e) => setBody(f.key, parseFloat(e.target.value))} /></label>
          ))}
        </form>
      </Card>

      <Card title="3 · Drape preview (front view)">
        <div className="badges" style={{ marginBottom: 8 }}>
          <Badge value={summary.verdict} />
          <span className="muted">Finished {summary.finishedMain} cm · body {summary.bodyMain} cm · ease {summary.ease} cm · wrinkle est. {summary.wrinkle}/100</span>
        </div>
        <canvas ref={canvasRef} width={720} height={1040} style={{ width: '100%', maxWidth: 430, display: 'block', margin: '0 auto', border: '1px solid #ddd', borderRadius: 12 }} aria-label="Front-view drape preview" />
        <ul className="feed" style={{ marginTop: 10 }}>{summary.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <div className="actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          <button className="button" onClick={() => canvasRef.current?.toBlob((b) => b && download(`${fileBase}-preview.png`, b, 'image/png'))}>Download PNG</button>
          <button onClick={() => save()}>Save spec on this phone</button>
        </div>
        {saved && <p className="muted" role="status">{saved}</p>}
      </Card>

      <Card title="4 · Pattern pieces & exports">
        <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: svgPreview }} />
        <table className="table" style={{ marginTop: 10 }}>
          <thead><tr><th>Piece</th><th>Cut</th><th>Size (cm)</th><th>Grain</th></tr></thead>
          <tbody>{pieces.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.qty}</td><td>{p.width} × {p.height}</td><td>{p.grain}</td></tr>)}</tbody>
        </table>
        <div className="actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <button className="button" onClick={() => download(`${fileBase}.svg`, piecesToSvg(spec), 'image/svg+xml')}>Download SVG pattern</button>
          <button onClick={() => download(`${fileBase}.dxf`, piecesToDxf(spec), 'application/dxf')}>Download DXF (prototype)</button>
          <button onClick={() => download(`${fileBase}.json`, specToJson(spec), 'application/json')}>Download spec JSON</button>
        </div>
        <p className="muted">DXF is minimal ASCII (mm, CUT layer) written for this prototype — open it in CLO3D/CAD and check scale and layers before cutting anything. There is no CLO3D (.ZPRJ) import/export in FashionIQ.</p>
      </Card>

      {!demo && <p className="muted">Next steps (roadmap): upload your Drive GLB avatars (SA/Caucasian Male 28, ≈0.5–0.6 MB each) for a true 3D orbit view, add MediaPipe pose capture, and sync specs to Supabase so the tech pack carries the fitting history.</p>}
    </Page>
  );
}

export default function FittingRoom() {
  const { bid } = useApp();
  const { data, error } = useLoad(async () => {
    const rows: Row[] = await list('products', bid, {}, 'name');
    return rows.map((r) => ({ id: r.id, name: r.name, sku: r.sku, clo3d_reference: r.clo3d_reference }));
  }, [bid]);
  return (<>
    <Alert error={error} />
    <FittingRoomCore products={data ?? []} />
  </>);
}
