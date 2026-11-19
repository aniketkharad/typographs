import {
  applyDuctusToStroke,
  applyHandwritingRhythm,
  computeMultiPolyBBox,
  expandStroke,
  multiPolyToSvgPaths,
  sampleCubicBezier,
  sampleLine,
  sampleQuadBezier,
  sampleSuperellipseArc,
  translateMultiPoly,
  unionAndFinalize,
} from './geometry';
import type {
  BuiltGlyph,
  ConstructionParams,
  InkTrapSpec,
  MultiPoly,
  SkeletonStroke,
  TracedGlyphData,
  Vec2,
} from '../types/typography';

export interface GlyphRecipe {
  strokes: SkeletonStroke[];
  inkTraps?: InkTrapSpec[];
  /** Nominal interior box width before sidebearings */
  nominalWidth: number;
  /** Optional custom left/right sidebearing multipliers (default 1.0) */
  lsbScale?: number;
  rsbScale?: number;
}

export const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const NUMERAL_CHARS = '0123456789'.split('');
export const PUNCTUATION_CHARS = [
  '.', ',', '!', '?', ':', ';', "'", '"', '-', '(', ')', '[', ']',
  '/', '&', '@', '#', '$', '%', '+', '=', '*', '_', '<', '>', '{', '}', '|', '~', '^', '\\',
];

export const ALL_PRINTABLE_CHARS: string[] = [
  ' ',
  ...UPPERCASE_CHARS,
  ...LOWERCASE_CHARS,
  ...NUMERAL_CHARS,
  ...PUNCTUATION_CHARS,
];

/** Canonical relative character widths (used for both synthesis & sketch width DNA normalization) */
export const REFERENCE_WIDTH_RATIOS: Record<string, number> = {
  A: 0.82, B: 0.76, C: 0.8, D: 0.82, E: 0.68, F: 0.64, G: 0.84, H: 0.8,
  I: 0.24, J: 0.56, K: 0.78, L: 0.64, M: 0.96, N: 0.8, O: 0.88, P: 0.72,
  Q: 0.88, R: 0.76, S: 0.72, T: 0.76, U: 0.8, V: 0.8, W: 1.06, X: 0.78,
  Y: 0.78, Z: 0.72,
  a: 0.64, b: 0.66, c: 0.6, d: 0.66, e: 0.64, f: 0.42, g: 0.66, h: 0.64,
  i: 0.22, j: 0.28, k: 0.6, l: 0.22, m: 0.96, n: 0.64, o: 0.68, p: 0.66,
  q: 0.66, r: 0.44, s: 0.56, t: 0.44, u: 0.64, v: 0.62, w: 0.88, x: 0.6,
  y: 0.62, z: 0.58,
};

/** Helper for creating a dot/tittle polygon stroke (small closed superellipse) */
function makeDotStroke(cx: number, cy: number, radius: number, tension: number): SkeletonStroke {
  return {
    points: sampleSuperellipseArc(cx, cy, radius * 0.48, radius * 0.48, 0, Math.PI * 2, tension, 20),
    closed: true,
    weightScale: 0.95,
  };
}

/** Build the parametric skeleton recipe for any supported printable ASCII char */
export function buildGlyphRecipe(char: string, p: ConstructionParams): GlyphRecipe {
  const H = p.capHeight;
  const xH = Math.round(H * p.xHeightRatio);
  const A = H + p.ascenderExtra;
  const D = -p.descenderDepth;
  const sw = p.weight;
  const hw = sw * 0.5;
  const hBar = hw * (1 - p.contrast * 0.82); // effective half-thickness of horizontal stroke
  const ov = p.overshoot;
  const ten = p.tension;
  const wMul = p.width;
  const waist = p.waistShift * H;

  const W = (ratio: number) => Math.max(sw * 1.4, H * ratio * wMul);
  const WBowl = (ratio: number) => Math.max(sw * 2.85, H * ratio * wMul);
  const clampY = (y: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, y));

  switch (char) {
    // ========================== UPPERCASE ==========================
    case 'A': {
      const w = W(0.82);
      const mid = w * 0.5;
      const barY = clampY(H * 0.34 + waist, hBar * 2.2, H * 0.62);
      const t = barY / H;
      const lx = hw + (mid - hw) * t;
      const rx = w - hw - (w - hw - mid) * t;
      return {
        nominalWidth: w,
        lsbScale: 0.55,
        rsbScale: 0.55,
        strokes: [
          { points: sampleLine([hw, 0], [mid, H - hw * 0.15]), startSerif: 'both' },
          { points: sampleLine([mid, H - hw * 0.15], [w - hw, 0]), endSerif: 'both' },
          { points: sampleLine([lx - hw * 0.2, barY], [rx + hw * 0.2, barY]), weightScale: 0.9 },
        ],
        inkTraps: [
          { vertex: [mid, H - sw * 1.1], bisector: [0, 1], width: sw * 0.42, depth: sw * 0.65 },
        ],
      };
    }

    case 'B': {
      const w = W(0.74);
      const splitY = clampY(H * 0.53 + waist, H * 0.38, H * 0.68);
      const topR = (H - hBar - splitY) * 0.5;
      const botR = (splitY - hBar) * 0.5;
      const topRx = Math.max(topR * 0.85, w - hw - w * 0.38);
      const botRx = Math.max(botR * 0.9, w - hw - w * 0.32);
      const topCx = w - hw - topRx;
      const botCx = w - hw - botRx;

      const topArc = sampleSuperellipseArc(topCx, splitY + topR, topRx, topR, Math.PI * 0.5, -Math.PI * 0.5, ten, 24);
      const botArc = sampleSuperellipseArc(botCx, hBar + botR, botRx, botR, Math.PI * 0.5, -Math.PI * 0.5, ten, 24);

      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'left', endSerif: 'left' },
          { points: [[hw, H - hBar], ...topArc, [hw, splitY]] },
          { points: [[hw, splitY], ...botArc, [hw, hBar]] },
        ],
      };
    }

    case 'C': {
      const w = W(0.8);
      const rx = w * 0.5 - hw;
      const ry = (H + ov * 2) * 0.5 - hBar;
      const cx = w * 0.5 + hw * 0.08;
      const cy = H * 0.5;
      return {
        nominalWidth: w,
        rsbScale: 0.78,
        strokes: [
          {
            points: sampleSuperellipseArc(cx, cy, rx, ry, 0.42, Math.PI * 2 - 0.42, ten, 44),
            startSerif: 'beak-down',
            endSerif: 'beak-up',
          },
        ],
      };
    }

    case 'D': {
      const w = W(0.82);
      const ry = H * 0.5 - hBar;
      const rx = Math.max(ry * 0.7, w - hw * 2 - w * 0.22);
      const cx = w - hw - rx;
      const arc = sampleSuperellipseArc(cx, H * 0.5, rx, ry, Math.PI * 0.5, -Math.PI * 0.5, ten, 32);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'left', endSerif: 'left' },
          { points: [[hw, H - hBar], ...arc, [hw, hBar]] },
        ],
      };
    }

    case 'E': {
      const w = W(0.68);
      const midY = clampY(H * 0.51 + waist, H * 0.34, H * 0.68);
      return {
        nominalWidth: w,
        rsbScale: 0.82,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'left', endSerif: 'left' },
          { points: sampleLine([hw, H - hBar], [w - hw * 0.15, H - hBar]), endSerif: 'beak-down' },
          { points: sampleLine([hw, midY], [w * 0.84, midY]), weightScale: 0.92 },
          { points: sampleLine([hw, hBar], [w, hBar]), endSerif: 'beak-up' },
        ],
      };
    }

    case 'F': {
      const w = W(0.64);
      const midY = clampY(H * 0.5 + waist, H * 0.34, H * 0.68);
      return {
        nominalWidth: w,
        rsbScale: 0.72,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'left' },
          { points: sampleLine([hw, H - hBar], [w, H - hBar]), endSerif: 'beak-down' },
          { points: sampleLine([hw, midY], [w * 0.82, midY]), weightScale: 0.92 },
        ],
      };
    }

    case 'G': {
      const w = W(0.84);
      const rx = w * 0.5 - hw;
      const ry = (H + ov * 2) * 0.5 - hBar;
      const cx = w * 0.5;
      const cy = H * 0.5;
      const barY = clampY(H * 0.46 + waist, H * 0.32, H * 0.6);
      const arc = sampleSuperellipseArc(cx, cy, rx, ry, 0.44, Math.PI * 2 - 0.12, ten, 44);
      const rightX = cx + rx;
      return {
        nominalWidth: w,
        strokes: [
          { points: arc, startSerif: 'beak-down' },
          { points: sampleLine([rightX, barY], [rightX, 0]), endSerif: 'right' },
          { points: sampleLine([cx + rx * 0.04, barY], [rightX + hw * 0.1, barY]), weightScale: 0.92 },
        ],
      };
    }

    case 'H': {
      const w = W(0.8);
      const barY = clampY(H * 0.51 + waist, H * 0.32, H * 0.68);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'both' },
          { points: sampleLine([w - hw, 0], [w - hw, H]), startSerif: 'both', endSerif: 'both' },
          { points: sampleLine([hw, barY], [w - hw, barY]), weightScale: 0.94 },
        ],
      };
    }

    case 'I': {
      const w = Math.max(sw * 1.35, W(0.24));
      const cx = w * 0.5;
      return {
        nominalWidth: w,
        lsbScale: 1.15,
        rsbScale: 1.15,
        strokes: [
          { points: sampleLine([cx, 0], [cx, H]), startSerif: 'both', endSerif: 'both' },
        ],
      };
    }

    case 'J': {
      const w = W(0.56);
      const rightX = w - hw;
      const ry = H * 0.28;
      const rx = (rightX - hw) * 0.5;
      const cx = hw + rx;
      const cy = ry - ov + hBar;
      const hook = sampleSuperellipseArc(cx, cy, rx, ry, 0, -Math.PI * 0.92, ten, 24);
      return {
        nominalWidth: w,
        strokes: [
          {
            points: [[rightX, H], ...hook],
            startSerif: 'both',
          },
        ],
      };
    }

    case 'K': {
      const w = W(0.78);
      const joinY = clampY(H * 0.44 + waist, H * 0.3, H * 0.6);
      const upperArmStart: Vec2 = [hw, joinY - H * 0.06];
      const upperArmEnd: Vec2 = [w - hw, H];
      const legStart: Vec2 = [hw + (w - hw * 2) * 0.32, joinY + H * 0.14];
      const legEnd: Vec2 = [w - hw * 0.85, 0];
      return {
        nominalWidth: w,
        rsbScale: 0.65,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'both' },
          { points: sampleLine(upperArmStart, upperArmEnd), endSerif: 'both', weightScale: 0.94 },
          { points: sampleLine(legStart, legEnd), endSerif: 'both' },
        ],
        inkTraps: [
          { vertex: [hw + sw * 0.45, joinY], bisector: [-0.8, -0.2], width: sw * 0.38, depth: sw * 0.5 },
        ],
      };
    }

    case 'L': {
      const w = W(0.64);
      return {
        nominalWidth: w,
        rsbScale: 0.62,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'left', endSerif: 'both' },
          { points: sampleLine([hw, hBar], [w, hBar]), endSerif: 'beak-up' },
        ],
      };
    }

    case 'M': {
      const w = W(0.96);
      const mid = w * 0.5;
      const dipY = clampY(H * 0.14 + waist * 0.5, hBar * 1.4, H * 0.38);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'left' },
          { points: sampleLine([hw, H - hw * 0.15], [mid, dipY]), weightScale: 0.94 },
          { points: sampleLine([mid, dipY], [w - hw, H - hw * 0.15]), weightScale: 0.9 },
          { points: sampleLine([w - hw, H], [w - hw, 0]), startSerif: 'right', endSerif: 'both' },
        ],
        inkTraps: [
          { vertex: [mid, dipY + sw * 0.7], bisector: [0, -1], width: sw * 0.36, depth: sw * 0.55 },
        ],
      };
    }

    case 'N': {
      const w = W(0.8);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'left' },
          { points: sampleLine([hw, H - hw * 0.12], [w - hw, hw * 0.12]), weightScale: 0.96 },
          { points: sampleLine([w - hw, 0], [w - hw, H]), startSerif: 'right', endSerif: 'both' },
        ],
        inkTraps: [
          { vertex: [hw + sw * 0.45, H - sw * 0.95], bisector: [-0.35, 0.9], width: sw * 0.32, depth: sw * 0.45 },
          { vertex: [w - hw - sw * 0.45, sw * 0.95], bisector: [0.35, -0.9], width: sw * 0.32, depth: sw * 0.45 },
        ],
      };
    }

    case 'O': {
      const w = W(0.88);
      const rx = w * 0.5 - hw;
      const ry = (H + ov * 2) * 0.5 - hBar;
      return {
        nominalWidth: w,
        lsbScale: 0.85,
        rsbScale: 0.85,
        strokes: [
          {
            points: sampleSuperellipseArc(w * 0.5, H * 0.5, rx, ry, 0, Math.PI * 2, ten, 48),
            closed: true,
          },
        ],
      };
    }

    case 'P': {
      const w = W(0.72);
      const splitY = clampY(H * 0.44 + waist, H * 0.32, H * 0.58);
      const ry = (H - hBar - splitY) * 0.5;
      const rx = Math.max(ry * 0.85, w - hw - w * 0.34);
      const cx = w - hw - rx;
      const arc = sampleSuperellipseArc(cx, splitY + ry, rx, ry, Math.PI * 0.5, -Math.PI * 0.5, ten, 26);
      return {
        nominalWidth: w,
        rsbScale: 0.72,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'left' },
          { points: [[hw, H - hBar], ...arc, [hw, splitY]] },
        ],
      };
    }

    case 'Q': {
      const w = W(0.88);
      const rx = w * 0.5 - hw;
      const ry = (H + ov * 2) * 0.5 - hBar;
      const tail = sampleQuadBezier(
        [w * 0.56, H * 0.24],
        [w * 0.78, H * 0.08],
        [w * 0.96, -H * 0.1],
        14
      );
      return {
        nominalWidth: w,
        lsbScale: 0.85,
        rsbScale: 0.85,
        strokes: [
          {
            points: sampleSuperellipseArc(w * 0.5, H * 0.5, rx, ry, 0, Math.PI * 2, ten, 48),
            closed: true,
          },
          { points: tail, weightScale: 0.9 },
        ],
      };
    }

    case 'R': {
      const w = W(0.76);
      const splitY = clampY(H * 0.46 + waist, H * 0.34, H * 0.6);
      const ry = (H - hBar - splitY) * 0.5;
      const rx = Math.max(ry * 0.85, w - hw - w * 0.36);
      const cx = w - hw - rx;
      const arc = sampleSuperellipseArc(cx, splitY + ry, rx, ry, Math.PI * 0.5, -Math.PI * 0.5, ten, 26);
      const leg = sampleQuadBezier(
        [cx + rx * 0.35, splitY],
        [w * 0.76, splitY * 0.58],
        [w - hw * 0.7, 0],
        16
      );
      return {
        nominalWidth: w,
        rsbScale: 0.72,
        strokes: [
          { points: sampleLine([hw, 0], [hw, H]), startSerif: 'both', endSerif: 'left' },
          { points: [[hw, H - hBar], ...arc, [hw, splitY]] },
          { points: leg, endSerif: 'right' },
        ],
      };
    }

    case 'S': {
      const w = W(0.72);
      const midY = clampY(H * 0.52 + waist * 0.5, H * 0.42, H * 0.62);
      const topY = H + ov - hBar;
      const botY = -ov + hBar;
      const spine = [
        ...sampleCubicBezier(
          [w - hw * 1.15, H * 0.81],
          [w * 0.88, topY + 6],
          [w * 0.14, topY + 6],
          [hw * 1.15, H * 0.76],
          18
        ),
        ...sampleCubicBezier(
          [hw * 1.15, H * 0.76],
          [hw * 0.9, midY + H * 0.08],
          [w - hw * 0.9, midY - H * 0.04],
          [w - hw, H * 0.26],
          18
        ).slice(1),
        ...sampleCubicBezier(
          [w - hw, H * 0.26],
          [w - hw * 0.85, botY - 6],
          [hw * 0.85, botY - 6],
          [hw, H * 0.21],
          18
        ).slice(1),
      ];
      return {
        nominalWidth: w,
        lsbScale: 0.82,
        rsbScale: 0.82,
        strokes: [{ points: spine, startSerif: 'beak-down', endSerif: 'beak-up' }],
      };
    }

    case 'T': {
      const w = W(0.76);
      const mid = w * 0.5;
      return {
        nominalWidth: w,
        lsbScale: 0.55,
        rsbScale: 0.55,
        strokes: [
          { points: sampleLine([mid, 0], [mid, H - hBar]), startSerif: 'both' },
          {
            points: sampleLine([0, H - hBar], [w, H - hBar]),
            startSerif: 'beak-down',
            endSerif: 'beak-down',
          },
        ],
      };
    }

    case 'U': {
      const w = W(0.8);
      const rx = w * 0.5 - hw;
      const ry = H * 0.36;
      const cy = ry - ov + hBar;
      const bottomArc = sampleSuperellipseArc(w * 0.5, cy, rx, ry, Math.PI, Math.PI * 2, ten, 28);
      return {
        nominalWidth: w,
        strokes: [
          {
            points: [[hw, H], ...bottomArc, [w - hw, H]],
            startSerif: 'both',
            endSerif: 'both',
          },
        ],
      };
    }

    case 'V': {
      const w = W(0.8);
      const mid = w * 0.5;
      return {
        nominalWidth: w,
        lsbScale: 0.55,
        rsbScale: 0.55,
        strokes: [
          { points: sampleLine([hw, H], [mid, hw * 0.15]), startSerif: 'both' },
          { points: sampleLine([mid, hw * 0.15], [w - hw, H]), endSerif: 'both' },
        ],
        inkTraps: [
          { vertex: [mid, sw * 1.05], bisector: [0, -1], width: sw * 0.42, depth: sw * 0.65 },
        ],
      };
    }

    case 'W': {
      const w = W(1.06);
      const q1 = w * 0.26;
      const mid = w * 0.5;
      const q3 = w * 0.74;
      const peakY = clampY(H * 0.82 + waist * 0.4, H * 0.62, H);
      return {
        nominalWidth: w,
        lsbScale: 0.55,
        rsbScale: 0.55,
        strokes: [
          { points: sampleLine([hw, H], [q1, hw * 0.15]), startSerif: 'both' },
          { points: sampleLine([q1, hw * 0.15], [mid, peakY]), weightScale: 0.92 },
          { points: sampleLine([mid, peakY], [q3, hw * 0.15]), weightScale: 0.92 },
          { points: sampleLine([q3, hw * 0.15], [w - hw, H]), endSerif: 'both' },
        ],
        inkTraps: [
          { vertex: [q1, sw * 0.95], bisector: [0, -1], width: sw * 0.34, depth: sw * 0.55 },
          { vertex: [q3, sw * 0.95], bisector: [0, -1], width: sw * 0.34, depth: sw * 0.55 },
        ],
      };
    }

    case 'X': {
      const w = W(0.78);
      return {
        nominalWidth: w,
        lsbScale: 0.62,
        rsbScale: 0.62,
        strokes: [
          { points: sampleLine([hw, H], [w - hw, 0]), startSerif: 'both', endSerif: 'both' },
          { points: sampleLine([w - hw, H], [hw, 0]), startSerif: 'both', endSerif: 'both', weightScale: 0.92 },
        ],
      };
    }

    case 'Y': {
      const w = W(0.78);
      const mid = w * 0.5;
      const joinY = clampY(H * 0.45 + waist, H * 0.3, H * 0.62);
      return {
        nominalWidth: w,
        lsbScale: 0.55,
        rsbScale: 0.55,
        strokes: [
          { points: sampleLine([hw, H], [mid, joinY]), startSerif: 'both' },
          { points: sampleLine([w - hw, H], [mid, joinY]), startSerif: 'both', weightScale: 0.92 },
          { points: sampleLine([mid, joinY], [mid, 0]), endSerif: 'both' },
        ],
      };
    }

    case 'Z': {
      const w = W(0.72);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([0, H - hBar], [w - hw * 0.3, H - hBar]), startSerif: 'beak-down' },
          { points: sampleLine([w - hw * 0.6, H - hBar], [hw * 0.6, hBar]) },
          { points: sampleLine([hw * 0.3, hBar], [w, hBar]), endSerif: 'beak-up' },
        ],
      };
    }

    // ========================== LOWERCASE ==========================
    case 'a': {
      const expressiveHand =
        (Math.abs(p.strokeBow ?? 0) + (p.terminalFlick ?? 0)) * (p.ductusFidelity ?? 1) > 0.42 &&
        p.serifLength < 10;

      if (expressiveHand) {
        // Single-story handwritten 'a' (organic bowl + right stem)
        const w = WBowl(0.68);
        const rightX = w - hw;
        const rx = (w - hw * 2) * 0.52;
        const ry = (xH + ov * 2) * 0.5 - hBar;
        const cx = hw + rx;
        const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.24, Math.PI * 1.76, ten, 32);
        return {
          nominalWidth: w,
          strokes: [
            { points: bowl },
            { points: sampleLine([rightX, xH], [rightX, 0]), endSerif: 'right' },
          ],
        };
      }

      const w = W(0.64);
      const rightX = w - hw;
      const bowlTop = xH * 0.54;
      const bowlRy = (bowlTop + ov - hBar) * 0.5;
      const bowlRx = (rightX - hw) * 0.52;
      const arch = sampleSuperellipseArc(
        w * 0.48,
        xH * 0.68,
        w * 0.46 - hw * 0.6,
        xH * 0.32 + ov - hBar,
        Math.PI * 0.85,
        0,
        ten,
        22
      );
      const bowl = sampleSuperellipseArc(
        hw + bowlRx,
        hBar - ov + bowlRy,
        bowlRx,
        bowlRy,
        0.15,
        Math.PI * 2 - 0.15,
        ten,
        30
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: [...arch, [rightX, 0]], endSerif: 'right' },
          { points: bowl, weightScale: 0.94 },
        ],
      };
    }

    case 'b': {
      const w = WBowl(0.68);
      const rx = (w - hw * 2) * 0.52;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const cx = w - hw - rx;
      const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.72, -Math.PI * 0.72, ten, 32);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, A]), startSerif: 'left', endSerif: 'left' },
          { points: bowl },
        ],
      };
    }

    case 'c': {
      const w = WBowl(0.62);
      const rx = w * 0.5 - hw;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      return {
        nominalWidth: w,
        rsbScale: 0.78,
        strokes: [
          {
            points: sampleSuperellipseArc(w * 0.5 + hw * 0.08, xH * 0.5, rx, ry, 0.48, Math.PI * 2 - 0.48, ten, 38),
          },
        ],
      };
    }

    case 'd': {
      const w = WBowl(0.68);
      const rightX = w - hw;
      const rx = (w - hw * 2) * 0.52;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const cx = hw + rx;
      const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.28, Math.PI * 1.72, ten, 32);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([rightX, 0], [rightX, A]), startSerif: 'right', endSerif: 'left' },
          { points: bowl },
        ],
      };
    }

    case 'e': {
      const w = WBowl(0.66);
      const rx = w * 0.5 - hw;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const barY = clampY(xH * 0.54 + waist * 0.35, xH * 0.42, xH * 0.66);
      const arc = sampleSuperellipseArc(w * 0.5, xH * 0.5, rx, ry, 0.04, Math.PI * 2 - 0.45, ten, 40);
      return {
        nominalWidth: w,
        rsbScale: 0.85,
        strokes: [
          { points: arc },
          { points: sampleLine([hw, barY], [w - hw, barY]), weightScale: 0.88 },
        ],
      };
    }

    case 'f': {
      const w = W(0.42);
      const stemX = w * 0.44;
      const hookRx = w * 0.44;
      const hookRy = (A - H * 0.78) * 0.85;
      const hook = sampleSuperellipseArc(
        stemX + hookRx * 0.65,
        A - hookRy - hBar,
        hookRx * 0.65,
        hookRy,
        Math.PI,
        0.22,
        ten,
        18
      );
      return {
        nominalWidth: w,
        lsbScale: 0.65,
        rsbScale: 0.55,
        strokes: [
          { points: [[stemX, 0], ...hook], startSerif: 'both' },
          { points: sampleLine([0, xH - hBar], [w * 0.92, xH - hBar]), weightScale: 0.88 },
        ],
      };
    }

    case 'g': {
      const w = W(0.66);
      const rightX = w - hw;
      const rx = (w - hw * 2) * 0.52;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const cx = hw + rx;
      const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.22, Math.PI * 1.78, ten, 32);
      const tailRx = (rightX - hw) * 0.5;
      const tailRy = Math.abs(D) * 0.72;
      const tailArc = sampleSuperellipseArc(
        hw + tailRx,
        D + tailRy + hBar,
        tailRx,
        tailRy,
        0,
        -Math.PI * 0.88,
        ten,
        22
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: bowl },
          { points: [[rightX, xH], ...tailArc], startSerif: 'right' },
        ],
      };
    }

    case 'h': {
      const w = W(0.64);
      const rightX = w - hw;
      const archRx = (rightX - hw) * 0.5;
      const archRy = xH * 0.34;
      const arch = sampleSuperellipseArc(
        hw + archRx,
        xH - archRy + ov - hBar,
        archRx,
        archRy,
        Math.PI * 0.95,
        0,
        ten,
        22
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, A]), startSerif: 'both', endSerif: 'left' },
          { points: [...arch, [rightX, 0]], endSerif: 'both' },
        ],
      };
    }

    case 'i': {
      const w = Math.max(sw * 1.35, W(0.22));
      const cx = w * 0.5;
      const dotY = Math.min(A - sw * 0.5, xH + sw * 1.45);
      return {
        nominalWidth: w,
        lsbScale: 1.15,
        rsbScale: 1.15,
        strokes: [
          { points: sampleLine([cx, 0], [cx, xH]), startSerif: 'both', endSerif: 'left' },
          makeDotStroke(cx, dotY, sw * 0.62, ten),
        ],
      };
    }

    case 'j': {
      const w = Math.max(sw * 1.7, W(0.28));
      const stemX = w - hw;
      const hook = sampleQuadBezier([stemX, 0], [stemX, D + hBar], [0, D + hBar], 14);
      const dotY = Math.min(A - sw * 0.5, xH + sw * 1.45);
      return {
        nominalWidth: w,
        lsbScale: 0.7,
        rsbScale: 1.0,
        strokes: [
          { points: [[stemX, xH], ...hook], startSerif: 'left' },
          makeDotStroke(stemX, dotY, sw * 0.62, ten),
        ],
      };
    }

    case 'k': {
      const w = W(0.6);
      const joinY = xH * 0.42;
      return {
        nominalWidth: w,
        rsbScale: 0.65,
        strokes: [
          { points: sampleLine([hw, 0], [hw, A]), startSerif: 'both', endSerif: 'left' },
          { points: sampleLine([hw, joinY - xH * 0.06], [w - hw, xH]), endSerif: 'both', weightScale: 0.92 },
          { points: sampleLine([hw + (w - hw * 2) * 0.34, joinY + xH * 0.14], [w - hw * 0.8, 0]), endSerif: 'right' },
        ],
      };
    }

    case 'l': {
      const w = Math.max(sw * 1.35, W(0.22));
      const cx = w * 0.5;
      return {
        nominalWidth: w,
        lsbScale: 1.15,
        rsbScale: 1.15,
        strokes: [
          { points: sampleLine([cx, 0], [cx, A]), startSerif: 'both', endSerif: 'left' },
        ],
      };
    }

    case 'm': {
      const w = W(0.96);
      const midX = w * 0.5;
      const rightX = w - hw;
      const r1 = (midX - hw) * 0.5;
      const r2 = (rightX - midX) * 0.5;
      const ry = xH * 0.32;
      const arch1 = sampleSuperellipseArc(hw + r1, xH - ry + ov - hBar, r1, ry, Math.PI * 0.94, 0, ten, 18);
      const arch2 = sampleSuperellipseArc(midX + r2, xH - ry + ov - hBar, r2, ry, Math.PI * 0.94, 0, ten, 18);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, xH]), startSerif: 'both', endSerif: 'left' },
          { points: [...arch1, [midX, 0]], endSerif: 'both' },
          { points: [...arch2, [rightX, 0]], endSerif: 'both' },
        ],
      };
    }

    case 'n': {
      const w = W(0.64);
      const rightX = w - hw;
      const archRx = (rightX - hw) * 0.5;
      const archRy = xH * 0.34;
      const arch = sampleSuperellipseArc(
        hw + archRx,
        xH - archRy + ov - hBar,
        archRx,
        archRy,
        Math.PI * 0.94,
        0,
        ten,
        22
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, 0], [hw, xH]), startSerif: 'both', endSerif: 'left' },
          { points: [...arch, [rightX, 0]], endSerif: 'both' },
        ],
      };
    }

    case 'o': {
      const w = WBowl(0.7);
      const rx = w * 0.5 - hw;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      return {
        nominalWidth: w,
        lsbScale: 0.85,
        rsbScale: 0.85,
        strokes: [
          {
            points: sampleSuperellipseArc(w * 0.5, xH * 0.5, rx, ry, 0, Math.PI * 2, ten, 44),
            closed: true,
          },
        ],
      };
    }

    case 'p': {
      const w = WBowl(0.68);
      const rx = (w - hw * 2) * 0.52;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const cx = w - hw - rx;
      const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.72, -Math.PI * 0.72, ten, 32);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([hw, D], [hw, xH]), startSerif: 'both', endSerif: 'left' },
          { points: bowl },
        ],
      };
    }

    case 'q': {
      const w = WBowl(0.68);
      const rightX = w - hw;
      const rx = (w - hw * 2) * 0.52;
      const ry = (xH + ov * 2) * 0.5 - hBar;
      const cx = hw + rx;
      const bowl = sampleSuperellipseArc(cx, xH * 0.5, rx, ry, Math.PI * 0.28, Math.PI * 1.72, ten, 32);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([rightX, D], [rightX, xH]), startSerif: 'both', endSerif: 'right' },
          { points: bowl },
        ],
      };
    }

    case 'r': {
      const w = W(0.44);
      const archRx = (w - hw) * 0.62;
      const archRy = xH * 0.34;
      const arch = sampleSuperellipseArc(
        hw + archRx,
        xH - archRy + ov - hBar,
        archRx,
        archRy,
        Math.PI * 0.94,
        Math.PI * 0.36,
        ten,
        16
      );
      return {
        nominalWidth: w,
        rsbScale: 0.65,
        strokes: [
          { points: sampleLine([hw, 0], [hw, xH]), startSerif: 'both', endSerif: 'left' },
          { points: arch },
        ],
      };
    }

    case 's': {
      const w = W(0.56);
      const midY = xH * 0.52;
      const topY = xH + ov - hBar;
      const botY = -ov + hBar;
      const spine = [
        ...sampleCubicBezier(
          [w - hw * 1.1, xH * 0.8],
          [w * 0.88, topY + 5],
          [w * 0.14, topY + 5],
          [hw * 1.1, xH * 0.76],
          16
        ),
        ...sampleCubicBezier(
          [hw * 1.1, xH * 0.76],
          [hw * 0.85, midY + xH * 0.08],
          [w - hw * 0.85, midY - xH * 0.05],
          [w - hw, xH * 0.25],
          16
        ).slice(1),
        ...sampleCubicBezier(
          [w - hw, xH * 0.25],
          [w - hw * 0.85, botY - 5],
          [hw * 0.85, botY - 5],
          [hw, xH * 0.2],
          16
        ).slice(1),
      ];
      return {
        nominalWidth: w,
        lsbScale: 0.82,
        rsbScale: 0.82,
        strokes: [{ points: spine }],
      };
    }

    case 't': {
      const w = W(0.44);
      const stemX = w * 0.38;
      const foot = sampleQuadBezier(
        [stemX, xH * 0.28],
        [stemX, hBar - ov],
        [w * 0.92, hBar * 1.1],
        14
      );
      return {
        nominalWidth: w,
        lsbScale: 0.65,
        rsbScale: 0.7,
        strokes: [
          { points: [[stemX, H * 0.9], ...foot] },
          { points: sampleLine([0, xH - hBar], [w * 0.92, xH - hBar]), weightScale: 0.88 },
        ],
      };
    }

    case 'u': {
      const w = W(0.64);
      const rightX = w - hw;
      const rx = (rightX - hw) * 0.5;
      const ry = xH * 0.34;
      const arch = sampleSuperellipseArc(
        hw + rx,
        ry - ov + hBar,
        rx,
        ry,
        Math.PI,
        Math.PI * 1.94,
        ten,
        22
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: [[hw, xH], ...arch], startSerif: 'left' },
          { points: sampleLine([rightX, 0], [rightX, xH]), startSerif: 'right', endSerif: 'left' },
        ],
      };
    }

    case 'v': {
      const w = W(0.62);
      const mid = w * 0.5;
      return {
        nominalWidth: w,
        lsbScale: 0.58,
        rsbScale: 0.58,
        strokes: [
          { points: sampleLine([hw, xH], [mid, hw * 0.15]), startSerif: 'both' },
          { points: sampleLine([mid, hw * 0.15], [w - hw, xH]), endSerif: 'both', weightScale: 0.92 },
        ],
        inkTraps: [
          { vertex: [mid, sw * 0.95], bisector: [0, -1], width: sw * 0.36, depth: sw * 0.55 },
        ],
      };
    }

    case 'w': {
      const w = W(0.88);
      const q1 = w * 0.26;
      const mid = w * 0.5;
      const q3 = w * 0.74;
      return {
        nominalWidth: w,
        lsbScale: 0.58,
        rsbScale: 0.58,
        strokes: [
          { points: sampleLine([hw, xH], [q1, hw * 0.15]), startSerif: 'both' },
          { points: sampleLine([q1, hw * 0.15], [mid, xH * 0.86]), weightScale: 0.9 },
          { points: sampleLine([mid, xH * 0.86], [q3, hw * 0.15]), weightScale: 0.9 },
          { points: sampleLine([q3, hw * 0.15], [w - hw, xH]), endSerif: 'both', weightScale: 0.92 },
        ],
      };
    }

    case 'x': {
      const w = W(0.6);
      return {
        nominalWidth: w,
        lsbScale: 0.62,
        rsbScale: 0.62,
        strokes: [
          { points: sampleLine([hw, xH], [w - hw, 0]), startSerif: 'both', endSerif: 'both' },
          { points: sampleLine([w - hw, xH], [hw, 0]), startSerif: 'both', endSerif: 'both', weightScale: 0.92 },
        ],
      };
    }

    case 'y': {
      const w = W(0.62);
      const mid = w * 0.5;
      const tail = sampleQuadBezier([w - hw, xH], [mid, 0], [hw * 0.8, D + hBar], 18);
      return {
        nominalWidth: w,
        lsbScale: 0.58,
        rsbScale: 0.58,
        strokes: [
          { points: sampleLine([hw, xH], [mid, hw * 0.45]), startSerif: 'both' },
          { points: tail, startSerif: 'both', weightScale: 0.92 },
        ],
      };
    }

    case 'z': {
      const w = W(0.58);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([0, xH - hBar], [w - hw * 0.25, xH - hBar]) },
          { points: sampleLine([w - hw * 0.55, xH - hBar], [hw * 0.55, hBar]) },
          { points: sampleLine([hw * 0.25, hBar], [w, hBar]) },
        ],
      };
    }

    // ========================== NUMERALS ==========================
    case '0': {
      const w = W(0.72);
      const rx = w * 0.5 - hw;
      const ry = (H + ov * 2) * 0.5 - hBar;
      return {
        nominalWidth: w,
        strokes: [
          {
            points: sampleSuperellipseArc(w * 0.5, H * 0.5, rx, ry, 0, Math.PI * 2, ten, 44),
            closed: true,
          },
        ],
      };
    }

    case '1': {
      const w = W(0.5);
      const stemX = w * 0.58;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([stemX, 0], [stemX, H]), startSerif: 'both' },
          { points: sampleLine([stemX, H - hw * 0.3], [hw * 0.8, H * 0.78]), weightScale: 0.9 },
        ],
      };
    }

    case '2': {
      const w = W(0.68);
      const rx = w * 0.5 - hw;
      const ry = H * 0.24;
      const topArc = sampleSuperellipseArc(
        w * 0.5,
        H - ry + ov - hBar,
        rx,
        ry,
        Math.PI * 0.92,
        -0.32,
        ten,
        24
      );
      const last = topArc[topArc.length - 1];
      const diag = sampleQuadBezier(last, [w * 0.45, H * 0.32], [hw * 0.4, hBar], 16);
      return {
        nominalWidth: w,
        strokes: [
          { points: [...topArc, ...diag.slice(1)] },
          { points: sampleLine([hw * 0.4, hBar], [w, hBar]) },
        ],
      };
    }

    case '3': {
      const w = W(0.68);
      const midY = H * 0.52;
      const topR = (H + ov - hBar - midY) * 0.5;
      const botR = (midY + ov - hBar) * 0.5;
      const topArc = sampleSuperellipseArc(w * 0.48, midY + topR, w * 0.48 - hw, topR, Math.PI * 0.84, -Math.PI * 0.5, ten, 24);
      const botArc = sampleSuperellipseArc(w * 0.48, hBar - ov + botR, w * 0.5 - hw, botR, Math.PI * 0.5, -Math.PI * 0.86, ten, 24);
      return {
        nominalWidth: w,
        strokes: [
          { points: topArc },
          { points: botArc },
        ],
      };
    }

    case '4': {
      const w = W(0.72);
      const stemX = w * 0.72;
      const barY = H * 0.28;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([stemX, 0], [stemX, H]), startSerif: 'both' },
          { points: sampleLine([stemX, H - hw * 0.2], [hw * 0.5, barY]), weightScale: 0.92 },
          { points: sampleLine([hw * 0.5, barY], [w, barY]), weightScale: 0.92 },
        ],
      };
    }

    case '5': {
      const w = W(0.68);
      const midY = H * 0.55;
      const botR = (midY + ov - hBar) * 0.5;
      const botArc = sampleSuperellipseArc(w * 0.48, hBar - ov + botR, w * 0.5 - hw, botR, Math.PI * 0.72, -Math.PI * 0.88, ten, 28);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([w * 0.92, H - hBar], [hw * 1.15, H - hBar]) },
          { points: sampleLine([hw * 1.15, H - hBar], [hw, midY - H * 0.04]) },
          { points: botArc },
        ],
      };
    }

    case '6': {
      const w = W(0.7);
      const rx = w * 0.5 - hw;
      const bowlRy = H * 0.28;
      const bowl = sampleSuperellipseArc(w * 0.5, bowlRy - ov + hBar, rx, bowlRy, 0, Math.PI * 2, ten, 36);
      const spine = sampleCubicBezier(
        [hw, bowlRy],
        [hw, H * 0.78],
        [w * 0.44, H + ov - hBar],
        [w * 0.82, H * 0.9],
        20
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: bowl, closed: true },
          { points: spine },
        ],
      };
    }

    case '7': {
      const w = W(0.66);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([0, H - hBar], [w - hw * 0.3, H - hBar]), startSerif: 'beak-down' },
          { points: sampleLine([w - hw * 0.5, H - hBar], [w * 0.28, 0]) },
        ],
      };
    }

    case '8': {
      const w = W(0.7);
      const midY = H * 0.52;
      const topR = (H + ov - hBar - midY) * 0.5;
      const botR = (midY + ov - hBar) * 0.5;
      const topLoop = sampleSuperellipseArc(w * 0.5, midY + topR, w * 0.46 - hw, topR, 0, Math.PI * 2, ten, 34);
      const botLoop = sampleSuperellipseArc(w * 0.5, hBar - ov + botR, w * 0.5 - hw, botR, 0, Math.PI * 2, ten, 36);
      return {
        nominalWidth: w,
        strokes: [
          { points: topLoop, closed: true },
          { points: botLoop, closed: true },
        ],
      };
    }

    case '9': {
      const w = W(0.7);
      const rx = w * 0.5 - hw;
      const bowlRy = H * 0.28;
      const bowlCy = H - bowlRy + ov - hBar;
      const bowl = sampleSuperellipseArc(w * 0.5, bowlCy, rx, bowlRy, 0, Math.PI * 2, ten, 36);
      const spine = sampleCubicBezier(
        [w - hw, bowlCy],
        [w - hw, H * 0.22],
        [w * 0.56, -ov + hBar],
        [w * 0.18, H * 0.1],
        20
      );
      return {
        nominalWidth: w,
        strokes: [
          { points: bowl, closed: true },
          { points: spine },
        ],
      };
    }

    // ========================== PUNCTUATION ==========================
    case '.': {
      const w = Math.max(sw * 1.4, W(0.22));
      return {
        nominalWidth: w,
        strokes: [makeDotStroke(w * 0.5, sw * 0.55, sw * 0.62, ten)],
      };
    }

    case ',': {
      const w = Math.max(sw * 1.5, W(0.24));
      return {
        nominalWidth: w,
        strokes: [
          makeDotStroke(w * 0.52, sw * 0.55, sw * 0.58, ten),
          { points: sampleQuadBezier([w * 0.55, sw * 0.5], [w * 0.54, -sw * 0.4], [w * 0.2, -sw * 1.1], 10), weightScale: 0.62 },
        ],
      };
    }

    case '!': {
      const w = Math.max(sw * 1.4, W(0.24));
      const cx = w * 0.5;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([cx, sw * 2.1], [cx, H]), endSerif: 'both' },
          makeDotStroke(cx, sw * 0.55, sw * 0.62, ten),
        ],
      };
    }

    case '?': {
      const w = W(0.58);
      const rx = w * 0.48 - hw;
      const ry = H * 0.22;
      const topArc = sampleSuperellipseArc(w * 0.5, H - ry + ov - hBar, rx, ry, Math.PI * 0.92, -0.4, ten, 22);
      const last = topArc[topArc.length - 1];
      const stem = sampleQuadBezier(last, [w * 0.5, H * 0.42], [w * 0.5, sw * 2.1], 14);
      return {
        nominalWidth: w,
        strokes: [
          { points: [...topArc, ...stem.slice(1)] },
          makeDotStroke(w * 0.5, sw * 0.55, sw * 0.62, ten),
        ],
      };
    }

    case ':': {
      const w = Math.max(sw * 1.4, W(0.22));
      return {
        nominalWidth: w,
        strokes: [
          makeDotStroke(w * 0.5, sw * 0.55, sw * 0.6, ten),
          makeDotStroke(w * 0.5, xH * 0.72, sw * 0.6, ten),
        ],
      };
    }

    case ';': {
      const w = Math.max(sw * 1.5, W(0.24));
      return {
        nominalWidth: w,
        strokes: [
          makeDotStroke(w * 0.52, xH * 0.72, sw * 0.6, ten),
          makeDotStroke(w * 0.52, sw * 0.55, sw * 0.58, ten),
          { points: sampleQuadBezier([w * 0.55, sw * 0.5], [w * 0.54, -sw * 0.4], [w * 0.2, -sw * 1.1], 10), weightScale: 0.62 },
        ],
      };
    }

    case "'": {
      const w = Math.max(sw * 1.2, W(0.2));
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([w * 0.5, H], [w * 0.5, H * 0.7]), weightScale: 0.85 }],
      };
    }

    case '"': {
      const w = Math.max(sw * 2.5, W(0.36));
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([w * 0.28, H], [w * 0.28, H * 0.7]), weightScale: 0.82 },
          { points: sampleLine([w * 0.72, H], [w * 0.72, H * 0.7]), weightScale: 0.82 },
        ],
      };
    }

    case '-': {
      const w = W(0.42);
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([0, xH * 0.52], [w, xH * 0.52]), weightScale: 0.92 }],
      };
    }

    case '_': {
      const w = W(0.64);
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([0, D * 0.45], [w, D * 0.45]), weightScale: 0.85 }],
      };
    }

    case '(': {
      const w = W(0.34);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleQuadBezier([w - hw * 0.5, A * 0.96], [hw * 0.3, H * 0.38], [w - hw * 0.5, D * 0.85], 24), weightScale: 0.88 },
        ],
      };
    }

    case ')': {
      const w = W(0.34);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleQuadBezier([hw * 0.5, A * 0.96], [w - hw * 0.3, H * 0.38], [hw * 0.5, D * 0.85], 24), weightScale: 0.88 },
        ],
      };
    }

    case '[': {
      const w = W(0.34);
      return {
        nominalWidth: w,
        strokes: [
          { points: [[w, A * 0.95], [hw, A * 0.95], [hw, D * 0.8], [w, D * 0.8]], weightScale: 0.86 },
        ],
      };
    }

    case ']': {
      const w = W(0.34);
      return {
        nominalWidth: w,
        strokes: [
          { points: [[0, A * 0.95], [w - hw, A * 0.95], [w - hw, D * 0.8], [0, D * 0.8]], weightScale: 0.86 },
        ],
      };
    }

    case '{': {
      const w = W(0.38);
      const midY = (A + D) * 0.48;
      return {
        nominalWidth: w,
        strokes: [
          {
            points: [
              ...sampleCubicBezier([w, A * 0.94], [w * 0.35, A * 0.92], [w * 0.65, midY + 20], [hw * 0.6, midY], 14),
              ...sampleCubicBezier([hw * 0.6, midY], [w * 0.65, midY - 20], [w * 0.35, D * 0.78], [w, D * 0.8], 14).slice(1),
            ],
            weightScale: 0.84,
          },
        ],
      };
    }

    case '}': {
      const w = W(0.38);
      const midY = (A + D) * 0.48;
      return {
        nominalWidth: w,
        strokes: [
          {
            points: [
              ...sampleCubicBezier([0, A * 0.94], [w * 0.65, A * 0.92], [w * 0.35, midY + 20], [w - hw * 0.6, midY], 14),
              ...sampleCubicBezier([w - hw * 0.6, midY], [w * 0.35, midY - 20], [w * 0.65, D * 0.78], [0, D * 0.8], 14).slice(1),
            ],
            weightScale: 0.84,
          },
        ],
      };
    }

    case '/': {
      const w = W(0.46);
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([hw * 0.5, D * 0.6], [w - hw * 0.5, A * 0.92]), weightScale: 0.88 }],
      };
    }

    case '\\': {
      const w = W(0.46);
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([hw * 0.5, A * 0.92], [w - hw * 0.5, D * 0.6]), weightScale: 0.88 }],
      };
    }

    case '|': {
      const w = Math.max(sw * 1.4, W(0.24));
      return {
        nominalWidth: w,
        strokes: [{ points: sampleLine([w * 0.5, D * 0.85], [w * 0.5, A * 0.95]), weightScale: 0.86 }],
      };
    }

    case '+': {
      const w = W(0.64);
      const cy = H * 0.42;
      const r = w * 0.48;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([0, cy], [w, cy]), weightScale: 0.88 },
          { points: sampleLine([w * 0.5, cy - r], [w * 0.5, cy + r]), weightScale: 0.88 },
        ],
      };
    }

    case '=': {
      const w = W(0.64);
      const cy = H * 0.42;
      const gap = H * 0.14;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([0, cy + gap], [w, cy + gap]), weightScale: 0.88 },
          { points: sampleLine([0, cy - gap], [w, cy - gap]), weightScale: 0.88 },
        ],
      };
    }

    case '<': {
      const w = W(0.6);
      const cy = H * 0.42;
      return {
        nominalWidth: w,
        strokes: [
          { points: [[w - hw * 0.4, cy + H * 0.28], [hw * 0.5, cy], [w - hw * 0.4, cy - H * 0.28]], weightScale: 0.88 },
        ],
      };
    }

    case '>': {
      const w = W(0.6);
      const cy = H * 0.42;
      return {
        nominalWidth: w,
        strokes: [
          { points: [[hw * 0.4, cy + H * 0.28], [w - hw * 0.5, cy], [hw * 0.4, cy - H * 0.28]], weightScale: 0.88 },
        ],
      };
    }

    case '^': {
      const w = W(0.54);
      return {
        nominalWidth: w,
        strokes: [
          { points: [[hw * 0.4, H * 0.65], [w * 0.5, H], [w - hw * 0.4, H * 0.65]], weightScale: 0.86 },
        ],
      };
    }

    case '~': {
      const w = W(0.66);
      const cy = H * 0.44;
      return {
        nominalWidth: w,
        strokes: [
          {
            points: sampleCubicBezier([hw * 0.4, cy - 10], [w * 0.34, cy + 90], [w * 0.66, cy - 90], [w - hw * 0.4, cy + 10], 20),
            weightScale: 0.86,
          },
        ],
      };
    }

    case '*': {
      const w = W(0.5);
      const cx = w * 0.5;
      const cy = H * 0.72;
      const r = H * 0.22;
      const strokes: SkeletonStroke[] = [];
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI) / 3 + Math.PI / 6;
        strokes.push({
          points: sampleLine(
            [cx - Math.cos(ang) * r, cy - Math.sin(ang) * r],
            [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r],
            4
          ),
          weightScale: 0.72,
        });
      }
      return { nominalWidth: w, strokes };
    }

    case '#': {
      const w = W(0.74);
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([w * 0.24, H * 0.06], [w * 0.36, H * 0.94]), weightScale: 0.82 },
          { points: sampleLine([w * 0.64, H * 0.06], [w * 0.76, H * 0.94]), weightScale: 0.82 },
          { points: sampleLine([w * 0.05, H * 0.66], [w * 0.95, H * 0.66]), weightScale: 0.82 },
          { points: sampleLine([w * 0.02, H * 0.34], [w * 0.92, H * 0.34]), weightScale: 0.82 },
        ],
      };
    }

    case '$': {
      const baseS = buildGlyphRecipe('S', p);
      const w = baseS.nominalWidth;
      return {
        nominalWidth: w,
        strokes: [
          ...baseS.strokes,
          { points: sampleLine([w * 0.5, D * 0.45], [w * 0.5, A * 0.98]), weightScale: 0.7 },
        ],
      };
    }

    case '%': {
      const w = W(0.86);
      const r = H * 0.14;
      return {
        nominalWidth: w,
        strokes: [
          { points: sampleLine([w * 0.18, 0], [w * 0.82, H]), weightScale: 0.82 },
          { points: sampleSuperellipseArc(w * 0.24, H * 0.8, r, r, 0, Math.PI * 2, ten, 24), closed: true, weightScale: 0.74 },
          { points: sampleSuperellipseArc(w * 0.76, H * 0.2, r, r, 0, Math.PI * 2, ten, 24), closed: true, weightScale: 0.74 },
        ],
      };
    }

    case '&': {
      const w = W(0.8);
      const loop = sampleCubicBezier(
        [w * 0.84, H * 0.04],
        [w * 0.18, H * 0.58],
        [w * 0.18, H + ov],
        [w * 0.48, H - hBar],
        20
      );
      const loop2 = sampleCubicBezier(
        [w * 0.48, H - hBar],
        [w * 0.76, H - hBar],
        [w * 0.62, H * 0.54],
        [w * 0.16, H * 0.3],
        18
      );
      const loop3 = sampleCubicBezier(
        [w * 0.16, H * 0.3],
        [0, H * 0.1],
        [w * 0.34, -ov],
        [w * 0.84, H * 0.4],
        18
      );
      return {
        nominalWidth: w,
        strokes: [{ points: [...loop, ...loop2.slice(1), ...loop3.slice(1)], weightScale: 0.9 }],
      };
    }

    case '@': {
      const w = W(0.92);
      const cx = w * 0.5;
      const cy = H * 0.48;
      const outer = sampleSuperellipseArc(cx, cy, w * 0.48 - hw, H * 0.48 - hBar, -0.35, Math.PI * 1.75, ten, 40);
      const inner = sampleSuperellipseArc(cx - w * 0.03, cy, w * 0.2 - hw * 0.5, H * 0.22 - hBar * 0.5, 0, Math.PI * 2, ten, 28);
      return {
        nominalWidth: w,
        strokes: [
          { points: outer, weightScale: 0.76 },
          { points: inner, closed: true, weightScale: 0.74 },
          { points: sampleLine([cx + w * 0.16, cy + H * 0.22], [cx + w * 0.16, cy - H * 0.18]), weightScale: 0.74 },
        ],
      };
    }

    default: {
      // Space or fallback
      return { nominalWidth: Math.round(H * 0.34 * wMul), strokes: [] };
    }
  }
}

/** Transform a traced sketch glyph using relative deltas from its captured DNA (preserving 100% verbatim originality) */
function buildTracedGlyph(
  traced: TracedGlyphData,
  params: ConstructionParams
): BuiltGlyph {
  const unicode = traced.char.charCodeAt(0);
  // Only apply delta slant & relative width beyond what was already captured in the sketch!
  const deltaSlant = params.slant - (traced.capturedSlant ?? 0);
  const slantRad = (deltaSlant * Math.PI) / 180;
  const shear = Math.tan(slantRad);
  const scaleX = params.width / Math.max(0.45, traced.capturedWidth ?? 1.0);
  const scaleY = params.capHeight / 700;

  // Apply live relative width, cap-height, and delta-slant transforms to traced contours
  const transformed: MultiPoly = traced.contours.map((poly) =>
    poly.map((ring) =>
      ring.map(([x, y]) => {
        const ny = y * scaleY;
        const nx = x * scaleX + ny * shear;
        return [nx, ny] as Vec2;
      })
    )
  );

  const bboxRaw = computeMultiPolyBBox(transformed);
  const baseSidebearing = Math.max(18, 44 + params.tracking * 0.5);
  const shiftX = baseSidebearing - bboxRaw.xMin;
  const shifted = translateMultiPoly(transformed, shiftX, 0);
  const bbox = computeMultiPolyBBox(shifted);

  const { fontYUp, screenYDown } = multiPolyToSvgPaths(
    shifted,
    Math.max(1.0, params.curveSmoothing)
  );

  const advanceWidth = Math.max(
    180,
    Math.round(bbox.xMax + baseSidebearing)
  );

  return {
    char: traced.char,
    unicode,
    name: glyphNameForChar(traced.char),
    advanceWidth,
    leftSideBearing: Math.round(bbox.xMin),
    svgPathFontYUp: fontYUp,
    svgPathScreen: screenYDown,
    skeleton: [],
    bbox,
    source: 'traced',
  };
}

/** Build a single glyph (either verbatim traced specimen or ductus-synthesized sibling) */
export function buildGlyph(
  char: string,
  params: ConstructionParams,
  tracedMap?: Record<string, TracedGlyphData>
): BuiltGlyph {
  const unicode = char.charCodeAt(0);
  const name = glyphNameForChar(char);

  if (char === ' ') {
    const spaceAdv = Math.max(180, Math.round(params.capHeight * 0.34 * params.width + params.tracking * 0.6));
    return {
      char,
      unicode,
      name,
      advanceWidth: spaceAdv,
      leftSideBearing: 0,
      svgPathFontYUp: '',
      svgPathScreen: '',
      skeleton: [],
      bbox: { xMin: 0, yMin: 0, xMax: spaceAdv, yMax: 0 },
      source: 'synthesized',
    };
  }

  const traced = tracedMap?.[char];
  if (traced && traced.useTraced && traced.contours.length > 0) {
    return buildTracedGlyph(traced, params);
  }

  const recipe = buildGlyphRecipe(char, params);

  // 1. Apply extracted Handwriting Ductus (spine bow, terminal flicks, junction overshoots) to skeleton strokes
  const ductusStrokes = recipe.strokes.map((stroke, idx) =>
    applyDuctusToStroke(stroke, params, unicode * 53 + idx * 19 + 7)
  );

  // 2. Expand strokes with pressure/taper modulation along arclength
  const allPolys = ductusStrokes.flatMap((stroke, idx) =>
    expandStroke(stroke, params, unicode * 53 + idx * 19 + 7)
  );
  const unified = unionAndFinalize(allPolys, recipe.inkTraps ?? [], params, unicode * 17 + 7);

  // Slant deformed skeleton so it aligns with unified contours before rhythm transform
  const shear = Math.tan((params.slant * Math.PI) / 180);
  const slantedSkeleton: SkeletonStroke[] = ductusStrokes.map((s) => ({
    ...s,
    points: s.points.map(([x, y]) => [x + y * shear, y] as Vec2),
  }));

  // 3. Apply per-glyph handwriting rhythm (subtle baseline bounce & micro-tilt)
  const isPunct = !/^[A-Za-z0-9]$/.test(char);
  const { multiPoly: rhythmicPoly, skeleton: rhythmicSkeleton } = applyHandwritingRhythm(
    unified,
    slantedSkeleton,
    params,
    unicode * 97 + 13,
    isPunct ? 0.35 : 1.0
  );

  const baseSB = Math.max(14, 42 + params.tracking * 0.5 + params.serifLength * 0.15);
  const lsbTarget = baseSB * (recipe.lsbScale ?? 1.0);
  const rsbTarget = baseSB * (recipe.rsbScale ?? 1.0);

  const rawBBox = computeMultiPolyBBox(rhythmicPoly);
  const shiftX = lsbTarget - rawBBox.xMin;
  const shifted = translateMultiPoly(rhythmicPoly, shiftX, 0);
  const bbox = computeMultiPolyBBox(shifted);

  const shiftedSkeleton: SkeletonStroke[] = rhythmicSkeleton.map((s) => ({
    ...s,
    points: s.points.map(([x, y]) => [x + shiftX, y] as Vec2),
  }));

  const { fontYUp, screenYDown } = multiPolyToSvgPaths(shifted, params.curveSmoothing);
  const advanceWidth = Math.max(160, Math.round(bbox.xMax + rsbTarget));

  return {
    char,
    unicode,
    name,
    advanceWidth,
    leftSideBearing: Math.round(bbox.xMin),
    svgPathFontYUp: fontYUp,
    svgPathScreen: screenYDown,
    skeleton: shiftedSkeleton,
    bbox,
    source: 'synthesized',
  };
}

/** Build the complete 95-glyph typography system */
export function buildFullFontGlyphs(
  params: ConstructionParams,
  tracedMap?: Record<string, TracedGlyphData>
): BuiltGlyph[] {
  return ALL_PRINTABLE_CHARS.map((ch) => buildGlyph(ch, params, tracedMap));
}

/** Standard optical kerning pairs (values are SVG <hkern k="..."> positive = tighten!) */
export const BASE_KERNING_PAIRS: Array<[string, string, number]> = [
  ['A', 'V', 55], ['A', 'W', 42], ['A', 'Y', 58], ['A', 'T', 46], ['A', 'v', 28], ['A', 'y', 26],
  ['V', 'A', 55], ['W', 'A', 42], ['Y', 'A', 58], ['T', 'A', 46],
  ['T', 'o', 42], ['T', 'e', 40], ['T', 'a', 38], ['T', 'r', 32], ['T', 'u', 32], ['T', 'y', 24],
  ['V', 'o', 36], ['V', 'e', 34], ['V', 'a', 34], ['W', 'o', 28], ['W', 'e', 26], ['W', 'a', 26],
  ['Y', 'o', 42], ['Y', 'e', 40], ['Y', 'a', 38], ['Y', 'u', 32],
  ['F', 'A', 44], ['F', 'o', 24], ['F', 'a', 24], ['P', 'A', 42], ['L', 'T', 46], ['L', 'V', 46],
  ['L', 'W', 36], ['L', 'Y', 48], ['K', 'o', 22], ['K', 'e', 20],
  ['f', 'o', 16], ['r', 'a', 14], ['r', 'o', 12], ['v', 'a', 16], ['y', 'o', 16],
];

export function glyphNameForChar(ch: string): string {
  const map: Record<string, string> = {
    ' ': 'space',
    '.': 'period',
    ',': 'comma',
    '!': 'exclam',
    '?': 'question',
    ':': 'colon',
    ';': 'semicolon',
    "'": 'quotesingle',
    '"': 'quotedbl',
    '-': 'hyphen',
    '_': 'underscore',
    '(': 'parenleft',
    ')': 'parenright',
    '[': 'bracketleft',
    ']': 'bracketright',
    '{': 'braceleft',
    '}': 'braceright',
    '/': 'slash',
    '\\': 'backslash',
    '|': 'bar',
    '&': 'ampersand',
    '@': 'at',
    '#': 'numbersign',
    '$': 'dollar',
    '%': 'percent',
    '+': 'plus',
    '=': 'equal',
    '*': 'asterisk',
    '<': 'less',
    '>': 'greater',
    '~': 'asciitilde',
    '^': 'asciicircum',
  };
  if (map[ch]) return map[ch];
  if (/^[0-9]$/.test(ch)) {
    const names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    return names[Number(ch)];
  }
  return ch;
}
