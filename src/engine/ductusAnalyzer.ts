import {
  DEFAULT_DUCTUS,
  FLAT_PRESSURE_PROFILE,
  type HandwritingDuctus,
  type Vec2,
} from '../types/typography';

const PROFILE_SAMPLES = 9;

/** Canonical vertical ink center-of-mass (0 = baseline/bottom, 1 = top) per character */
const EXPECTED_VERTICAL_COM: Record<string, number> = {
  A: 0.41, B: 0.50, C: 0.50, D: 0.50, E: 0.50, F: 0.59, G: 0.47, H: 0.50,
  I: 0.50, J: 0.48, K: 0.49, L: 0.38, M: 0.53, N: 0.50, O: 0.50, P: 0.59,
  Q: 0.47, R: 0.52, S: 0.50, T: 0.62, U: 0.44, V: 0.56, W: 0.47, X: 0.50,
  Y: 0.60, Z: 0.50,
  a: 0.47, b: 0.44, c: 0.50, d: 0.44, e: 0.51, f: 0.55, g: 0.54, h: 0.45,
  i: 0.50, j: 0.50, k: 0.44, l: 0.50, m: 0.52, n: 0.52, o: 0.50, p: 0.54,
  q: 0.54, r: 0.56, s: 0.50, t: 0.48, u: 0.47, v: 0.54, w: 0.48, x: 0.50,
  y: 0.56, z: 0.50,
};

export interface SkeletonChain {
  /** Points in padded grid coords (1..w, 1..h) */
  points: Vec2[];
  startIsFree: boolean;
  endIsFree: boolean;
  closed: boolean;
  arcLength: number;
}

/**
 * Zhang-Suen parallel morphological thinning on a binary mask.
 * Adds a 1px zero border around the mask so strokes touching edges thin cleanly.
 * Returns a padded binary skeleton of dimensions (w + 2) x (h + 2).
 */
export function thinBinaryMask(
  mask: Uint8Array,
  w: number,
  h: number
): { skel: Uint8Array; pw: number; ph: number } {
  const pw = w + 2;
  const ph = h + 2;
  const img = new Uint8Array(pw * ph);

  for (let y = 0; y < h; y++) {
    const srcOff = y * w;
    const dstOff = (y + 1) * pw + 1;
    for (let x = 0; x < w; x++) {
      img[dstOff + x] = mask[srcOff + x] ? 1 : 0;
    }
  }

  const toRemove = new Int32Array(pw * ph);
  const maxIter = Math.max(w, h);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;

    for (let step = 0; step < 2; step++) {
      let removeCount = 0;

      for (let y = 1; y < ph - 1; y++) {
        const row = y * pw;
        const rowUp = row - pw;
        const rowDn = row + pw;

        for (let x = 1; x < pw - 1; x++) {
          const idx = row + x;
          if (!img[idx]) continue;

          // 8 neighbors in clockwise order starting from North (p2..p9)
          const p2 = img[rowUp + x];
          const p3 = img[rowUp + x + 1];
          const p4 = img[row + x + 1];
          const p5 = img[rowDn + x + 1];
          const p6 = img[rowDn + x];
          const p7 = img[rowDn + x - 1];
          const p8 = img[row + x - 1];
          const p9 = img[rowUp + x - 1];

          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;

          // Number of 0 -> 1 transitions in clockwise sequence
          const A =
            (p2 === 0 && p3 === 1 ? 1 : 0) +
            (p3 === 0 && p4 === 1 ? 1 : 0) +
            (p4 === 0 && p5 === 1 ? 1 : 0) +
            (p5 === 0 && p6 === 1 ? 1 : 0) +
            (p6 === 0 && p7 === 1 ? 1 : 0) +
            (p7 === 0 && p8 === 1 ? 1 : 0) +
            (p8 === 0 && p9 === 1 ? 1 : 0) +
            (p9 === 0 && p2 === 1 ? 1 : 0);

          if (A !== 1) continue;

          if (step === 0) {
            if (p2 * p4 * p6 !== 0) continue;
            if (p4 * p6 * p8 !== 0) continue;
          } else {
            if (p2 * p4 * p8 !== 0) continue;
            if (p2 * p6 * p8 !== 0) continue;
          }

          toRemove[removeCount++] = idx;
        }
      }

      if (removeCount > 0) {
        changed = true;
        for (let i = 0; i < removeCount; i++) {
          img[toRemove[i]] = 0;
        }
      }
    }

    if (!changed) break;
  }

  // Post-pass: eliminate 4-connected L-corner staircase pixels so diagonals are strictly minimal 8-connected 1px curves
  for (let y = 1; y < ph - 1; y++) {
    const row = y * pw;
    const rowUp = row - pw;
    const rowDn = row + pw;
    for (let x = 1; x < pw - 1; x++) {
      const idx = row + x;
      if (!img[idx]) continue;

      const p2 = img[rowUp + x];
      const p3 = img[rowUp + x + 1];
      const p4 = img[row + x + 1];
      const p5 = img[rowDn + x + 1];
      const p6 = img[rowDn + x];
      const p7 = img[rowDn + x - 1];
      const p8 = img[row + x - 1];
      const p9 = img[rowUp + x - 1];

      // Check if pixel is a redundant L-corner (two adjacent 4-neighbors set, opposite diagonal empty)
      const isLCorner =
        (p2 && p4 && !p7 && !p6 && !p8) ||
        (p4 && p6 && !p9 && !p2 && !p8) ||
        (p6 && p8 && !p3 && !p2 && !p4) ||
        (p8 && p2 && !p5 && !p4 && !p6);

      if (isLCorner) {
        // Verify removing this pixel does not disconnect its 8-neighborhood (A === 1)
        const transitions =
          (p2 === 0 && p3 === 1 ? 1 : 0) +
          (p3 === 0 && p4 === 1 ? 1 : 0) +
          (p4 === 0 && p5 === 1 ? 1 : 0) +
          (p5 === 0 && p6 === 1 ? 1 : 0) +
          (p6 === 0 && p7 === 1 ? 1 : 0) +
          (p7 === 0 && p8 === 1 ? 1 : 0) +
          (p8 === 0 && p9 === 1 ? 1 : 0) +
          (p9 === 0 && p2 === 1 ? 1 : 0);
        if (transitions === 1) {
          img[idx] = 0;
        }
      }
    }
  }

  return { skel: img, pw, ph };
}

const DX8 = [0, 1, 1, 1, 0, -1, -1, -1];
const DY8 = [-1, -1, 0, 1, 1, 1, 0, -1];

/** Rutovitz Crossing Number: 1 = free endpoint, 2 = smooth ridge, >=3 = true topological junction */
function crossingNumber8(skel: Uint8Array, pw: number, x: number, y: number): number {
  const row = y * pw;
  const rowUp = row - pw;
  const rowDn = row + pw;
  const p2 = skel[rowUp + x];
  const p3 = skel[rowUp + x + 1];
  const p4 = skel[row + x + 1];
  const p5 = skel[rowDn + x + 1];
  const p6 = skel[rowDn + x];
  const p7 = skel[rowDn + x - 1];
  const p8 = skel[row + x - 1];
  const p9 = skel[rowUp + x - 1];

  const sum = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
  if (sum === 0) return 0;
  if (sum === 1) return 1;

  // Count 0 -> 1 transitions in clockwise 8-neighborhood
  return (
    (p2 === 0 && p3 === 1 ? 1 : 0) +
    (p3 === 0 && p4 === 1 ? 1 : 0) +
    (p4 === 0 && p5 === 1 ? 1 : 0) +
    (p5 === 0 && p6 === 1 ? 1 : 0) +
    (p6 === 0 && p7 === 1 ? 1 : 0) +
    (p7 === 0 && p8 === 1 ? 1 : 0) +
    (p8 === 0 && p9 === 1 ? 1 : 0) +
    (p9 === 0 && p2 === 1 ? 1 : 0)
  );
}

/**
 * Decompose a 1-px skeleton into maximal chains between endpoints (deg=1) and junctions (deg>=3).
 * Prunes sharp-corner medial-axis spurs using the Blum inscribed-disk criterion.
 */
export function extractSkeletonChains(
  skel: Uint8Array,
  pw: number,
  ph: number,
  edt: Float32Array,
  origW: number,
  origH: number,
  scaleToOrig: number
): { chains: SkeletonChain[]; junctionStubs: SkeletonChain[] } {
  const deg = new Uint8Array(pw * ph);
  const specialPixels: number[] = [];

  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const idx = y * pw + x;
      if (!skel[idx]) continue;
      const cn = crossingNumber8(skel, pw, x, y);
      deg[idx] = cn;
      if (cn === 1 || cn >= 3) {
        specialPixels.push(idx);
      }
    }
  }

  const edgeVisited = new Set<number>();
  const edgeKey = (a: number, b: number) => (a < b ? a * 1000003 + b : b * 1000003 + a);
  const rawChains: SkeletonChain[] = [];

  const traceFrom = (startIdx: number, nextIdx: number) => {
    const k0 = edgeKey(startIdx, nextIdx);
    if (edgeVisited.has(k0)) return;
    edgeVisited.add(k0);

    const pts: Vec2[] = [];
    let prev = startIdx;
    let curr = nextIdx;

    const pushIdx = (idx: number) => {
      const x = idx % pw;
      const y = (idx - x) / pw;
      pts.push([x - 1, y - 1]); // back to unpadded working coords
    };

    pushIdx(startIdx);
    pushIdx(curr);

    let guard = 0;
    const maxSteps = pw * ph;
    while (deg[curr] === 2 && curr !== startIdx && guard++ < maxSteps) {
      const cx = curr % pw;
      const cy = (curr - cx) / pw;
      let nxt = -1;
      for (let d = 0; d < 8; d++) {
        const nIdx = (cy + DY8[d]) * pw + (cx + DX8[d]);
        if (skel[nIdx] && nIdx !== prev) {
          nxt = nIdx;
          break;
        }
      }
      if (nxt < 0) break;
      const ek = edgeKey(curr, nxt);
      if (edgeVisited.has(ek)) break;
      edgeVisited.add(ek);
      prev = curr;
      curr = nxt;
      pushIdx(curr);
    }

    let arc = 0;
    for (let i = 1; i < pts.length; i++) {
      arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }

    const startIsFree = deg[startIdx] === 1;
    const endIsFree = deg[curr] === 1;
    const closed = curr === startIdx && pts.length > 4;

    rawChains.push({
      points: pts,
      startIsFree,
      endIsFree,
      closed,
      arcLength: arc,
    });
  };

  // Trace all chains anchored at endpoints and junctions
  for (const sIdx of specialPixels) {
    const sx = sIdx % pw;
    const sy = (sIdx - sx) / pw;
    for (let d = 0; d < 8; d++) {
      const nIdx = (sy + DY8[d]) * pw + (sx + DX8[d]);
      if (skel[nIdx]) {
        traceFrom(sIdx, nIdx);
      }
    }
  }

  // Trace any pure closed loops (e.g. 'O' or '0' with no junctions)
  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const idx = y * pw + x;
      if (!skel[idx] || deg[idx] !== 2) continue;
      for (let d = 0; d < 8; d++) {
        const nIdx = (y + DY8[d]) * pw + (x + DX8[d]);
        if (skel[nIdx] && !edgeVisited.has(edgeKey(idx, nIdx))) {
          traceFrom(idx, nIdx);
          break;
        }
      }
    }
  }

  // Helper to sample original EDT at working coordinates
  const sampleEdtAt = (pt: Vec2): number => {
    const ox = Math.max(0, Math.min(origW - 1, Math.round(pt[0] * scaleToOrig)));
    const oy = Math.max(0, Math.min(origH - 1, Math.round(pt[1] * scaleToOrig)));
    return edt[oy * origW + ox];
  };

  // Separate real chains from sharp-corner medial-axis spurs & genuine junction overshoots
  const survived: Array<{ ch: SkeletonChain; startKey: number; endKey: number }> = [];
  const junctionStubs: SkeletonChain[] = [];
  const ptKey = (pt: Vec2) => Math.round(pt[0]) * 10000 + Math.round(pt[1]);
  const survivingEndpointCount = new Map<number, number>();

  for (const ch of rawChains) {
    if (ch.points.length < 3) continue;

    // Check if one end is a junction and the other is a free tip
    if (ch.startIsFree !== ch.endIsFree) {
      const jPt = ch.startIsFree ? ch.points[ch.points.length - 1] : ch.points[0];
      const ePt = ch.startIsFree ? ch.points[0] : ch.points[ch.points.length - 1];
      const jRadiusWork = sampleEdtAt(jPt) / Math.max(0.01, scaleToOrig);
      const chordDist = Math.hypot(ePt[0] - jPt[0], ePt[1] - jPt[1]);

      // Blum corner spur criterion: stays inside the inscribed square of the stroke corner
      if (chordDist <= Math.max(2.5, jRadiusWork * 1.44)) {
        continue; // Discard sharp-corner medial-axis artifact!
      }

      // Short protrusion extending genuinely outside the junction (crossing/overshoot stub)
      const maxStubLen = Math.min(Math.max(pw, ph) * 0.28, jRadiusWork * 4.8);
      if (chordDist > jRadiusWork * 1.44 && chordDist <= maxStubLen) {
        junctionStubs.push(ch);
      }
    }

    const sk = ptKey(ch.points[0]);
    const ek = ptKey(ch.points[ch.points.length - 1]);
    survivingEndpointCount.set(sk, (survivingEndpointCount.get(sk) ?? 0) + 1);
    survivingEndpointCount.set(ek, (survivingEndpointCount.get(ek) ?? 0) + 1);
    survived.push({ ch, startKey: sk, endKey: ek });
  }

  const chains: SkeletonChain[] = [];
  for (const { ch, startKey, endKey } of survived) {
    // If all other branches at a tip were pruned Blum spurs, this end is a true free terminal!
    const startFree = ch.startIsFree || (!ch.closed && (survivingEndpointCount.get(startKey) ?? 0) <= 1);
    const endFree = ch.endIsFree || (!ch.closed && (survivingEndpointCount.get(endKey) ?? 0) <= 1);

    // Orient open chains in natural writing direction: top-to-bottom, or left-to-right if horizontal
    if (!ch.closed) {
      const p0 = ch.points[0];
      const p1 = ch.points[ch.points.length - 1];
      const dx = p1[0] - p0[0];
      const dy = p1[1] - p0[1];
      const shouldReverse =
        Math.abs(dy) >= Math.abs(dx) * 0.75 ? dy < 0 : dx < 0;
      if (shouldReverse) {
        chains.push({
          points: [...ch.points].reverse(),
          startIsFree: endFree,
          endIsFree: startFree,
          closed: false,
          arcLength: ch.arcLength,
        });
        continue;
      }
    }

    chains.push({
      ...ch,
      startIsFree: startFree,
      endIsFree: endFree,
    });
  }

  return { chains, junctionStubs };
}

/** Downsample a binary mask to maxDim for ultra-fast Zhang-Suen thinning */
function downsampleMaskIfNeeded(
  mask: Uint8Array,
  w: number,
  h: number,
  maxDim = 180
): { workMask: Uint8Array; ww: number; wh: number; scaleToOrig: number } {
  const longest = Math.max(w, h);
  if (longest <= maxDim) {
    return { workMask: mask, ww: w, wh: h, scaleToOrig: 1 };
  }
  const scale = maxDim / longest;
  const ww = Math.max(12, Math.round(w * scale));
  const wh = Math.max(12, Math.round(h * scale));
  const scaleToOrig = w / ww;
  const out = new Uint8Array(ww * wh);

  for (let y = 0; y < wh; y++) {
    const oy = Math.min(h - 1, Math.round((y + 0.5) * (h / wh) - 0.5));
    for (let x = 0; x < ww; x++) {
      const ox = Math.min(w - 1, Math.round((x + 0.5) * (w / ww) - 0.5));
      out[y * ww + x] = mask[oy * w + ox];
    }
  }
  return { workMask: out, ww, wh, scaleToOrig };
}

/** Resample a polyline to N evenly spaced arclength samples */
function resampleChain(pts: Vec2[], count: number): Vec2[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => pts[0]);

  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  if (total < 1e-4) return Array.from({ length: count }, () => pts[0]);

  const out: Vec2[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / Math.max(1, count - 1)) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg];
    const frac = span > 1e-6 ? (target - cum[seg]) / span : 0;
    out.push([
      pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * frac,
      pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * frac,
    ]);
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function median(arr: number[], fallback: number): number {
  if (arr.length === 0) return fallback;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.5)];
}

/**
 * Extract rich Handwriting Ductus (pressure profile, spine bow, terminal flicks,
 * junction overshoots, vertical waist balance, and tremor frequency) from a cropped glyph mask.
 */
export function extractHandwritingDuctus(
  mask: Uint8Array,
  edt: Float32Array,
  w: number,
  h: number,
  char: string,
  stemPx: number,
  measuredWobble: number
): HandwritingDuctus {
  if (w < 8 || h < 8) return { ...DEFAULT_DUCTUS, pressureProfile: [...FLAT_PRESSURE_PROFILE] };

  // 1. Vertical center-of-mass -> waistShift
  let totalInk = 0;
  let yWeightedSum = 0;
  for (let y = 0; y < h; y++) {
    // Normalize y from bottom (0) to top (1)
    const yNorm = 1 - y / Math.max(1, h - 1);
    const rowOff = y * w;
    let rowInk = 0;
    for (let x = 0; x < w; x++) rowInk += mask[rowOff + x];
    totalInk += rowInk;
    yWeightedSum += rowInk * yNorm;
  }
  const yCom = totalInk > 0 ? yWeightedSum / totalInk : 0.5;
  const expectedCom = EXPECTED_VERTICAL_COM[char] ?? 0.5;
  const rawWaist = (yCom - expectedCom) * 0.9;
  const waistShift = Math.abs(rawWaist) < 0.015 ? 0 : Number(clamp(rawWaist, -0.13, 0.13).toFixed(3));

  // 2. Medial-axis skeletonization & chain decomposition
  const { workMask, ww, wh, scaleToOrig } = downsampleMaskIfNeeded(mask, w, h, 180);
  const { skel, pw, ph } = thinBinaryMask(workMask, ww, wh);
  const { chains, junctionStubs } = extractSkeletonChains(
    skel,
    pw,
    ph,
    edt,
    w,
    h,
    scaleToOrig
  );

  const sampleWidthAt = (pt: Vec2): number => {
    const ox = clamp(Math.round(pt[0] * scaleToOrig), 0, w - 1);
    const oy = clamp(Math.round(pt[1] * scaleToOrig), 0, h - 1);
    return edt[oy * w + ox] * 2;
  };

  const minChainLen = Math.max(6, Math.min(ww, wh) * 0.09);

  // Accumulators for pressure profile
  const profileSum = new Float64Array(PROFILE_SAMPLES);
  const profileWeight = new Float64Array(PROFILE_SAMPLES);
  const pressureVariances: number[] = [];

  // Accumulators for spine bow, terminal flick, and edge tremor frequency
  const signedBows: number[] = [];
  const absBows: number[] = [];
  const flickAngles: number[] = [];
  const highFreqJitters: number[] = [];
  const lowFreqSways: number[] = [];

  for (const ch of chains) {
    if (ch.arcLength < minChainLen) continue;

    // Trim junction hubs from ends so intersection thickening doesn't pollute stroke taper
    const stemWork = stemPx / Math.max(0.01, scaleToOrig);
    const trimPx = Math.max(2, Math.round(stemWork * 0.65));
    const startTrim = !ch.closed && !ch.startIsFree ? Math.min(trimPx, Math.floor(ch.points.length * 0.22)) : 0;
    const endTrim = !ch.closed && !ch.endIsFree ? Math.min(trimPx, Math.floor(ch.points.length * 0.22)) : 0;

    const trimmed = ch.points.slice(startTrim, Math.max(startTrim + 3, ch.points.length - endTrim));
    if (trimmed.length < 4) continue;

    // --- A. Pressure Profile Sampling ---
    if (!ch.closed) {
      const resampled = resampleChain(trimmed, PROFILE_SAMPLES);
      const widths = resampled.map(sampleWidthAt);
      const midWidths = widths.slice(2, 7);
      const midMedian = Math.max(1.5, median(midWidths, stemPx));

      const chainWeight = ch.arcLength * (ch.startIsFree || ch.endIsFree ? 1.5 : 0.7);
      const normWidths: number[] = [];

      for (let k = 0; k < PROFILE_SAMPLES; k++) {
        // Only trust endpoint bins (0,1 and 7,8) when that end is a free terminal!
        if (k <= 1 && !ch.startIsFree) continue;
        if (k >= PROFILE_SAMPLES - 2 && !ch.endIsFree) continue;

        const ratio = clamp(widths[k] / midMedian, 0.32, 1.45);
        profileSum[k] += ratio * chainWeight;
        profileWeight[k] += chainWeight;
        normWidths.push(ratio);
      }

      if (normWidths.length >= 4) {
        const mean = normWidths.reduce((a, b) => a + b, 0) / normWidths.length;
        const variance =
          normWidths.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / normWidths.length;
        pressureVariances.push(Math.sqrt(variance));
      }
    }

    // --- B. Spine Curvature / Bow on straight-ish strokes ---
    if (!ch.closed) {
      const p0 = trimmed[0];
      const p1 = trimmed[trimmed.length - 1];
      const chordLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      let subArc = 0;
      for (let i = 1; i < trimmed.length; i++) {
        subArc += Math.hypot(trimmed[i][0] - trimmed[i - 1][0], trimmed[i][1] - trimmed[i - 1][1]);
      }
      const straightness = chordLen / Math.max(1, subArc);

      // Straight-ish strokes (stems, diagonals, crossbars) — exclude deep curved bowls like O/C
      if (chordLen >= Math.max(10, Math.min(ww, wh) * 0.18) && straightness > 0.84) {
        const ux = (p1[0] - p0[0]) / chordLen;
        const uy = (p1[1] - p0[1]) / chordLen;
        // Normal oriented consistently
        const nx = -uy;
        const ny = ux;

        let midOffsetSum = 0;
        let midCount = 0;
        let maxAbsOff = 0;
        const n = trimmed.length;

        for (let i = 0; i < n; i++) {
          const t = i / Math.max(1, n - 1);
          const dx = trimmed[i][0] - p0[0];
          const dy = trimmed[i][1] - p0[1];
          const perp = (dx * nx + dy * ny) / chordLen;
          if (Math.abs(perp) > maxAbsOff) maxAbsOff = Math.abs(perp);
          if (t >= 0.25 && t <= 0.75) {
            midOffsetSum += perp;
            midCount++;
          }
        }

        if (midCount > 0) {
          const avgMidBow = midOffsetSum / midCount;
          signedBows.push(avgMidBow);
          absBows.push(maxAbsOff);
        }
      }

      // --- C. Terminal Flick / Hook at free ends ---
      if (trimmed.length >= 10) {
        const dense = resampleChain(trimmed, 15);
        const midDx = dense[10][0] - dense[4][0];
        const midDy = dense[10][1] - dense[4][1];
        const midLen = Math.hypot(midDx, midDy);

        if (midLen > 4) {
          const mx = midDx / midLen;
          const my = midDy / midLen;

          if (ch.startIsFree) {
            const sDx = dense[3][0] - dense[0][0];
            const sDy = dense[3][1] - dense[0][1];
            const sLen = Math.hypot(sDx, sDy);
            if (sLen > 1.5) {
              const dot = clamp((sDx / sLen) * mx + (sDy / sLen) * my, -1, 1);
              const angle = Math.acos(dot); // radians
              if (angle > 0.14 && angle < 1.35) flickAngles.push(angle);
            }
          }

          if (ch.endIsFree) {
            const eDx = dense[14][0] - dense[11][0];
            const eDy = dense[14][1] - dense[11][1];
            const eLen = Math.hypot(eDx, eDy);
            if (eLen > 1.5) {
              const dot = clamp((eDx / eLen) * mx + (eDy / eLen) * my, -1, 1);
              const angle = Math.acos(dot);
              if (angle > 0.14 && angle < 1.35) flickAngles.push(angle);
            }
          }
        }
      }
    }

    // --- D. High-frequency tremor vs low-frequency sway -> wobbleFreq ---
    if (trimmed.length >= 9) {
      let hfSum = 0;
      let lfSum = 0;
      let count = 0;
      for (let i = 2; i < trimmed.length - 2; i++) {
        const avgX =
          (trimmed[i - 2][0] + trimmed[i - 1][0] + trimmed[i][0] + trimmed[i + 1][0] + trimmed[i + 2][0]) / 5;
        const avgY =
          (trimmed[i - 2][1] + trimmed[i - 1][1] + trimmed[i][1] + trimmed[i + 1][1] + trimmed[i + 2][1]) / 5;
        hfSum += Math.hypot(trimmed[i][0] - avgX, trimmed[i][1] - avgY);
        if (i >= 4 && i < trimmed.length - 4) {
          const wideX = (trimmed[i - 4][0] + trimmed[i + 4][0]) * 0.5;
          const wideY = (trimmed[i - 4][1] + trimmed[i + 4][1]) * 0.5;
          lfSum += Math.hypot(avgX - wideX, avgY - wideY);
        }
        count++;
      }
      if (count > 0) {
        highFreqJitters.push(hfSum / count);
        lowFreqSways.push(lfSum / count);
      }
    }
  }

  // Build final smoothed 9-point pressure profile
  const rawProfile: number[] = [];
  for (let k = 0; k < PROFILE_SAMPLES; k++) {
    rawProfile.push(profileWeight[k] > 0 ? profileSum[k] / profileWeight[k] : 1.0);
  }
  // If a specimen (e.g. 'A' or 'V') only exposes free tips on one side (entry OR exit),
  // gently mirror the observed free terminal onto the unobserved side so sibling strokes taper naturally at both tips.
  if (profileWeight[0] === 0 && profileWeight[PROFILE_SAMPLES - 1] > 0) {
    rawProfile[0] = rawProfile[PROFILE_SAMPLES - 1] * 0.8 + 0.2;
    if (profileWeight[1] === 0) rawProfile[1] = rawProfile[PROFILE_SAMPLES - 2] * 0.8 + 0.2;
  } else if (profileWeight[PROFILE_SAMPLES - 1] === 0 && profileWeight[0] > 0) {
    rawProfile[PROFILE_SAMPLES - 1] = rawProfile[0] * 0.8 + 0.2;
    if (profileWeight[PROFILE_SAMPLES - 2] === 0) rawProfile[PROFILE_SAMPLES - 2] = rawProfile[1] * 0.8 + 0.2;
  }
  // Gentle smoothing pass on interior points while preserving tips
  const pressureProfile = rawProfile.map((v, k) => {
    if (k === 0 || k === PROFILE_SAMPLES - 1) return Number(clamp(v, 0.35, 1.38).toFixed(3));
    const sm = rawProfile[k - 1] * 0.2 + v * 0.6 + rawProfile[k + 1] * 0.2;
    return Number(clamp(sm, 0.4, 1.35).toFixed(3));
  });

  // Compute strokeTaper from tip-vs-middle pressure ratio
  const entryAvg = (pressureProfile[0] + pressureProfile[1]) * 0.5;
  const midAvg = (pressureProfile[3] + pressureProfile[4] + pressureProfile[5]) / 3;
  const exitAvg = (pressureProfile[7] + pressureProfile[8]) * 0.5;
  const tipAvg = (entryAvg + exitAvg) * 0.5;
  const tipDelta = midAvg - tipAvg;

  let strokeTaper = 0;
  if (tipDelta > 0.06) {
    // Tapered brush / nib tips
    strokeTaper = clamp((tipDelta - 0.04) * 1.9, 0, 0.92);
  } else if (tipDelta < -0.05) {
    // Marker / ballpoint ink dwell at tips
    strokeTaper = clamp((tipDelta + 0.03) * 1.7, -0.45, 0);
  }
  strokeTaper = Number(strokeTaper.toFixed(2));

  // Compute signed strokeBow
  let strokeBow = 0;
  if (signedBows.length > 0) {
    const meanSigned = signedBows.reduce((a, b) => a + b, 0) / signedBows.length;
    const maxMag = median(absBows, 0);
    // Deadzone below 0.015 keeps truly geometric straight strokes dead-flat
    if (maxMag > 0.016) {
      const sign = Math.abs(meanSigned) > 0.004 ? Math.sign(meanSigned) : 1;
      const mag = clamp((maxMag - 0.014) * 8.5, 0, 0.72);
      strokeBow = Number((sign * mag).toFixed(2));
    }
  }

  // Compute terminalFlick from free-terminal tangent curvature
  let terminalFlick = 0;
  if (flickAngles.length > 0) {
    const medAngle = median(flickAngles, 0);
    // Deadzone ~0.22 rad (~12.5 deg) ignores discretization jitter
    terminalFlick = Number(clamp((medAngle - 0.2) * 1.15, 0, 0.9).toFixed(2));
  }

  // Compute strokeOvershoot from genuine crossing stubs past junctions
  const stubRatio = junctionStubs.length / Math.max(2, chains.length);
  const strokeOvershoot =
    junctionStubs.length > 0
      ? Number(clamp(stubRatio * 1.1 + junctionStubs.length * 0.08, 0, 0.85).toFixed(2))
      : 0;

  // Compute wobbleFreq from high-frequency vs low-frequency tremor ratio
  const hfMed = median(highFreqJitters, 0.25);
  const lfMed = median(lowFreqSways, 0.4);
  const freqRatio = hfMed / Math.max(0.12, lfMed);
  const wobbleFreq = Number(clamp(0.65 + freqRatio * 0.65, 0.55, 2.0).toFixed(2));

  // Compute organic baselineBounce energy from overall handwriting expressiveness
  const pVar = median(pressureVariances, 0);
  const organicEnergy =
    Math.abs(strokeBow) * 0.42 +
    terminalFlick * 0.28 +
    strokeOvershoot * 0.22 +
    measuredWobble * 0.45 +
    pVar * 0.35 +
    Math.max(0, strokeTaper) * 0.2;
  const baselineBounce =
    organicEnergy < 0.14
      ? 0
      : Number(clamp((organicEnergy - 0.12) * 0.78, 0, 0.85).toFixed(2));

  // Classify gesture tag
  const gestureTag = classifyGestureTag({
    strokeTaper,
    strokeBow,
    terminalFlick,
    strokeOvershoot,
    baselineBounce,
    measuredWobble,
  });

  return {
    pressureProfile,
    strokeTaper,
    strokeBow,
    terminalFlick,
    strokeOvershoot,
    baselineBounce,
    wobbleFreq,
    waistShift,
    gestureTag,
  };
}

function classifyGestureTag(m: {
  strokeTaper: number;
  strokeBow: number;
  terminalFlick: number;
  strokeOvershoot: number;
  baselineBounce: number;
  measuredWobble: number;
}): string {
  if (m.strokeTaper >= 0.32 && (Math.abs(m.strokeBow) >= 0.16 || m.terminalFlick >= 0.22)) {
    return 'Tapered Brush';
  }
  if (m.strokeTaper >= 0.28) {
    return 'Calligraphic Nib';
  }
  if (m.strokeTaper <= -0.15) {
    return 'Dwelled Marker';
  }
  if (Math.abs(m.strokeBow) >= 0.22 && m.terminalFlick >= 0.2) {
    return 'Fluid Hand Script';
  }
  if (m.measuredWobble >= 0.32 || m.strokeOvershoot >= 0.28) {
    return 'Sketchy Pen';
  }
  if (m.baselineBounce >= 0.18 || Math.abs(m.strokeBow) >= 0.14) {
    return 'Organic Hand';
  }
  return 'Architectural';
}

/** Aggregate HandwritingDuctus across multiple analyzed glyphs (for Alphabet Sheet mode) */
export function aggregateHandwritingDuctus(samples: HandwritingDuctus[]): HandwritingDuctus {
  if (samples.length === 0) {
    return { ...DEFAULT_DUCTUS, pressureProfile: [...FLAT_PRESSURE_PROFILE] };
  }
  if (samples.length === 1) return samples[0];

  const avg = (fn: (s: HandwritingDuctus) => number) =>
    samples.reduce((acc, s) => acc + fn(s), 0) / samples.length;

  const pressureProfile = Array.from({ length: PROFILE_SAMPLES }, (_, k) =>
    Number(avg((s) => s.pressureProfile[k] ?? 1.0).toFixed(3))
  );

  const strokeTaper = Number(avg((s) => s.strokeTaper).toFixed(2));
  const strokeBow = Number(avg((s) => s.strokeBow).toFixed(2));
  const terminalFlick = Number(avg((s) => s.terminalFlick).toFixed(2));
  const strokeOvershoot = Number(avg((s) => s.strokeOvershoot).toFixed(2));
  const baselineBounce = Number(avg((s) => s.baselineBounce).toFixed(2));
  const wobbleFreq = Number(avg((s) => s.wobbleFreq).toFixed(2));
  const waistShift = Number(avg((s) => s.waistShift).toFixed(3));

  const gestureTag = classifyGestureTag({
    strokeTaper,
    strokeBow,
    terminalFlick,
    strokeOvershoot,
    baselineBounce,
    measuredWobble: baselineBounce * 0.7,
  });

  return {
    pressureProfile,
    strokeTaper,
    strokeBow,
    terminalFlick,
    strokeOvershoot,
    baselineBounce,
    wobbleFreq,
    waistShift,
    gestureTag,
  };
}
