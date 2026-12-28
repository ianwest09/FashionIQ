import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BODY, draftPieces, easeActual, fitVerdict, finishedMain, offsetPoints, piecesToDxf, piecesToSvg,
  summarise, wrinkleScore, type FitSpec,
} from '../src/lib/fitting';

const spec = (patch: Partial<FitSpec> = {}): FitSpec => ({
  garment: 'top', body: { ...DEFAULT_BODY }, ease: 6, stretchPct: 12, fabric: 'standard',
  seamAllowance: 1, colour: '#111111', pattern: 'plain', ...patch,
});

describe('fitting room blocks', () => {
  it('top: finished chest = body + ease, front+back split it', () => {
    const s = spec();
    expect(finishedMain(s)).toBeCloseTo(106, 1);
    expect(easeActual(s)).toBeCloseTo(6, 1);
    const pieces = draftPieces(s);
    expect(pieces.map((p) => p.name)).toEqual(['Front', 'Back', 'Sleeve']);
    expect(pieces[0].width + pieces[1].width).toBeCloseTo(106, 0);
  });
  it('legging: negative ease compresses hip and adds a gusset', () => {
    const s = spec({ garment: 'legging' });
    expect(finishedMain(s)).toBeCloseTo(98 * 0.88, 1);
    expect(fitVerdict(s)).toBe('compression');
    expect(draftPieces(s).map((p) => p.name)).toContain('Gusset');
  });
  it('trouser: finished waist = body + ease', () => {
    const s = spec({ garment: 'trouser', ease: 6 });
    expect(finishedMain(s)).toBe(92);
    expect(fitVerdict(s)).toBe('regular');
  });
  it('wrinkle heuristic: more ease folds more, stiffness resists', () => {
    const relaxed = wrinkleScore(spec({ ease: 20, fabric: 'soft' }));
    const close = wrinkleScore(spec({ ease: 6, fabric: 'soft' }));
    const crisp = wrinkleScore(spec({ ease: 20, fabric: 'crisp' }));
    expect(relaxed).toBeGreaterThan(close);
    expect(relaxed).toBeGreaterThan(crisp);
    expect(wrinkleScore(spec({ garment: 'legging' }))).toBeLessThanOrEqual(35);
  });
  it('seam allowance outline grows the piece', () => {
    const [p] = draftPieces(spec());
    const grown = offsetPoints(p.points, 1);
    const w = (ps: [number, number][]) => Math.max(...ps.map((q) => q[0])) - Math.min(...ps.map((q) => q[0]));
    expect(w(grown)).toBeGreaterThan(w(p.points));
  });
  it('exports carry units, layers and honesty labelling', () => {
    const s = spec({ garment: 'legging' });
    const svg = piecesToSvg(s);
    expect(svg).toContain('cm'); expect(svg).toContain('Gusset'); expect(svg).toContain('verify before cutting');
    const dxf = piecesToDxf(s);
    expect(dxf).toContain('LWPOLYLINE'); expect(dxf).toContain('CUT'); expect(dxf).toContain('EOF');
    expect(summarise(s).notes.join(' ')).toContain('does not simulate');
  });
});
