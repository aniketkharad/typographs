import { describe, expect, it } from 'bun:test';
import { DEFAULT_PARAMS, type TracedGlyphData } from '../types/typography';
import { extractHandwritingDuctus, thinBinaryMask } from './ductusAnalyzer';
import { computeDistanceTransform } from './sketchAnalyzer';
import { buildFullFontGlyphs, buildGlyph } from './glyphDefinitions';
import { compileTrueTypeFont } from './fontCompiler';

/** Rasterize a filled circle dab into a binary mask */
function stampCircle(
  mask: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  r: number
) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  const r2 = r * r;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        mask[y * w + x] = 1;
      }
    }
  }
}

/** Rasterize a stroke with optional pressure taper into a binary mask */
function rasterizeStroke(
  mask: Uint8Array,
  w: number,
  h: number,
  pts: Array<[number, number]>,
  maxRadius: number,
  taperTips = false
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(2, Math.ceil(dist));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const t = (i + f) / (pts.length - 1);
      let r = maxRadius;
      if (taperTips) {
        const edge = Math.min(t, 1 - t);
        const env = edge < 0.28 ? 0.35 + 0.65 * (edge / 0.28) : 1.0;
        r = Math.max(2, maxRadius * env);
      }
      stampCircle(mask, w, h, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, r);
    }
  }
}

describe('Approach 1 — Handwriting Ductus & Pressure Transfer', () => {
  it('classifies a crisp rectangular architectural H as flat/straight with zero spurious corner overshoot', () => {
    const w = 160;
    const h = 160;
    const mask = new Uint8Array(w * h);

    // Draw clean straight vertical stems and centered horizontal bar
    for (let y = 10; y < 150; y++) {
      for (let x = 18; x < 44; x++) mask[y * w + x] = 1;
      for (let x = 116; x < 142; x++) mask[y * w + x] = 1;
    }
    for (let y = 68; y < 92; y++) {
      for (let x = 40; x < 120; x++) mask[y * w + x] = 1;
    }

    const edt = computeDistanceTransform(mask, w, h);
    const ductus = extractHandwritingDuctus(mask, edt, w, h, 'H', 26, 0.02);

    expect(Math.abs(ductus.strokeBow)).toBeLessThan(0.1);
    expect(ductus.strokeOvershoot).toBe(0);
    expect(Math.abs(ductus.waistShift)).toBeLessThan(0.03);
    expect(ductus.gestureTag).toBe('Architectural');
  });

  it('extracts genuine brush taper, spine bowing, and junction overshoot from a handwritten A mask', () => {
    const w = 220;
    const h = 220;
    const mask = new Uint8Array(w * h);

    // Bowed tapered left leg
    const leftLeg: Array<[number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      leftLeg.push([46 + t * 66 - Math.sin(t * Math.PI) * 14, 198 - t * 176]);
    }
    rasterizeStroke(mask, w, h, leftLeg, 9, true);

    // Bowed tapered right leg with exit flick
    const rightLeg: Array<[number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const flick = t > 0.82 ? Math.pow((t - 0.82) / 0.18, 2) * 18 : 0;
      rightLeg.push([112 + t * 56 + Math.sin(t * Math.PI) * 12 + flick, 22 + t * 176 - flick * 0.3]);
    }
    rasterizeStroke(mask, w, h, rightLeg, 11, true);

    // Arched overshooting crossbar extending outside both legs
    const bar: Array<[number, number]> = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      bar.push([32 + t * 168, 134 - Math.sin(t * Math.PI) * 12]);
    }
    rasterizeStroke(mask, w, h, bar, 7.5, true);

    const edt = computeDistanceTransform(mask, w, h);
    const { skel } = thinBinaryMask(mask, w, h);
    const skelPixels = skel.reduce((acc, v) => acc + v, 0);
    expect(skelPixels).toBeGreaterThan(150);

    const ductus = extractHandwritingDuctus(mask, edt, w, h, 'A', 18, 0.25);

    // Pressure curve should be narrower at entry/exit than middle
    expect(ductus.pressureProfile.length).toBe(9);
    expect(ductus.pressureProfile[0]).toBeLessThan(ductus.pressureProfile[4]);
    expect(ductus.pressureProfile[8]).toBeLessThan(ductus.pressureProfile[4]);
    expect(ductus.strokeTaper).toBeGreaterThan(0.15);
    expect(Math.abs(ductus.strokeBow)).toBeGreaterThan(0.12);
    expect(ductus.strokeOvershoot).toBeGreaterThan(0.1);
    expect(ductus.baselineBounce).toBeGreaterThan(0.12);
  });

  it('detects vertical waist height shifts from high-waist vs low-waist H specimens', () => {
    const w = 140;
    const h = 160;
    const highMask = new Uint8Array(w * h);
    const lowMask = new Uint8Array(w * h);

    for (let y = 10; y < 150; y++) {
      for (let x = 20; x < 38; x++) {
        highMask[y * w + x] = 1;
        lowMask[y * w + x] = 1;
      }
      for (let x = 102; x < 120; x++) {
        highMask[y * w + x] = 1;
        lowMask[y * w + x] = 1;
      }
    }
    // High crossbar near y=32..56 (top) vs low crossbar near y=104..128 (bottom)
    for (let y = 26; y < 58; y++) {
      for (let x = 35; x < 105; x++) highMask[y * w + x] = 1;
    }
    for (let y = 102; y < 134; y++) {
      for (let x = 35; x < 105; x++) lowMask[y * w + x] = 1;
    }

    const highDuctus = extractHandwritingDuctus(
      highMask,
      computeDistanceTransform(highMask, w, h),
      w,
      h,
      'H',
      18,
      0
    );
    const lowDuctus = extractHandwritingDuctus(
      lowMask,
      computeDistanceTransform(lowMask, w, h),
      w,
      h,
      'H',
      18,
      0
    );

    expect(highDuctus.waistShift).toBeGreaterThan(0.03);
    expect(lowDuctus.waistShift).toBeLessThan(-0.03);
  });

  it('transfers ductus into sibling glyphs and compiles a valid .ttf binary for all 95 characters', () => {
    const handParams = {
      ...DEFAULT_PARAMS,
      weight: 76,
      contrast: 0.32,
      slant: 10,
      serifLength: 0,
      wobble: 0.28,
      ductusFidelity: 1.0,
      pressureProfile: [0.52, 0.84, 1.05, 1.12, 1.08, 1.0, 0.88, 0.68, 0.42],
      strokeTaper: 0.72,
      strokeBow: 0.45,
      terminalFlick: 0.58,
      strokeOvershoot: 0.52,
      baselineBounce: 0.6,
      wobbleFreq: 1.35,
    };

    const rigidParams = { ...handParams, ductusFidelity: 0 };

    const handH = buildGlyph('H', handParams);
    const rigidH = buildGlyph('H', rigidParams);
    expect(handH.svgPathFontYUp).not.toBe(rigidH.svgPathFontYUp);
    expect(handH.skeleton[0].points.length).toBeGreaterThan(rigidH.skeleton[0].points.length);

    // Lowercase 'a' switches to single-story handwritten form under expressive sans ductus
    const handLowerA = buildGlyph('a', handParams);
    expect(handLowerA.svgPathFontYUp.length).toBeGreaterThan(40);

    const allGlyphs = buildFullFontGlyphs(handParams);
    const compiled = compileTrueTypeFont(allGlyphs, handParams, {
      familyName: 'HandDuctusTest',
      styleName: 'Regular',
      designer: 'Typographs',
      version: 'Version 1.0',
      copyright: 'Test',
    });

    expect(compiled.stats.validOpenType).toBe(true);
    expect(compiled.stats.error).toBeUndefined();
    expect(compiled.stats.byteLength).toBeGreaterThan(8000);
  });

  it('preserves traced seed glyph verbatim without double-slanting or double-stretching', () => {
    const tracedSquare: TracedGlyphData = {
      char: 'A',
      contours: [
        [
          [
            [0, 0],
            [0, 700],
            [400, 700],
            [400, 0],
          ],
        ],
      ],
      rawWidth: 400,
      sourceBBox: { x: 0, y: 0, w: 100, h: 175 },
      ghostDataUrl: '',
      useTraced: true,
      capturedSlant: 14,
      capturedWidth: 1.25,
    };

    // When params match the captured DNA, width should remain ~400u (NOT 400 * 1.25 + shear!)
    const syncedParams = {
      ...DEFAULT_PARAMS,
      slant: 14,
      width: 1.25,
      capHeight: 700,
    };

    const built = buildGlyph('A', syncedParams, { A: tracedSquare });
    expect(built.source).toBe('traced');
    const renderedW = built.bbox.xMax - built.bbox.xMin;
    expect(renderedW).toBeGreaterThan(395);
    expect(renderedW).toBeLessThan(405);
  });
});
