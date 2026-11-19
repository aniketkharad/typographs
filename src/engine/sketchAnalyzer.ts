import ImageTracer from 'imagetracerjs';
import polygonClipping from 'polygon-clipping';
import {
  aggregateHandwritingDuctus,
  extractHandwritingDuctus,
} from './ductusAnalyzer';
import {
  cleanRing,
  ensureClosedRing,
  ringSignedArea,
  sampleQuadBezier,
} from './geometry';
import { REFERENCE_WIDTH_RATIOS } from './glyphDefinitions';
import type {
  DetectedBox,
  HandwritingDuctus,
  MultiPoly,
  SketchMode,
  SketchProcessingOptions,
  TracedGlyphData,
  TypographicDNA,
  Vec2,
} from '../types/typography';

export interface SketchAnalysisResult {
  dna: TypographicDNA;
  tracedGlyphs: Record<string, TracedGlyphData>;
  detectedBoxes: DetectedBox[];
  previewDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  otsuThreshold: number;
}

/** Compute Otsu's optimal grayscale threshold (0..255) */
function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;

  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > maxVar) {
      maxVar = varBetween;
      threshold = t;
    }
  }
  return threshold;
}

/** 1D Felzenszwalb-Huttenlocher exact squared Euclidean distance transform */
function edt1d(f: Float32Array, n: number): Float32Array {
  const d = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;

  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (k > 0 && s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const diff = q - v[k];
    d[q] = diff * diff + f[v[k]];
  }
  return d;
}

/** Exact 2D Euclidean Distance Transform: returns distance to nearest 0 (background) pixel */
export function computeDistanceTransform(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e9;
  const grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grid[i] = mask[i] ? INF : 0;
  }

  // Pass 1: columns
  const col = new Float32Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = grid[y * w + x];
    const d = edt1d(col, h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }

  // Pass 2: rows
  const row = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) row[x] = grid[off + x];
    const d = edt1d(row, w);
    for (let x = 0; x < w; x++) grid[off + x] = Math.sqrt(d[x]);
  }

  return grid;
}

/** 3x3 majority/median denoise on binary mask */
function denoiseMask(mask: Uint8Array, w: number, h: number, passes: number): Uint8Array {
  let curr = mask;
  for (let p = 0; p < passes; p++) {
    const next = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const row = (y + dy) * w + x;
          sum += curr[row - 1] + curr[row] + curr[row + 1];
        }
        next[y * w + x] = sum >= 5 ? 1 : 0;
      }
    }
    curr = next;
  }
  return curr;
}

interface RawComponent {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  area: number;
}

/** Extract 8-connected components from binary foreground mask */
function findComponents(mask: Uint8Array, w: number, h: number): RawComponent[] {
  const visited = new Uint8Array(w * h);
  const comps: RawComponent[] = [];
  const queue = new Int32Array(w * h);
  const minArea = Math.max(12, Math.floor(w * h * 0.00008));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!mask[idx] || visited[idx]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      visited[idx] = 1;

      let xMin = x;
      let xMax = x;
      let yMin = y;
      let yMax = y;
      let area = 0;

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = (curr - cx) / w;
        area++;
        if (cx < xMin) xMin = cx;
        if (cx > xMax) xMax = cx;
        if (cy < yMin) yMin = cy;
        if (cy > yMax) yMax = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = ny * w + nx;
            if (mask[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      if (area >= minArea) {
        comps.push({ xMin, yMin, xMax, yMax, area });
      }
    }
  }
  return comps;
}

/** Merge nearby components (such as dots of i/j or broken pen strokes) for alphabet sheet mode */
function mergeSheetComponents(comps: RawComponent[], mergeGapRatio: number): RawComponent[] {
  if (comps.length <= 1) return comps;
  const heights = comps.map((c) => c.yMax - c.yMin + 1).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length * 0.65)] || 40;
  const gapY = medianH * mergeGapRatio * 1.4;
  const gapX = medianH * mergeGapRatio * 0.32;

  const boxes = comps.map((c) => ({ ...c }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        // Horizontal overlap or very close horizontally while stacked vertically (dots on i, j, :, !, ?)
        const hOverlap = Math.min(a.xMax, b.xMax) - Math.max(a.xMin, b.xMin);
        const vDist = Math.max(0, Math.max(a.yMin - b.yMax, b.yMin - a.yMax));
        const hDist = Math.max(0, Math.max(a.xMin - b.xMax, b.xMin - a.xMax));

        const minW = Math.min(a.xMax - a.xMin, b.xMax - b.xMin) + 1;
        const stacked = hOverlap > -gapX && hOverlap > -minW * 0.2 && vDist <= gapY;
        const overlapping = hDist <= 2 && vDist <= 2;

        if (stacked || overlapping) {
          a.xMin = Math.min(a.xMin, b.xMin);
          a.yMin = Math.min(a.yMin, b.yMin);
          a.xMax = Math.max(a.xMax, b.xMax);
          a.yMax = Math.max(a.yMax, b.yMax);
          a.area += b.area;
          boxes.splice(j, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
  return boxes;
}

/** Sort detected glyph boxes into reading order (row by row, left to right) */
function sortReadingOrder(boxes: RawComponent[]): RawComponent[] {
  if (boxes.length <= 1) return boxes;
  const sortedByY = [...boxes].sort((a, b) => (a.yMin + a.yMax) * 0.5 - (b.yMin + b.yMax) * 0.5);
  const rows: RawComponent[][] = [];

  for (const box of sortedByY) {
    const cy = (box.yMin + box.yMax) * 0.5;
    const h = box.yMax - box.yMin + 1;
    let placed = false;
    for (const row of rows) {
      const rowCy =
        row.reduce((acc, r) => acc + (r.yMin + r.yMax) * 0.5, 0) / row.length;
      const rowH =
        row.reduce((acc, r) => acc + (r.yMax - r.yMin + 1), 0) / row.length;
      if (Math.abs(cy - rowCy) < Math.max(h, rowH) * 0.58) {
        row.push(box);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([box]);
  }

  for (const row of rows) {
    row.sort((a, b) => a.xMin - b.xMin);
  }
  return rows.flat();
}

interface GlyphMetricsSample {
  weightNorm: number;
  contrast: number;
  penAngle: number;
  slant: number;
  widthRatio: number;
  serifLength: number;
  serifBracket: number;
  tension: number;
  roundness: number;
  wobble: number;
  ductus: HandwritingDuctus;
}

/** Extract Typographic DNA metrics from a single cropped glyph binary mask */
function analyzeGlyphMaskDNA(
  mask: Uint8Array,
  w: number,
  h: number,
  char: string
): GlyphMetricsSample {
  const edt = computeDistanceTransform(mask, w, h);

  // Collect medial ridge diameters + directional thicknesses via Sobel boundary gradients
  const ridgeDiameters: number[] = [];
  const vertStemThick: number[] = [];
  const horizBarThick: number[] = [];
  const slantAngles: number[] = [];
  const diagAngles: number[] = [];

  let borderPixels = 0;
  let inkPixels = 0;
  let cornerCount = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      inkPixels++;

      const d = edt[idx];
      // Check if local ridge maximum (approximate medial axis)
      if (
        d >= 1.2 &&
        d >= edt[idx - 1] &&
        d >= edt[idx + 1] &&
        d >= edt[idx - w] &&
        d >= edt[idx + w]
      ) {
        ridgeDiameters.push(d * 2);
      }

      // Check if boundary pixel (has at least one 4-neighbor == 0)
      const isBorder =
        !mask[idx - 1] || !mask[idx + 1] || !mask[idx - w] || !mask[idx + w];
      if (!isBorder) continue;
      borderPixels++;

      // Sobel gradient on mask
      const gx =
        -mask[(y - 1) * w + (x - 1)] +
        mask[(y - 1) * w + (x + 1)] -
        2 * mask[y * w + (x - 1)] +
        2 * mask[y * w + (x + 1)] -
        mask[(y + 1) * w + (x - 1)] +
        mask[(y + 1) * w + (x + 1)];
      const gy =
        -mask[(y - 1) * w + (x - 1)] -
        2 * mask[(y - 1) * w + x] -
        mask[(y - 1) * w + (x + 1)] +
        mask[(y + 1) * w + (x - 1)] +
        2 * mask[(y + 1) * w + x] +
        mask[(y + 1) * w + (x + 1)];

      const gMag = Math.hypot(gx, gy);
      if (gMag < 0.5) continue;

      // March inward along gradient to estimate local cross-section width
      const nx = gx / gMag;
      const ny = gy / gMag;
      let maxR = d;
      for (let step = 1; step <= Math.min(w, h) * 0.35; step++) {
        const sx = Math.round(x + nx * step);
        const sy = Math.round(y + ny * step);
        if (sx < 0 || sx >= w || sy < 0 || sy >= h || !mask[sy * w + sx]) break;
        const sd = edt[sy * w + sx];
        if (sd > maxR) maxR = sd;
      }

      const localThick = maxR * 2;
      const absNx = Math.abs(nx);
      const absNy = Math.abs(ny);

      if (absNx > 0.8) {
        vertStemThick.push(localThick);
        // Tangent of vertical edge -> slant angle
        const tx = -ny;
        const ty = nx;
        const angleDeg = (Math.atan2(tx, Math.abs(ty)) * 180) / Math.PI;
        if (Math.abs(angleDeg) < 26) {
          slantAngles.push(angleDeg);
        }
      } else if (absNy > 0.8) {
        horizBarThick.push(localThick);
      } else {
        diagAngles.push((Math.atan2(ny, nx) * 180) / Math.PI);
      }

      // Corner proxy: strong curvature in 3x3 neighborhood
      const nSum =
        mask[(y - 1) * w + x - 1] +
        mask[(y - 1) * w + x] +
        mask[(y - 1) * w + x + 1] +
        mask[y * w + x - 1] +
        mask[y * w + x + 1] +
        mask[(y + 1) * w + x - 1] +
        mask[(y + 1) * w + x] +
        mask[(y + 1) * w + x + 1];
      if (nSum <= 3) cornerCount++;
    }
  }

  const median = (arr: number[], fallback: number): number => {
    if (arr.length === 0) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.5)];
  };

  const percentile = (arr: number[], p: number, fallback: number): number => {
    if (arr.length === 0) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(s.length * p))];
  };

  const stemPx = percentile(vertStemThick, 0.65, median(ridgeDiameters, h * 0.12));
  const barPx = median(horizBarThick, stemPx * 0.85);
  const weightNorm = Math.max(26, Math.min(160, (stemPx / Math.max(1, h)) * 700));

  const contrastRaw = stemPx > 1 ? 1 - barPx / stemPx : 0.2;
  const contrast = Math.max(0.0, Math.min(0.82, contrastRaw));

  const slant = Math.max(-14, Math.min(22, median(slantAngles, 0) * 0.85));

  // Estimate pen angle from contrast + diagonal asymmetry
  const penAngle = contrast > 0.18 ? Math.max(-35, Math.min(35, median(diagAngles, 15) * 0.25)) : 8;

  // Width ratio normalized against reference width for this char
  const refRatio = REFERENCE_WIDTH_RATIOS[char] ?? 0.78;
  const observedRatio = w / Math.max(1, h);
  const widthRatio = Math.max(0.68, Math.min(1.42, observedRatio / refRatio));

  // Serif detection: compare horizontal ink span in top/bottom 10% bands vs inner bands
  const bandH = Math.max(2, Math.floor(h * 0.1));
  let topBandInk = 0;
  let botBandInk = 0;
  for (let y = 0; y < bandH; y++) {
    for (let x = 0; x < w; x++) {
      topBandInk += mask[y * w + x];
      botBandInk += mask[(h - 1 - y) * w + x];
    }
  }
  topBandInk /= bandH;
  botBandInk /= bandH;

  let topInnerInk = 0;
  let botInnerInk = 0;
  const y1 = Math.floor(h * 0.18);
  const y2 = Math.floor(h * 0.28);
  const y3 = Math.floor(h * 0.72);
  const y4 = Math.floor(h * 0.82);
  for (let y = y1; y < y2; y++) {
    for (let x = 0; x < w; x++) topInnerInk += mask[y * w + x];
  }
  for (let y = y3; y < y4; y++) {
    for (let x = 0; x < w; x++) botInnerInk += mask[y * w + x];
  }
  topInnerInk /= Math.max(1, y2 - y1);
  botInnerInk /= Math.max(1, y4 - y3);

  const topFlare = topBandInk / Math.max(1, topInnerInk);
  const botFlare = botBandInk / Math.max(1, botInnerInk);
  const flareRatio = Math.max(topFlare, botFlare);
  const serifLength =
    flareRatio > 1.15 ? Math.min(72, (flareRatio - 1.1) * 95) : 0;
  const serifBracket = serifLength > 0 ? Math.min(0.85, 0.35 + contrast * 0.55) : 0.4;

  // Curvature tension & roundness
  const cornerDensity = cornerCount / Math.max(1, borderPixels);
  const roundness = Math.max(0.05, Math.min(0.85, 1 - cornerDensity * 9));
  const fillRatio = inkPixels / Math.max(1, w * h);
  const tension = Math.max(1.7, Math.min(3.8, 1.9 + fillRatio * 2.4));

  // Roughness / wobble proxy from perimeter-to-area ratio vs smooth stroke expectation
  const expectedPerimeter = (2 * inkPixels) / Math.max(2, stemPx);
  const irregularity = borderPixels / Math.max(1, expectedPerimeter) - 1.05;
  const wobble = Math.max(0.0, Math.min(0.85, irregularity * 0.55));

  // Extract medial-axis handwriting ductus (pressure profile, spine bow, flick, overshoot, waist)
  const ductus = extractHandwritingDuctus(mask, edt, w, h, char, stemPx, wobble);

  return {
    weightNorm,
    contrast,
    penAngle,
    slant,
    widthRatio,
    serifLength,
    serifBracket,
    tension,
    roundness,
    wobble,
    ductus,
  };
}

/** Vectorize a cropped binary glyph mask into clean font-space MultiPoly using imagetracerjs + polygon-clipping */
function traceMaskToFontContours(
  mask: Uint8Array,
  w: number,
  h: number,
  char: string,
  simplify: number
): { contours: MultiPoly; rawWidth: number } {
  const pad = 8;
  const cw = w + pad * 2;
  const ch = h + pad * 2;

  const imgData = new ImageData(cw, ch);
  const data = imgData.data;
  for (let i = 0; i < cw * ch; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        const idx = ((y + pad) * cw + (x + pad)) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 255;
      }
    }
  }

  const traceData = ImageTracer.imagedataToTracedata(imgData, {
    ltres: Math.max(0.4, simplify * 0.7),
    qtres: Math.max(0.4, simplify * 0.7),
    pathomit: 6,
    rightangleenhance: false,
    colorsampling: 0,
    numberofcolors: 2,
    pal: [
      { r: 0, g: 0, b: 0, a: 255 },
      { r: 255, g: 255, b: 255, a: 255 },
    ],
    blurradius: 0,
    roundcoords: 2,
  });

  // Determine vertical metric mapping based on character category
  const isLower = /^[a-z]$/.test(char);
  const hasAscender = /^[bdfhklt]$/.test(char);
  const hasDescender = /^[gjpqy]$/.test(char);

  let targetBottom = 0;
  let targetHeight = 700;
  if (isLower) {
    if (hasAscender) {
      targetBottom = 0;
      targetHeight = 750;
    } else if (hasDescender) {
      targetBottom = -210;
      targetHeight = 690;
    } else {
      targetBottom = 0;
      targetHeight = 480;
    }
  }

  const scale = targetHeight / Math.max(1, h);

  // Helper to convert an ImageTracer path to a closed font-space ring
  const tracePathToRing = (path: (typeof traceData.layers)[0][number]): Vec2[] | null => {
    const pts: Vec2[] = [];
    for (const seg of path.segments) {
      const x1 = (seg.x1 - pad) * scale;
      const y1 = targetBottom + (h - (seg.y1 - pad)) * scale;
      const x2 = (seg.x2 - pad) * scale;
      const y2 = targetBottom + (h - (seg.y2 - pad)) * scale;

      if (seg.type === 'L') {
        if (pts.length === 0) pts.push([x1, y1]);
        pts.push([x2, y2]);
      } else if (seg.type === 'Q' && seg.x3 !== undefined && seg.y3 !== undefined) {
        const x3 = (seg.x3 - pad) * scale;
        const y3 = targetBottom + (h - (seg.y3 - pad)) * scale;
        const qPts = sampleQuadBezier([x1, y1], [x2, y2], [x3, y3], 8);
        for (let k = pts.length === 0 ? 0 : 1; k < qPts.length; k++) {
          pts.push(qPts[k]);
        }
      }
    }
    const cleaned = cleanRing(pts, 1.0);
    if (cleaned.length < 3 || Math.abs(ringSignedArea(cleaned)) < 45) return null;
    return ensureClosedRing(cleaned);
  };

  // Layer 0 = black ink; Layer 1 = white background + enclosed white counters!
  const inkLayer = traceData.layers[0] ?? [];
  const whiteLayer = traceData.layers[1] ?? [];

  const outerInkRings: Vec2[][] = [];
  const holeRings: Vec2[][] = [];

  for (const path of inkLayer) {
    const ring = tracePathToRing(path);
    if (!ring) continue;
    if (path.isholepath) {
      holeRings.push(ring);
    } else {
      outerInkRings.push(ring);
    }
  }

  // Also extract any enclosed white regions from Layer 1 (strictly inside padded border)
  // so counters like 'Q' that imagetracerjs emits only into the white layer are ALWAYS punched!
  for (const path of whiteLayer) {
    const [bx1, by1, bx2, by2] = path.boundingbox;
    const touchesBorder = bx1 <= 2 || by1 <= 2 || bx2 >= cw - 2 || by2 >= ch - 2;
    if (touchesBorder || path.isholepath) continue;
    const ring = tracePathToRing(path);
    if (ring) holeRings.push(ring);
  }

  if (outerInkRings.length === 0) {
    return { contours: [], rawWidth: Math.round(w * scale) };
  }

  let result: MultiPoly;
  try {
    const outGeoms = outerInkRings.map((r) => [r] as unknown as polygonClipping.Geom);
    result = (
      outGeoms.length === 1
        ? polygonClipping.union(outGeoms[0])
        : polygonClipping.union(outGeoms[0], ...outGeoms.slice(1))
    ) as unknown as MultiPoly;

    if (holeRings.length > 0 && result.length > 0) {
      const holeGeoms = holeRings.map((r) => [r] as unknown as polygonClipping.Geom);
      result = polygonClipping.difference(
        result as unknown as polygonClipping.Geom,
        ...holeGeoms
      ) as unknown as MultiPoly;
    }
  } catch {
    result = outerInkRings.map((r) => [r]);
  }

  // Enforce CW outer (<0 in Y-up) and CCW holes (>0 in Y-up)
  const finalContours: MultiPoly = [];
  for (const poly of result) {
    const outPoly: Vec2[][] = [];
    for (let rIdx = 0; rIdx < poly.length; rIdx++) {
      let ring = cleanRing(poly[rIdx], 0.8);
      if (ring.length < 3) continue;
      const area = ringSignedArea(ring);
      if (Math.abs(area) < 25) continue;
      if (rIdx === 0 && area > 0) ring = [...ring].reverse();
      if (rIdx > 0 && area < 0) ring = [...ring].reverse();
      outPoly.push(ring);
    }
    if (outPoly.length > 0) finalContours.push(outPoly);
  }

  return {
    contours: finalContours,
    rawWidth: Math.round(w * scale),
  };
}

/** Load an image URL/dataUrl into an HTMLImageElement */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/** Full pipeline: take any sketch image source, segment, vectorize via imagetracerjs, and extract Typographic DNA */
export async function analyzeSketchImage(
  imageSrc: string,
  mode: SketchMode,
  options: SketchProcessingOptions,
  sourceLabel = 'Uploaded Sketch'
): Promise<SketchAnalysisResult> {
  const img = await loadImageElement(imageSrc);

  // Cap resolution cleanly so real-time slider updates stay snappy (<120ms)
  const maxDim = mode === 'sheet' ? 1280 : 640;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const rgba = imgData.data;

  // Grayscale conversion + border background detection
  const gray = new Uint8Array(w * h);
  let borderSum = 0;
  let borderCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = i * 4;
      // Blend transparent pixels against white
      const a = rgba[p + 3] / 255;
      const lum = Math.round(
        (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) * a + 255 * (1 - a)
      );
      gray[i] = lum;
      if (x < 3 || x >= w - 3 || y < 3 || y >= h - 3) {
        borderSum += lum;
        borderCount++;
      }
    }
  }

  const borderMean = borderSum / Math.max(1, borderCount);
  const autoDarkBackground = borderMean < 115;
  const invert = options.invert ? !autoDarkBackground : autoDarkBackground;

  const otsu = computeOtsuThreshold(gray);
  const threshold = Math.max(10, Math.min(245, otsu + options.thresholdOffset));

  let mask: Uint8Array = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const isDark = gray[i] < threshold;
    mask[i] = invert ? (isDark ? 0 : 1) : isDark ? 1 : 0;
  }

  if (options.denoise > 0) {
    mask = denoiseMask(mask, w, h, options.denoise);
  }

  const rawComps = findComponents(mask, w, h);

  let finalBoxes: RawComponent[] = [];
  if (rawComps.length > 0) {
    if (mode === 'single') {
      // Combine all significant components into one glyph box
      let xMin = Infinity;
      let yMin = Infinity;
      let xMax = -Infinity;
      let yMax = -Infinity;
      let area = 0;
      for (const c of rawComps) {
        if (c.xMin < xMin) xMin = c.xMin;
        if (c.yMin < yMin) yMin = c.yMin;
        if (c.xMax > xMax) xMax = c.xMax;
        if (c.yMax > yMax) yMax = c.yMax;
        area += c.area;
      }
      finalBoxes = [{ xMin, yMin, xMax, yMax, area }];
    } else {
      const merged = mergeSheetComponents(rawComps, options.mergeGap);
      finalBoxes = sortReadingOrder(merged);
    }
  }

  const mappingChars =
    mode === 'single'
      ? [options.seedChar || 'A']
      : Array.from(options.sheetMapping.replace(/\s+/g, ''));

  const tracedGlyphs: Record<string, TracedGlyphData> = {};
  const detectedBoxes: DetectedBox[] = [];
  const dnaSamples: GlyphMetricsSample[] = [];

  for (let i = 0; i < finalBoxes.length; i++) {
    const box = finalBoxes[i];
    const ch = mappingChars[i];
    if (!ch) break;

    const bw = box.xMax - box.xMin + 1;
    const bh = box.yMax - box.yMin + 1;
    if (bw < 4 || bh < 4) continue;

    // Extract cropped binary mask
    const subMask = new Uint8Array(bw * bh);
    for (let sy = 0; sy < bh; sy++) {
      for (let sx = 0; sx < bw; sx++) {
        subMask[sy * bw + sx] = mask[(box.yMin + sy) * w + (box.xMin + sx)];
      }
    }

    // Create ghost image crop for visual comparison in Blueprint view
    const ghostCanvas = document.createElement('canvas');
    ghostCanvas.width = bw;
    ghostCanvas.height = bh;
    const gCtx = ghostCanvas.getContext('2d')!;
    const gData = gCtx.createImageData(bw, bh);
    for (let k = 0; k < bw * bh; k++) {
      if (subMask[k]) {
        gData.data[k * 4] = 217;
        gData.data[k * 4 + 1] = 56;
        gData.data[k * 4 + 2] = 30;
        gData.data[k * 4 + 3] = 175;
      }
    }
    gCtx.putImageData(gData, 0, 0);

    const { contours, rawWidth } = traceMaskToFontContours(
      subMask,
      bw,
      bh,
      ch,
      options.simplify
    );

    const sample = analyzeGlyphMaskDNA(subMask, bw, bh, ch);
    dnaSamples.push(sample);

    detectedBoxes.push({
      x: box.xMin,
      y: box.yMin,
      w: bw,
      h: bh,
      char: ch,
    });

    tracedGlyphs[ch] = {
      char: ch,
      contours,
      rawWidth,
      sourceBBox: { x: box.xMin, y: box.yMin, w: bw, h: bh },
      ghostDataUrl: ghostCanvas.toDataURL('image/png'),
      useTraced: true, // Preserve the original uploaded specimen verbatim by default (toggleable to parametric!)
      capturedSlant: sample.slant,
      capturedWidth: sample.widthRatio,
    };
  }

  // Aggregate Typographic DNA across all analyzed glyphs
  const avg = (fn: (s: GlyphMetricsSample) => number, fallback: number) =>
    dnaSamples.length > 0
      ? dnaSamples.reduce((sum, s) => sum + fn(s), 0) / dnaSamples.length
      : fallback;

  const measuredWeight = Math.round(avg((s) => s.weightNorm, 84));
  const measuredContrast = Number(avg((s) => s.contrast, 0.24).toFixed(2));
  const measuredPenAngle = Math.round(avg((s) => s.penAngle, 12));
  const measuredSlant = Math.round(avg((s) => s.slant, 0) * 2) / 2;
  const measuredWidth = Number(avg((s) => s.widthRatio, 1.0).toFixed(2));
  const measuredSerifLength = Math.round(avg((s) => s.serifLength, 0));
  const measuredSerifBracket = Number(avg((s) => s.serifBracket, 0.5).toFixed(2));
  const measuredTension = Number(avg((s) => s.tension, 2.35).toFixed(2));
  const measuredRoundness = Number(avg((s) => s.roundness, 0.18).toFixed(2));
  const measuredWobble = Number(avg((s) => s.wobble, 0.1).toFixed(2));
  const ductus = aggregateHandwritingDuctus(dnaSamples.map((s) => s.ductus));
  const measuredWaistShift = ductus.waistShift;

  // Anchor traced glyphs to the synced DNA baseline so right after upload they render 100% verbatim
  for (const tg of Object.values(tracedGlyphs)) {
    tg.capturedSlant = measuredSlant;
    tg.capturedWidth = measuredWidth;
  }

  // Generate human-readable typographic classification summary
  const weightTag =
    measuredWeight < 52 ? 'Light' : measuredWeight < 95 ? 'Regular' : measuredWeight < 125 ? 'Bold' : 'Heavy';
  const contrastTag =
    measuredContrast < 0.15 ? 'Monoline' : measuredContrast < 0.42 ? 'Humanist' : 'High-Contrast';
  const serifTag = measuredSerifLength >= 16 ? 'Serif' : 'Sans';
  const slantTag = Math.abs(measuredSlant) >= 4 ? 'Italic' : 'Upright';
  const summary = `${weightTag} ${contrastTag} ${serifTag} (${slantTag})`;

  // Render clean visual inspection preview (thresholded ink + bounding box overlays)
  const prevCanvas = document.createElement('canvas');
  prevCanvas.width = w;
  prevCanvas.height = h;
  const pCtx = prevCanvas.getContext('2d')!;
  const pData = pCtx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = mask[i] ? 24 : 248;
    pData.data[i * 4] = v;
    pData.data[i * 4 + 1] = v;
    pData.data[i * 4 + 2] = mask[i] ? 22 : 244;
    pData.data[i * 4 + 3] = 255;
  }
  pCtx.putImageData(pData, 0, 0);

  // Draw red foundry detection boxes + character badges
  pCtx.lineWidth = Math.max(1.5, w / 320);
  pCtx.font = `600 ${Math.max(12, Math.round(w / 32))}px ui-monospace, SFMono-Regular, monospace`;
  for (const b of detectedBoxes) {
    pCtx.strokeStyle = '#D9381E';
    pCtx.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
    const badgeH = Math.max(16, Math.round(w / 26));
    const badgeW = badgeH;
    pCtx.fillStyle = '#D9381E';
    pCtx.fillRect(b.x - 1, Math.max(0, b.y - badgeH), badgeW, badgeH);
    pCtx.fillStyle = '#FFFFFF';
    pCtx.textAlign = 'center';
    pCtx.textBaseline = 'middle';
    pCtx.fillText(b.char, b.x - 1 + badgeW * 0.5, Math.max(0, b.y - badgeH) + badgeH * 0.52);
  }

  return {
    dna: {
      sourceLabel,
      measuredWeight,
      measuredContrast,
      measuredPenAngle,
      measuredSlant,
      measuredWidth,
      measuredTension,
      measuredSerifLength,
      measuredSerifBracket,
      measuredRoundness,
      measuredWobble,
      measuredWaistShift,
      ductus,
      detectedGlyphCount: detectedBoxes.length,
      confidence: detectedBoxes.length > 0 ? Math.min(0.98, 0.72 + dnaSamples.length * 0.04) : 0,
      summary,
    },
    tracedGlyphs,
    detectedBoxes,
    previewDataUrl: prevCanvas.toDataURL('image/png'),
    imageWidth: w,
    imageHeight: h,
    otsuThreshold: otsu,
  };
}
