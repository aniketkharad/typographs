import polygonClipping from 'polygon-clipping';
import fitCurve from 'fit-curve';
import type {
  ConstructionParams,
  InkTrapSpec,
  MultiPoly,
  SkeletonStroke,
  Vec2,
} from '../types/typography';

type Ring = Vec2[];
type Poly = Ring[];

const DEG2RAD = Math.PI / 180;

/** Signed area of a ring in Y-up space: >0 is CCW, <0 is CW */
export function ringSignedArea(ring: Ring): number {
  let area = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

/** Ensure ring is closed (first === last) for polygon-clipping */
export function ensureClosedRing(ring: Ring): Ring {
  if (ring.length < 3) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
    return ring;
  }
  return [...ring, [first[0], first[1]]];
}

/** Remove duplicate consecutive points */
export function cleanRing(ring: Ring, eps = 0.25): Ring {
  const out: Ring = [];
  for (const pt of ring) {
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > eps) {
      out.push([pt[0], pt[1]]);
    }
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= eps) {
      out.pop();
    }
  }
  return out;
}

/** Sample a superellipse arc from angle a0 to a1 (radians) */
export function sampleSuperellipseArc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  tension: number,
  steps = 28
): Vec2[] {
  const pts: Vec2[] = [];
  const exp = 2 / Math.max(1.2, Math.min(6.0, tension));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = a0 + (a1 - a0) * t;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), exp);
    const y = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), exp);
    pts.push([x, y]);
  }
  return pts;
}

/** Sample a cubic Bezier curve into evenly-spaced-ish polyline points */
export function sampleCubicBezier(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  steps = 22
): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x =
      u * u * u * p0[0] +
      3 * u * u * t * p1[0] +
      3 * u * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      u * u * u * p0[1] +
      3 * u * u * t * p1[1] +
      3 * u * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

/** Sample a quadratic Bezier curve */
export function sampleQuadBezier(p0: Vec2, p1: Vec2, p2: Vec2, steps = 16): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return pts;
}

/** Sample a line with intermediate subdivisions so wobble/contrast work cleanly */
export function sampleLine(p0: Vec2, p1: Vec2, steps = 8): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }
  return pts;
}

/** Calligraphic directional half-width for a stroke with unit normal (nx, ny) */
function directionalHalfWidth(
  nx: number,
  ny: number,
  baseHalfW: number,
  contrast: number,
  penAngleRad: number
): number {
  const normalAngle = Math.atan2(ny, nx);
  const alpha = normalAngle - penAngleRad;
  const rx = baseHalfW;
  // Minimum hairline floor prevents self-intersections at extreme contrast
  const ry = Math.max(baseHalfW * (1 - contrast * 0.86), 5);
  const c = Math.cos(alpha);
  const s = Math.sin(alpha);
  return Math.hypot(rx * c, ry * s);
}

/** Build a serif polygon attached to an endpoint */
function buildSerifPolygon(
  anchor: Vec2,
  dir: Vec2, // unit tangent pointing AWAY from stroke interior (outward)
  halfStemW: number,
  serifLength: number,
  serifBracket: number,
  serifThickness: number,
  mode: 'both' | 'left' | 'right' | 'beak-down' | 'beak-up'
): Poly | null {
  if (serifLength < 2) return null;

  // Normal perpendicular to dir, oriented so (lx, ly) consistently points screen-left (-X) on vertical stems
  let lx = -dir[1];
  let ly = dir[0];
  if (lx > 0 || (Math.abs(lx) < 1e-4 && ly < 0)) {
    lx = -lx;
    ly = -ly;
  }

  const tx = dir[0];
  const ty = dir[1];

  // Beak serifs on horizontal bars (E, F, T, L, Z)
  if (mode === 'beak-down' || mode === 'beak-up') {
    const sign = mode === 'beak-down' ? -1 : 1;
    // Vertical beak pointing down or up from horizontal bar tip
    const beakLen = serifLength * 1.15;
    const beakW = Math.max(serifThickness * 0.92, 10);
    const flare = beakLen * 0.45 * serifBracket;
    // Anchor is at the bar tip; inward direction is (-tx, -ty)
    const bx = 0;
    const by = sign;
    const pts: Ring = [
      [anchor[0] - tx * (beakW + flare), anchor[1] + by * (halfStemW * 0.85)],
      [anchor[0], anchor[1] + by * (halfStemW * 0.85)],
      [anchor[0] + tx * 2, anchor[1] + by * (halfStemW + beakLen)],
      [anchor[0] - tx * beakW, anchor[1] + by * (halfStemW + beakLen)],
      [anchor[0] - tx * (beakW + flare * 0.35), anchor[1] + by * (halfStemW + beakLen * 0.32)],
    ];
    return [ensureClosedRing(pts)];
  }

  const extL = mode === 'both' || mode === 'left' ? serifLength : 0;
  const extR = mode === 'both' || mode === 'right' ? serifLength : 0;
  const t = Math.max(serifThickness, 8);
  const bracketH = t + serifLength * 0.55 * serifBracket;

  // Slight overlap into stem so boolean union is airtight
  const overlap = 4;
  const baseX = anchor[0] - tx * (t + overlap);
  const baseY = anchor[1] - ty * (t + overlap);

  const pts: Ring = [];
  // Top/outer flat foot edge (at anchor)
  const tipLeft: Vec2 = [anchor[0] + lx * (halfStemW + extL), anchor[1] + ly * (halfStemW + extL)];
  const tipRight: Vec2 = [anchor[0] - lx * (halfStemW + extR), anchor[1] - ly * (halfStemW + extR)];

  const shoulderLeft: Vec2 = [
    anchor[0] - tx * t + lx * (halfStemW + extL),
    anchor[1] - ty * t + ly * (halfStemW + extL),
  ];
  const shoulderRight: Vec2 = [
    anchor[0] - tx * t - lx * (halfStemW + extR),
    anchor[1] - ty * t - ly * (halfStemW + extR),
  ];

  const stemLeft: Vec2 = [
    anchor[0] - tx * (bracketH + overlap) + lx * halfStemW,
    anchor[1] - ty * (bracketH + overlap) + ly * halfStemW,
  ];
  const stemRight: Vec2 = [
    anchor[0] - tx * (bracketH + overlap) - lx * halfStemW,
    anchor[1] - ty * (bracketH + overlap) - ly * halfStemW,
  ];

  pts.push(tipRight, tipLeft, shoulderLeft);

  if (extL > 0 && serifBracket > 0.05) {
    const ctrlL: Vec2 = [
      anchor[0] - tx * t + lx * (halfStemW + extL * (1 - 0.65 * serifBracket)),
      anchor[1] - ty * t + ly * (halfStemW + extL * (1 - 0.65 * serifBracket)),
    ];
    const curveL = sampleQuadBezier(shoulderLeft, ctrlL, stemLeft, 6);
    for (let i = 1; i < curveL.length; i++) pts.push(curveL[i]);
  } else {
    pts.push(stemLeft);
  }

  // Stem core bridge
  pts.push([baseX, baseY]);

  if (extR > 0 && serifBracket > 0.05) {
    const ctrlR: Vec2 = [
      anchor[0] - tx * t - lx * (halfStemW + extR * (1 - 0.65 * serifBracket)),
      anchor[1] - ty * t - ly * (halfStemW + extR * (1 - 0.65 * serifBracket)),
    ];
    const curveR = sampleQuadBezier(stemRight, ctrlR, shoulderRight, 6);
    for (let i = 0; i < curveR.length; i++) pts.push(curveR[i]);
  } else {
    pts.push(stemRight, shoulderRight);
  }

  return [ensureClosedRing(pts)];
}

/** Deterministic hash in [-1, 1] for repeatable organic handwriting variation */
function detHash(i: number, seed: number): number {
  let x = Math.imul(i ^ seed, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x ^= x >>> 13;
  return ((x >>> 0) / 4294967295) * 2 - 1;
}

/** Linearly sample a normalized stroke pressure profile at arclength fraction t in [0, 1] */
function samplePressureProfile(profile: number[] | undefined, t: number): number {
  if (!profile || profile.length === 0) return 1.0;
  if (profile.length === 1) return Math.max(0.4, Math.min(1.4, profile[0]));
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (profile.length - 1);
  const idx = Math.floor(scaled);
  const next = Math.min(profile.length - 1, idx + 1);
  const frac = scaled - idx;
  return profile[idx] * (1 - frac) + profile[next] * frac;
}

/** Compute combined pressure/taper width multiplier along a stroke at t in [0, 1] */
function computePressureMultiplier(
  t: number,
  closed: boolean,
  params: ConstructionParams,
  strokeSeed: number
): number {
  const fidelity = params.ductusFidelity ?? 1;
  const taper = (params.strokeTaper ?? 0) * fidelity;

  if (closed) {
    // Closed loops (O, o, 0) need seamless periodic modulation at t=0 === t=1
    const phase = detHash(5, strokeSeed) * Math.PI;
    const mod = Math.sin(t * Math.PI * 2 + phase) * Math.abs(taper) * 0.14;
    return Math.max(0.75, Math.min(1.25, 1 + mod));
  }

  // Blend specimen's extracted medial-axis pressure curve with neutral 1.0 by fidelity
  const rawProf = samplePressureProfile(params.pressureProfile, t);
  const profMul = 1 + (rawProf - 1) * fidelity * 0.72;

  // Analytical tip taper (>0 = sharp brush taper, <0 = marker ink dwell bulb)
  let taperMul = 1.0;
  if (Math.abs(taper) > 0.01) {
    const tipZone = 0.24;
    const edgeDist = Math.min(t, 1 - t);
    const tipBlend = edgeDist < tipZone ? 1 - edgeDist / tipZone : 0;
    const smoothTip = tipBlend * tipBlend * (3 - 2 * tipBlend);
    if (taper > 0) {
      const midSwell = Math.sin(t * Math.PI) * taper * 0.1;
      taperMul = 1 + midSwell - smoothTip * taper * 0.56;
    } else {
      taperMul = 1 + smoothTip * Math.abs(taper) * 0.34;
    }
  }

  return Math.max(0.36, Math.min(1.42, profMul * taperMul));
}

/**
 * Transform a parametric SkeletonStroke with extracted Handwriting Ductus:
 * - Natural spine bow / flex on straight stems & bars
 * - Entry lead-in & exit flick curves on open terminals
 * - Organic stroke overshoot past junctions
 */
export function applyDuctusToStroke(
  stroke: SkeletonStroke,
  params: ConstructionParams,
  strokeSeed: number
): SkeletonStroke {
  const fidelity = params.ductusFidelity ?? 1;
  const bow = (params.strokeBow ?? 0) * fidelity;
  const flick = (params.terminalFlick ?? 0) * fidelity;
  const overshoot = (params.strokeOvershoot ?? 0) * fidelity;

  if (
    stroke.points.length < 2 ||
    (Math.abs(bow) < 0.015 && flick < 0.015 && overshoot < 0.015)
  ) {
    return stroke;
  }

  const basePts = cleanRing(stroke.points, 0.4);
  if (basePts.length < 2) return stroke;

  // Measure arclength & chord
  const cum: number[] = [0];
  for (let i = 1; i < basePts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(basePts[i][0] - basePts[i - 1][0], basePts[i][1] - basePts[i - 1][1]));
  }
  const totalArc = cum[cum.length - 1];
  if (totalArc < 35) return stroke; // Leave tiny punctuation dots untouched

  // Closed loops (O, o, 0): subtle organic hand asymmetry without breaking closure
  if (stroke.closed) {
    if (Math.abs(bow) < 0.04) return stroke;
    let cx = 0;
    let cy = 0;
    for (const [x, y] of basePts) {
      cx += x;
      cy += y;
    }
    cx /= basePts.length;
    cy /= basePts.length;
    const phase = detHash(11, strokeSeed) * Math.PI;
    const amp = Math.min(0.065, Math.abs(bow) * 0.075);
    const pts: Vec2[] = basePts.map(([x, y], idx) => {
      const a = (idx / basePts.length) * Math.PI * 2;
      const rScale = 1 + Math.sin(a * 2 + phase) * amp + Math.cos(a * 3 - phase) * amp * 0.45;
      return [cx + (x - cx) * rScale, cy + (y - cy) * rScale];
    });
    return { ...stroke, points: pts };
  }

  // Open stroke: resample to enough vertices for smooth bowing & flicking
  const targetSteps = Math.max(basePts.length - 1, Math.min(36, Math.ceil(totalArc / 24)));
  const resampled: Vec2[] = [];
  let seg = 0;
  for (let k = 0; k <= targetSteps; k++) {
    const target = (k / targetSteps) * totalArc;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg];
    const frac = span > 1e-6 ? (target - cum[seg]) / span : 0;
    resampled.push([
      basePts[seg][0] + (basePts[seg + 1][0] - basePts[seg][0]) * frac,
      basePts[seg][1] + (basePts[seg + 1][1] - basePts[seg][1]) * frac,
    ]);
  }

  // 1. Stroke crossing / overshoot past junctions
  if (overshoot > 0.02 && totalArc > 85) {
    const n = resampled.length;
    const extBase = Math.min(totalArc * 0.12, params.weight * 0.36 * overshoot);
    const extStart = extBase * (0.55 + (detHash(3, strokeSeed) + 1) * 0.35);
    const extEnd = extBase * (0.55 + (detHash(7, strokeSeed) + 1) * 0.35);

    // Tangent at start pointing outward
    const sdx = resampled[0][0] - resampled[1][0];
    const sdy = resampled[0][1] - resampled[1][1];
    const sl = Math.hypot(sdx, sdy) || 1;
    // Tangent at end pointing outward
    const edx = resampled[n - 1][0] - resampled[n - 2][0];
    const edy = resampled[n - 1][1] - resampled[n - 2][1];
    const el = Math.hypot(edx, edy) || 1;

    resampled.unshift([
      resampled[0][0] + (sdx / sl) * extStart,
      resampled[0][1] + (sdy / sl) * extStart,
    ]);
    resampled.push([
      resampled[resampled.length - 1][0] + (edx / el) * extEnd,
      resampled[resampled.length - 1][1] + (edy / el) * extEnd,
    ]);
  }

  // 2. Spine bow + asymmetric S-flex + terminal flicks
  const p0 = resampled[0];
  const p1 = resampled[resampled.length - 1];
  const chordDx = p1[0] - p0[0];
  const chordDy = p1[1] - p0[1];
  const chordLen = Math.hypot(chordDx, chordDy);
  const straightness = chordLen / Math.max(1, totalArc);

  // Straight stems & bars get full bow; already-curved arcs get gentle organic modulation
  const bowWeight = straightness > 0.86 ? 1.0 : 0.32;
  const bowVar = 0.72 + (detHash(13, strokeSeed) + 1) * 0.28;
  const sFlexDir = detHash(17, strokeSeed) >= 0 ? 1 : -1;
  const bowAmp = Math.min(54, Math.max(chordLen, 120) * 0.062 * bow * bowWeight * bowVar);

  // Chord unit normal (oriented consistently so vertical stems bow coherently)
  let cNx = chordLen > 1e-3 ? -chordDy / chordLen : 1;
  let cNy = chordLen > 1e-3 ? chordDx / chordLen : 0;
  if (Math.abs(chordDy) >= Math.abs(chordDx) && cNx < 0) {
    cNx = -cNx;
    cNy = -cNy;
  } else if (Math.abs(chordDx) > Math.abs(chordDy) && cNy < 0) {
    cNx = -cNx;
    cNy = -cNy;
  }

  // Dampen flick slightly when prominent architectural serifs are active
  const serifDamp = params.serifLength > 35 ? 0.35 : params.serifLength > 15 ? 0.65 : 1.0;
  const flickAmp =
    totalArc > 95 ? Math.min(44, params.weight * 0.46 * flick * serifDamp) : 0;
  const entryFlickSign = detHash(23, strokeSeed) >= 0 ? 1 : -1;

  const n = resampled.length;
  const deformed: Vec2[] = [];

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let x = resampled[i][0];
    let y = resampled[i][1];

    // Spine bow + subtle human wrist inflection
    if (Math.abs(bowAmp) > 0.2) {
      const arch = Math.sin(t * Math.PI);
      const sFlex = Math.sin(t * Math.PI * 2) * 0.22 * sFlexDir;
      const d = (arch + sFlex) * bowAmp;
      x += cNx * d;
      y += cNy * d;
    }

    // Entry lead-in hook (t in [0, 0.16]) & exit pen lift-off flick (t in [0.82, 1.0])
    if (flickAmp > 0.3) {
      const prev = resampled[Math.max(0, i - 1)];
      const next = resampled[Math.min(n - 1, i + 1)];
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const nx = -ty;
      const ny = tx;

      if (t < 0.16) {
        const u = 1 - t / 0.16;
        const kick = u * u * flickAmp * 0.65 * entryFlickSign;
        x += nx * kick;
        y += ny * kick;
      } else if (t > 0.82) {
        const u = (t - 0.82) / 0.18;
        // Favor slight rightward/upward lift-off flick at bottom/end of strokes
        const flickSign = nx >= -0.15 ? 1 : -1;
        const kick = u * u * flickAmp * flickSign;
        x += nx * kick + tx * (u * u * flickAmp * 0.35);
        y += ny * kick + ty * (u * u * flickAmp * 0.35);
      }
    }

    deformed.push([x, y]);
  }

  return { ...stroke, points: deformed };
}

/** Expand a single SkeletonStroke into one or more polygons (body + optional serifs) */
export function expandStroke(
  stroke: SkeletonStroke,
  params: ConstructionParams,
  strokeSeed = 1
): Poly[] {
  const rawPts = cleanRing(stroke.points, 0.5);
  if (rawPts.length < 2) return [];

  const penAngleRad = params.penAngle * DEG2RAD;
  const baseHalfW = (params.weight * 0.5) * (stroke.weightScale ?? 1.0);
  const contrast = params.contrast;
  const roundness =
    stroke.cap === 'round' ? 1 : stroke.cap === 'butt' ? 0 : params.terminalRound;

  const n = rawPts.length;
  // Precompute normalized arclength fraction t in [0, 1] for pressure/taper modulation
  const cumArc = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    cumArc[i] = cumArc[i - 1] + Math.hypot(rawPts[i][0] - rawPts[i - 1][0], rawPts[i][1] - rawPts[i - 1][1]);
  }
  const totalArc = Math.max(1e-4, cumArc[n - 1]);

  const leftPts: Vec2[] = [];
  const rightPts: Vec2[] = [];

  for (let i = 0; i < n; i++) {
    const prev = stroke.closed
      ? rawPts[(i - 1 + n) % n]
      : rawPts[Math.max(0, i - 1)];
    const curr = rawPts[i];
    const next = stroke.closed
      ? rawPts[(i + 1) % n]
      : rawPts[Math.min(n - 1, i + 1)];

    let dx1 = curr[0] - prev[0];
    let dy1 = curr[1] - prev[1];
    const l1 = Math.hypot(dx1, dy1);
    if (l1 > 1e-6) {
      dx1 /= l1;
      dy1 /= l1;
    }

    let dx2 = next[0] - curr[0];
    let dy2 = next[1] - curr[1];
    const l2 = Math.hypot(dx2, dy2);
    if (l2 > 1e-6) {
      dx2 /= l2;
      dy2 /= l2;
    }

    let tx: number;
    let ty: number;
    let miterScale = 1.0;

    if (!stroke.closed && i === 0) {
      tx = dx2;
      ty = dy2;
    } else if (!stroke.closed && i === n - 1) {
      tx = dx1;
      ty = dy1;
    } else {
      const sx = dx1 + dx2;
      const sy = dy1 + dy2;
      const sl = Math.hypot(sx, sy);
      if (sl < 1e-4) {
        tx = dx1;
        ty = dy1;
      } else {
        tx = sx / sl;
        ty = sy / sl;
        // Miter projection clamping to avoid spiky artifacts
        const n1x = -dy1;
        const n1y = dx1;
        const nmx = -ty;
        const nmy = tx;
        const dot = Math.max(0.42, n1x * nmx + n1y * nmy);
        miterScale = Math.min(1.65, 1 / dot);
      }
    }

    const nx = -ty;
    const ny = tx;
    const t = cumArc[i] / totalArc;
    const pressureMul = computePressureMultiplier(t, !!stroke.closed, params, strokeSeed);
    const hw = Math.max(
      4.5,
      directionalHalfWidth(nx, ny, baseHalfW, contrast, penAngleRad) * pressureMul * miterScale
    );

    leftPts.push([curr[0] + nx * hw, curr[1] + ny * hw]);
    rightPts.push([curr[0] - nx * hw, curr[1] - ny * hw]);
  }

  const polys: Poly[] = [];

  if (stroke.closed) {
    // Closed ring (e.g. O, o, 0): one loop is outer, one is inner counter
    const areaL = Math.abs(ringSignedArea(leftPts));
    const areaR = Math.abs(ringSignedArea(rightPts));
    const outer = areaL >= areaR ? leftPts : rightPts;
    const inner = areaL >= areaR ? rightPts : leftPts;

    // If stroke is thicker than hole, collapse hole safely
    if (Math.min(areaL, areaR) > 120) {
      polys.push([ensureClosedRing(outer), ensureClosedRing(inner)]);
    } else {
      polys.push([ensureClosedRing(outer)]);
    }
    return polys;
  }

  // Open stroke: stitch left -> end cap -> right (reversed) -> start cap
  const body: Ring = [...leftPts];
  const effTaper = Math.max(0, (params.strokeTaper ?? 0) * (params.ductusFidelity ?? 1));

  // End cap
  const pEnd = rawPts[n - 1];
  const pEndPrev = rawPts[n - 2];
  let endTx = pEnd[0] - pEndPrev[0];
  let endTy = pEnd[1] - pEndPrev[1];
  const endL = Math.hypot(endTx, endTy) || 1;
  endTx /= endL;
  endTy /= endL;
  const endNx = -endTy;
  const endNy = endTx;
  const endPressure = computePressureMultiplier(1, false, params, strokeSeed);
  const endHW = Math.max(
    4.5,
    directionalHalfWidth(endNx, endNy, baseHalfW, contrast, penAngleRad) * endPressure
  );

  const endCapRound = Math.max(roundness, effTaper * 0.75);
  if (endCapRound > 0.04 && (!stroke.endSerif || stroke.endSerif === 'none' || params.serifLength < 2)) {
    const capSteps = 7;
    const capDepth = endHW * (roundness + effTaper * 0.85);
    for (let k = 1; k < capSteps; k++) {
      const phi = (k / capSteps) * Math.PI; // 0 to PI from left to right around tip
      const along = Math.sin(phi) * capDepth;
      const across = Math.cos(phi) * endHW;
      body.push([
        pEnd[0] + endTx * along + endNx * across,
        pEnd[1] + endTy * along + endNy * across,
      ]);
    }
  }

  for (let i = rightPts.length - 1; i >= 0; i--) {
    body.push(rightPts[i]);
  }

  // Start cap
  const pStart = rawPts[0];
  const pStartNext = rawPts[1];
  let startTx = pStart[0] - pStartNext[0]; // pointing outward from start
  let startTy = pStart[1] - pStartNext[1];
  const startL = Math.hypot(startTx, startTy) || 1;
  startTx /= startL;
  startTy /= startL;
  const startNx = -startTy;
  const startNy = startTx;
  const startPressure = computePressureMultiplier(0, false, params, strokeSeed);
  const startHW = Math.max(
    4.5,
    directionalHalfWidth(startNx, startNy, baseHalfW, contrast, penAngleRad) * startPressure
  );

  const startCapRound = Math.max(roundness, effTaper * 0.75);
  if (startCapRound > 0.04 && (!stroke.startSerif || stroke.startSerif === 'none' || params.serifLength < 2)) {
    const capSteps = 7;
    const capDepth = startHW * (roundness + effTaper * 0.85);
    for (let k = 1; k < capSteps; k++) {
      const phi = (k / capSteps) * Math.PI;
      const along = Math.sin(phi) * capDepth;
      const across = Math.cos(phi) * startHW;
      body.push([
        pStart[0] + startTx * along + startNx * across,
        pStart[1] + startTy * along + startNy * across,
      ]);
    }
  }

  polys.push([ensureClosedRing(body)]);

  // Add serifs if requested
  if (params.serifLength >= 2) {
    const serifThick = Math.max(
      10,
      params.weight * (0.48 - params.contrast * 0.28)
    );
    if (stroke.startSerif && stroke.startSerif !== 'none') {
      const sp = buildSerifPolygon(
        pStart,
        [startTx, startTy],
        startHW,
        params.serifLength,
        params.serifBracket,
        serifThick,
        stroke.startSerif
      );
      if (sp) polys.push(sp);
    }
    if (stroke.endSerif && stroke.endSerif !== 'none') {
      const ep = buildSerifPolygon(
        pEnd,
        [endTx, endTy],
        endHW,
        params.serifLength,
        params.serifBracket,
        serifThick,
        stroke.endSerif
      );
      if (ep) polys.push(ep);
    }
  }

  return polys;
}

/** Build an ink trap subtraction wedge polygon */
function buildInkTrapPoly(trap: InkTrapSpec, strength: number): Poly {
  const w = trap.width * strength;
  const d = trap.depth * strength;
  const bx = trap.bisector[0];
  const by = trap.bisector[1];
  const px = -by;
  const py = bx;
  const [vx, vy] = trap.vertex;

  const base: Vec2 = [vx - bx * 14, vy - by * 14];
  const tip: Vec2 = [vx + bx * d, vy + by * d];
  const ring: Ring = [
    [base[0] + px * (w * 0.65), base[1] + py * (w * 0.65)],
    [tip[0] + px * (w * 0.18), tip[1] + py * (w * 0.18)],
    [tip[0] - px * (w * 0.18), tip[1] - py * (w * 0.18)],
    [base[0] - px * (w * 0.65), base[1] - py * (w * 0.65)],
  ];
  return [ensureClosedRing(ring)];
}

/** Deterministic smooth 1D value noise for hand-drawn organic wobble */
function hash1D(i: number, seed: number): number {
  let x = Math.imul(i ^ seed, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x ^= x >>> 13;
  return ((x >>> 0) / 4294967295) * 2 - 1;
}

function smoothNoise1D(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash1D(i, seed) * (1 - u) + hash1D(i + 1, seed) * u;
}

/** Subdivide long segments and apply deterministic organic wobble along normals */
function applyOrganicWobble(
  ring: Ring,
  wobble: number,
  seed: number,
  wobbleFreq = 1.0
): Ring {
  if (wobble < 0.01 || ring.length < 3) return ring;

  // Subdivide long edges so wobble looks hand-inked rather than jagged polygons
  const subdivided: Ring = [];
  const maxStep = Math.max(16, Math.round(26 / Math.max(0.7, wobbleFreq)));
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(dist / maxStep));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      subdivided.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }

  const amp = wobble * 12;
  const f1 = 0.018 * Math.max(0.5, Math.min(2.2, wobbleFreq));
  const f2 = 0.052 * Math.max(0.5, Math.min(2.2, wobbleFreq));
  const out: Ring = [];
  const n = subdivided.length;
  let arc = 0;

  for (let i = 0; i < n; i++) {
    const prev = subdivided[(i - 1 + n) % n];
    const curr = subdivided[i];
    const next = subdivided[(i + 1) % n];
    if (i > 0) arc += Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);

    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;

    const n1 = smoothNoise1D(arc * f1, seed);
    const n2 = smoothNoise1D(arc * f2, seed + 137) * 0.45;
    const disp = (n1 + n2) * amp;
    out.push([curr[0] + nx * disp, curr[1] + ny * disp]);
  }
  return out;
}

/**
 * Apply deterministic per-glyph handwriting rhythm:
 * subtle baseline bounce, micro-tilt rotation, and gentle vertical breathing
 * so words flow like human handwriting rather than sitting on a rigid steel grid.
 */
export function applyHandwritingRhythm(
  multiPoly: MultiPoly,
  skeleton: SkeletonStroke[],
  params: ConstructionParams,
  charSeed: number,
  dampen = 1.0
): { multiPoly: MultiPoly; skeleton: SkeletonStroke[] } {
  const bounce = (params.baselineBounce ?? 0) * (params.ductusFidelity ?? 1) * dampen;
  if (bounce < 0.02 || multiPoly.length === 0) {
    return { multiPoly, skeleton };
  }

  const bbox = computeMultiPolyBBox(multiPoly);
  const cx = (bbox.xMin + bbox.xMax) * 0.5;
  const cy = (bbox.yMin + bbox.yMax) * 0.5;

  const dy = detHash(101, charSeed) * 20 * bounce;
  const rotDeg = detHash(211, charSeed) * 2.8 * bounce;
  const scaleY = 1 + detHash(307, charSeed) * 0.036 * bounce;
  const rad = rotDeg * DEG2RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const xform = ([x, y]: Vec2): Vec2 => {
    const dx = x - cx;
    const ry = (y - cy) * scaleY;
    return [cx + dx * c - ry * s, cy + dx * s + ry * c + dy];
  };

  return {
    multiPoly: multiPoly.map((poly) => poly.map((ring) => ring.map(xform))),
    skeleton: skeleton.map((st) => ({ ...st, points: st.points.map(xform) })),
  };
}

/** Apply slant/italic shear around baseline (y=0) */
export function applySlant(multiPoly: MultiPoly, slantDeg: number): MultiPoly {
  if (Math.abs(slantDeg) < 0.05) return multiPoly;
  const k = Math.tan(slantDeg * DEG2RAD);
  return multiPoly.map((poly) =>
    poly.map((ring) => ring.map(([x, y]) => [x + y * k, y] as Vec2))
  );
}

/** Boolean union all polygons, subtract ink traps, apply slant & organic wobble */
export function unionAndFinalize(
  polygons: Poly[],
  inkTraps: InkTrapSpec[],
  params: ConstructionParams,
  seed: number
): MultiPoly {
  if (polygons.length === 0) return [];

  let combined: MultiPoly;
  try {
    if (polygons.length === 1) {
      combined = polygonClipping.union(polygons[0] as unknown as polygonClipping.Geom) as unknown as MultiPoly;
    } else {
      combined = polygonClipping.union(
        polygons[0] as unknown as polygonClipping.Geom,
        ...(polygons.slice(1) as unknown as polygonClipping.Geom[])
      ) as unknown as MultiPoly;
    }

    if (params.inkTrap > 0.02 && inkTraps.length > 0 && combined.length > 0) {
      const trapPolys = inkTraps.map((t) => buildInkTrapPoly(t, params.inkTrap));
      combined = polygonClipping.difference(
        combined as unknown as polygonClipping.Geom,
        ...(trapPolys as unknown as polygonClipping.Geom[])
      ) as unknown as MultiPoly;
    }
  } catch {
    combined = [polygons[0]];
  }

  // Normalize winding: outer CW (<0 in Y-up), holes CCW (>0 in Y-up), clean duplicates
  const normalized: MultiPoly = [];
  for (let pIdx = 0; pIdx < combined.length; pIdx++) {
    const poly = combined[pIdx];
    const outPoly: Poly = [];
    for (let rIdx = 0; rIdx < poly.length; rIdx++) {
      let ring = cleanRing(poly[rIdx], 0.4);
      if (ring.length < 3) continue;

      if (params.wobble > 0.01) {
        ring = applyOrganicWobble(
          ring,
          params.wobble,
          seed * 31 + pIdx * 7 + rIdx,
          params.wobbleFreq ?? 1.0
        );
      }

      const area = ringSignedArea(ring);
      if (Math.abs(area) < 12) continue;
      // Outer ring (rIdx === 0) -> CW (area < 0 in Y-up); Hole -> CCW (area > 0)
      if (rIdx === 0 && area > 0) ring = [...ring].reverse();
      if (rIdx > 0 && area < 0) ring = [...ring].reverse();

      outPoly.push(ring);
    }
    if (outPoly.length > 0) normalized.push(outPoly);
  }

  return applySlant(normalized, params.slant);
}

/** Round coordinate for compact SVG path output */
function fmt(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
}

/** Convert a closed ring into a clean SVG path using corner detection + fit-curve cubic Beziers */
function ringToSvgPath(ring: Ring, flipY: boolean, smoothing: number): string {
  const pts = cleanRing(ring, 0.4);
  const n = pts.length;
  if (n < 3) return '';

  const fy = (y: number) => (flipY ? -y : y);

  // Detect sharp corners (angle change > 34 degrees)
  const cornerIndices: number[] = [];
  const cosThreshold = Math.cos(34 * DEG2RAD);

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    let v1x = curr[0] - prev[0];
    let v1y = curr[1] - prev[1];
    let v2x = next[0] - curr[0];
    let v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-4 || l2 < 1e-4) continue;
    v1x /= l1;
    v1y /= l1;
    v2x /= l2;
    v2y /= l2;
    const dot = v1x * v2x + v1y * v2y;
    if (dot < cosThreshold) {
      cornerIndices.push(i);
    }
  }

  // Ensure at least 2 split points on a closed loop so start !== end for curve fitting & straightness checks
  let splits: number[];
  if (cornerIndices.length >= 2) {
    splits = cornerIndices;
  } else if (cornerIndices.length === 1) {
    const c0 = cornerIndices[0];
    const opp = (c0 + Math.floor(n / 2)) % n;
    splits = c0 < opp ? [c0, opp] : [opp, c0];
  } else {
    splits = [0, Math.floor(n / 2)];
  }

  const startIdx = splits[0];
  let d = `M${fmt(pts[startIdx][0])} ${fmt(fy(pts[startIdx][1]))}`;

  for (let s = 0; s < splits.length; s++) {
    const i0 = splits[s];
    const i1 = splits[(s + 1) % splits.length];

    const seg: Vec2[] = [];
    let idx = i0;
    let guard = 0;
    while (guard <= n + 1) {
      seg.push(pts[idx]);
      if (idx === i1 && seg.length > 1) break;
      idx = (idx + 1) % n;
      guard++;
    }

    if (seg.length <= 2) {
      const end = seg[seg.length - 1];
      d += ` L${fmt(end[0])} ${fmt(fy(end[1]))}`;
      continue;
    }

    // Check if segment is practically straight (only valid when endpoints are distinct)
    const a = seg[0];
    const b = seg[seg.length - 1];
    const chordLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let maxDev = Infinity;
    if (chordLen > 1e-3) {
      maxDev = 0;
      for (let k = 1; k < seg.length - 1; k++) {
        const cross = Math.abs(
          (seg[k][0] - a[0]) * (b[1] - a[1]) - (seg[k][1] - a[1]) * (b[0] - a[0])
        );
        maxDev = Math.max(maxDev, cross / chordLen);
      }
    }

    if (maxDev < 0.85) {
      d += ` L${fmt(b[0])} ${fmt(fy(b[1]))}`;
    } else {
      try {
        const curves = fitCurve(seg, Math.max(0.8, smoothing));
        if (curves.length === 0) {
          d += ` L${fmt(b[0])} ${fmt(fy(b[1]))}`;
        } else {
          for (const [, c1, c2, p3] of curves) {
            d += ` C${fmt(c1[0])} ${fmt(fy(c1[1]))} ${fmt(c2[0])} ${fmt(fy(c2[1]))} ${fmt(p3[0])} ${fmt(fy(p3[1]))}`;
          }
        }
      } catch {
        for (let k = 1; k < seg.length; k++) {
          d += ` L${fmt(seg[k][0])} ${fmt(fy(seg[k][1]))}`;
        }
      }
    }
  }

  return d + ' Z';
}

/** Convert MultiPoly to SVG path string (both Y-up for font and Y-down for SVG screen) */
export function multiPolyToSvgPaths(
  multiPoly: MultiPoly,
  smoothing: number
): { fontYUp: string; screenYDown: string } {
  const upParts: string[] = [];
  const downParts: string[] = [];

  for (const poly of multiPoly) {
    for (const ring of poly) {
      const up = ringToSvgPath(ring, false, smoothing);
      const down = ringToSvgPath(ring, true, smoothing);
      if (up) upParts.push(up);
      if (down) downParts.push(down);
    }
  }

  return {
    fontYUp: upParts.join(' '),
    screenYDown: downParts.join(' '),
  };
}

/** Compute bounding box of MultiPoly in font Y-up space */
export function computeMultiPolyBBox(multiPoly: MultiPoly): {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
} {
  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;

  for (const poly of multiPoly) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < xMin) xMin = x;
        if (y < yMin) yMin = y;
        if (x > xMax) xMax = x;
        if (y > yMax) yMax = y;
      }
    }
  }

  if (!Number.isFinite(xMin)) {
    return { xMin: 0, yMin: 0, xMax: 0, yMax: 0 };
  }
  return { xMin, yMin, xMax, yMax };
}

/** Translate MultiPoly by (dx, dy) */
export function translateMultiPoly(
  multiPoly: MultiPoly,
  dx: number,
  dy: number
): MultiPoly {
  return multiPoly.map((poly) =>
    poly.map((ring) => ring.map(([x, y]) => [x + dx, y + dy] as Vec2))
  );
}
