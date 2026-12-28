// Fitting Room — transparent 2D block maths + drape heuristic.
//
// HONESTY CONTRACT (see docs/clo-investigation/):
// This module is NOT a cloth simulator and NOT CLO3D. It drafts simple
// parametric blocks (top / trouser / legging) from body measurements and
// estimates drape with a documented heuristic so a designer on a phone can
// sanity-check ease, proportions and fabric choice before cutting a sample
// or opening CLO3D/PatternDraft/Aldrich on a desktop. Production sign-off
// still needs a real simulation or a physical toile.

export type GarmentKind = 'top' | 'trouser' | 'legging';
export type FabricKind = 'crisp' | 'standard' | 'soft' | 'knit';

export interface BodyMeasurements {
  height: number; // cm
  chest: number;
  waist: number;
  hip: number;
  thigh: number;
  inseam: number;
  torso: number; // neck/shoulder point to waist
  arm: number; // shoulder to wrist
  shoulder: number;
}

export const DEFAULT_BODY: BodyMeasurements = {
  height: 178, chest: 100, waist: 86, hip: 98, thigh: 56, inseam: 78, torso: 46, arm: 62, shoulder: 46,
};

export const FABRICS: Record<FabricKind, { label: string; stiffness: number; hint: string }> = {
  crisp: { label: 'Crisp shirting / canvas', stiffness: 1.5, hint: 'Holds shape, sharp folds' },
  standard: { label: 'Standard woven', stiffness: 1.0, hint: 'Everyday drape' },
  soft: { label: 'Soft / fluid woven', stiffness: 0.55, hint: 'Falls close, soft folds' },
  knit: { label: 'Stretch knit / jersey', stiffness: 0.35, hint: 'Clings, few folds at negative ease' },
};

export interface FitSpec {
  garment: GarmentKind;
  body: BodyMeasurements;
  ease: number; // wearing ease in cm added at the main circumference (top/trouser)
  stretchPct: number; // negative-ease stretch for legging (knit)
  fabric: FabricKind;
  seamAllowance: number; // cm
  colour: string;
  pattern: 'plain' | 'stripes' | 'check' | 'weave';
}

export interface Piece {
  name: string;
  qty: string;
  grain: string;
  points: [number, number][]; // cm, y down, origin at piece top-left bounding box
  width: number;
  height: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Finished main circumference the block is drafted to. */
export function finishedMain(spec: FitSpec): number {
  const b = spec.body;
  if (spec.garment === 'top') return r1(b.chest + spec.ease);
  if (spec.garment === 'trouser') return r1(b.waist + spec.ease);
  return r1(b.hip * (1 - spec.stretchPct / 100)); // legging: negative ease at hip
}

export function bodyMain(spec: FitSpec): number {
  return spec.garment === 'top' ? spec.body.chest : spec.garment === 'trouser' ? spec.body.waist : spec.body.hip;
}

/** Ease actually present (finished − body). Negative = compression. */
export const easeActual = (spec: FitSpec) => r1(finishedMain(spec) - bodyMain(spec));

export type FitVerdict = 'compression' | 'close' | 'regular' | 'relaxed';
export function fitVerdict(spec: FitSpec): FitVerdict {
  const e = easeActual(spec);
  if (e < -2) return 'compression';
  if (e <= 4) return 'close';
  if (e <= 10) return 'regular';
  return 'relaxed';
}

/**
 * Drape heuristic, 0 (smooth) … 100 (heavy folds). Deliberately simple and
 * inspectable: surplus cloth folds, missing cloth drags, stiffness resists.
 * It predicts wrinkle AMOUNT for preview drawing only — never fit quality.
 */
export function wrinkleScore(spec: FitSpec): number {
  const e = easeActual(spec);
  const stiff = FABRICS[spec.fabric].stiffness;
  if (e <= 0) return Math.round(clamp(Math.abs(e) * 4, 2, 35));
  return Math.round(clamp(12 + e * 3.2 - (stiff - 1) * 14, 5, 95));
}

/** Parametric blocks. Front/back widths split the finished circumference. */
export function draftPieces(spec: FitSpec): Piece[] {
  const b = spec.body;
  const pieces: Piece[] = [];
  if (spec.garment === 'top') {
    const fin = finishedMain(spec);
    const len = r1(b.torso + 12); // hem below waist
    const frontW = r1(fin * 0.48), backW = r1(fin - frontW);
    const shoulderPt = r1(b.shoulder / 2);
    const mk = (name: string, w: number, qty: string): Piece => ({
      name, qty, grain: 'Straight grain ↕', width: w, height: len,
      points: [[shoulderPt, 0], [w, r1(len * 0.08)], [w, len], [0, len], [0, r1(len * 0.18)], [r1(shoulderPt * 0.55), r1(len * 0.06)]],
    });
    pieces.push(mk('Front', frontW, 'Cut 1'), mk('Back', backW, 'Cut 1'));
    const sleeveLen = r1(b.arm - 14);
    const sleeveW = r1(b.chest * 0.17 + spec.ease * 0.3 + 4);
    pieces.push({
      name: 'Sleeve', qty: 'Cut 2', grain: 'Straight grain ↕', width: sleeveW, height: sleeveLen,
      points: [[r1(sleeveW * 0.2), 0], [r1(sleeveW * 0.8), 0], [sleeveW, sleeveLen], [0, sleeveLen]],
    });
  } else {
    const isLeg = spec.garment === 'legging';
    const rise = 28;
    const totalLen = r1(b.inseam + rise);
    const waistFin = isLeg ? r1(b.waist * (1 - spec.stretchPct / 100)) : r1(b.waist + spec.ease);
    const hipFin = isLeg ? r1(b.hip * (1 - spec.stretchPct / 100)) : r1(b.hip + spec.ease);
    const thighFin = isLeg ? r1(b.thigh * (1 - spec.stretchPct / 100)) : r1(b.thigh + spec.ease * 0.5);
    const mkLeg = (name: string, qty: string, back: boolean): Piece => {
      const topW = r1(hipFin / 2 + (back ? 0.8 : 0));
      const thighW = r1(thighFin / 2);
      const kneeW = r1(thighW * 0.78);
      const hemW = r1(thighW * (isLeg ? 0.52 : 0.62));
      const yHip = r1(totalLen * 0.16), yKnee = r1(totalLen * 0.55);
      return {
        name, qty, grain: isLeg ? 'Stretch ↕ (lengthwise)' : 'Straight grain ↕', width: topW, height: totalLen,
        points: [[0, 0], [r1(waistFin / 2), 0], [topW, r1(rise * 0.35)], [topW, yHip], [thighW, r1(yHip + 4)], [kneeW, yKnee], [hemW, totalLen], [0, totalLen]],
      };
    };
    pieces.push(mkLeg('Front leg', 'Cut 2', false), mkLeg('Back leg', 'Cut 2', true));
    if (isLeg) pieces.push({ name: 'Gusset', qty: 'Cut 1', grain: 'Stretch ↔', width: 14, height: 18, points: [[7, 0], [14, 9], [7, 18], [0, 9]] });
  }
  return pieces.map((p) => ({ ...p, width: r1(Math.max(...p.points.map((pt) => pt[0]))), height: r1(Math.max(...p.points.map((pt) => pt[1]))) }));
}

/** Indicative seam-allowance outline: each vertex pushed SA cm away from the piece centroid. */
export function offsetPoints(points: [number, number][], sa: number): [number, number][] {
  if (sa <= 0) return points;
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  return points.map(([x, y]) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
    return [r1(x + (dx / d) * sa), r1(y + (dy / d) * sa)];
  });
}

const pts = (ps: [number, number][]) => ps.map(([x, y]) => `${x},${y}`).join(' ');

/** Self-contained SVG (units = cm). Pieces laid out left→right on a 150 cm fabric width guide. */
export function piecesToSvg(spec: FitSpec): string {
  const pieces = draftPieces(spec);
  let x = 2, maxY = 0;
  const body: string[] = [];
  for (const p of pieces) {
    const sa = offsetPoints(p.points, spec.seamAllowance);
    const minX = Math.min(...sa.map((q) => q[0])), minY = Math.min(...sa.map((q) => q[1]));
    const ox = x - minX, oy = 6 - minY;
    const sh = (list: [number, number][]) => list.map(([px, py]) => `${r1(px + ox)},${r1(py + oy)}`).join(' ');
    maxY = Math.max(maxY, 6 + (Math.max(...sa.map((q) => q[1])) - minY) + 5);
    body.push(`<polygon points="${sh(sa)}" fill="none" stroke="#b3392e" stroke-width="0.35" stroke-dasharray="1.2 0.6"/>`);
    body.push(`<polygon points="${sh(p.points)}" fill="#f4ead9" fill-opacity="0.55" stroke="#222" stroke-width="0.45"/>`);
    body.push(`<line x1="${r1(ox + p.width / 2)}" y1="${r1(oy + 2)}" x2="${r1(ox + p.width / 2)}" y2="${r1(oy + p.height - 2)}" stroke="#2e6fb3" stroke-width="0.3"/>`);
    body.push(`<text x="${r1(ox + 1)}" y="${r1(oy + p.height + 3.2)}" font-size="2.6" font-family="sans-serif">${p.name} · ${p.qty} · ${p.width}×${p.height} cm</text>`);
    x += p.width + spec.seamAllowance * 2 + 4;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${r1(x)}cm" height="${r1(maxY)}cm" viewBox="0 0 ${r1(x)} ${r1(maxY)}">`
    + `<rect width="100%" height="100%" fill="#ffffff"/>`
    + `<line x1="0" y1="3" x2="${r1(x)}" y2="3" stroke="#999" stroke-width="0.25"/><text x="1" y="2.4" font-size="2.2" font-family="sans-serif">150 cm fabric width guide · dashed red = seam allowance ${spec.seamAllowance} cm (indicative) · FITTING ROOM prototype — verify before cutting</text>`
    + body.join('') + `</svg>`;
}

/** Minimal ASCII DXF (mm, LWPOLYLINE on CUT layer). Prototype-grade: verify scale/import in CAD/CLO. */
export function piecesToDxf(spec: FitSpec): string {
  const pieces = draftPieces(spec);
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  let x = 0;
  for (const p of pieces) {
    lines.push('0', 'LWPOLYLINE', '8', 'CUT', '90', String(p.points.length), '70', '1');
    for (const [px, py] of p.points) lines.push('10', String(r1((px + x) * 10)), '20', String(r1(-py * 10)));
    x += p.width + 4;
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n') + '\n';
}

export interface FitSummary {
  finishedMain: number; bodyMain: number; ease: number; wrinkle: number; verdict: FitVerdict; notes: string[];
}

export function summarise(spec: FitSpec): FitSummary {
  const e = easeActual(spec), w = wrinkleScore(spec), v = fitVerdict(spec);
  const notes: string[] = [];
  if (spec.garment === 'legging' && spec.stretchPct > 0) notes.push(`Negative ease ${spec.stretchPct}% at hip/waist/thigh — knit must recover; add the gusset piece and test squat ROM on a toile.`);
  if (e < -2) notes.push(`Compression fit (${e} cm): expect drag lines; check the size up / lower stretch before production.`);
  else if (e > 10) notes.push(`Relaxed silhouette (${e} cm ease): preview shows heavy folds; check hem sweep and grading before committing fabric.`);
  else notes.push(`Ease ${e} cm at ${spec.garment === 'top' ? 'chest' : 'waist/hip'} — within a normal ${spec.garment === 'legging' ? 'activewear' : 'ready-to-wear'} range.`);
  if (spec.fabric === 'knit' && spec.garment !== 'legging') notes.push('Knit fabric chosen with positive ease — consider confirming recovery so knees/elbows do not bag out.');
  notes.push('Grainlines are drawn lengthwise on every piece; rotate the legging gusset 90° for cross-stretch (shown ↔).');
  notes.push('This preview estimates wrinkle amount only. It does not simulate cloth, seams, friction or movement — cut a toile for production decisions.');
  return { finishedMain: finishedMain(spec), bodyMain: bodyMain(spec), ease: e, wrinkle: w, verdict: v, notes };
}

export function specToJson(spec: FitSpec): string {
  return JSON.stringify({ app: 'FashionIQ Fitting Room (prototype)', generatedAt: new Date().toISOString(), ...spec, summary: summarise(spec), pieces: draftPieces(spec).map(({ name, qty, grain, width, height }) => ({ name, qty, grain, width, height })) }, null, 2);
}
