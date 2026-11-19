/** Extracted pressure, curvature & gesture signature of a handwritten specimen */
export interface HandwritingDuctus {
  /** Normalized 9-point stroke pressure curve from entry (t=0) to exit (t=1); 1.0 = median thickness */
  pressureProfile: number[];
  /** Tip thickness modulation (-0.45 = marker dwell bulb, 0 = flat, +0.95 = sharp brush taper) */
  strokeTaper: number;
  /** Signed spine bowing/curvature of straight stems & bars (-0.8 to +0.8) */
  strokeBow: number;
  /** Entry/exit terminal hook & flick curvature (0 to 1.0) */
  terminalFlick: number;
  /** How far open strokes overshoot past junctions/intersections (0 to 1.0) */
  strokeOvershoot: number;
  /** Organic per-glyph baseline bounce & micro-tilt energy (0 to 1.0) */
  baselineBounce: number;
  /** Measured edge tremor frequency multiplier (0.5 = broad hand sway, 2.2 = fine pen grain) */
  wobbleFreq: number;
  /** Measured vertical center-of-mass waist shift (-0.14 to +0.14) */
  waistShift: number;
  /** Human-readable gesture classification */
  gestureTag: string;
}

export const FLAT_PRESSURE_PROFILE: number[] = [1, 1, 1, 1, 1, 1, 1, 1, 1];

export const DEFAULT_DUCTUS: HandwritingDuctus = {
  pressureProfile: [...FLAT_PRESSURE_PROFILE],
  strokeTaper: 0,
  strokeBow: 0,
  terminalFlick: 0,
  strokeOvershoot: 0,
  baselineBounce: 0,
  wobbleFreq: 1.0,
  waistShift: 0,
  gestureTag: 'Architectural',
};

export interface ConstructionParams {
  // Proportions & Metrics (in 1000 UPM space)
  weight: number;          // 24 - 165 stem thickness
  width: number;           // 0.65 - 1.45 horizontal scale multiplier
  capHeight: number;       // 600 - 800
  xHeightRatio: number;    // 0.45 - 0.78 of capHeight
  ascenderExtra: number;   // 20 - 140 above capHeight
  descenderDepth: number;  // 160 - 280 below baseline

  // Stroke & Calligraphic Construction
  contrast: number;        // 0.0 - 0.85 (0 = monoline, 0.85 = high Didone contrast)
  penAngle: number;        // -45 to +45 degrees (0 = vertical stress, 25 = humanist pen)
  slant: number;           // -14 to +22 degrees (italic shear)
  tension: number;         // 1.5 - 4.4 superellipse exponent (2.0 = circle, 3.2 = squircle)
  waistShift: number;      // -0.14 to +0.14 vertical shift of crossbars/waists

  // Serifs, Terminals & Optical Details
  serifLength: number;     // 0 - 90 serif protrusion length
  serifBracket: number;    // 0 - 1.0 (0 = rigid slab, 1 = curved calligraphic bracket)
  terminalRound: number;   // 0 - 1.0 (0 = sharp cut, 1 = pill rounded)
  inkTrap: number;         // 0 - 1.0 optical notch depth at acute intersections
  overshoot: number;       // 0 - 28 optical overshoot for round shapes

  // Handwriting Ductus & Gesture Transfer (Approach 1)
  ductusFidelity: number;    // 0 - 1.0 master strength for specimen ductus transfer
  pressureProfile: number[]; // 9-sample normalized stroke pressure profile from medial axis
  strokeTaper: number;       // -0.45 (marker dwell) to +0.95 (brush taper)
  strokeBow: number;         // -0.8 to +0.8 signed spine curvature of stems & bars
  terminalFlick: number;     // 0 - 1.0 entry/exit hand flick & hook energy
  strokeOvershoot: number;   // 0 - 1.0 stroke crossing past junctions
  baselineBounce: number;    // 0 - 1.0 rhythmic per-glyph vertical & angular variation
  wobbleFreq: number;        // 0.5 - 2.2 hand tremor frequency

  // Organic Sketch Character & Spacing
  wobble: number;          // 0 - 1.0 hand-drawn organic edge fidelity
  tracking: number;        // -40 to +160 extra sidebearing units
  curveSmoothing: number;  // 0.5 - 8.0 Bezier fitting tolerance
}

export const DEFAULT_PARAMS: ConstructionParams = {
  weight: 84,
  width: 1.0,
  capHeight: 700,
  xHeightRatio: 0.68,
  ascenderExtra: 60,
  descenderDepth: 220,
  contrast: 0.24,
  penAngle: 12,
  slant: 0,
  tension: 2.35,
  waistShift: 0,
  serifLength: 0,
  serifBracket: 0.55,
  terminalRound: 0.15,
  inkTrap: 0.15,
  overshoot: 14,
  ductusFidelity: 0.85,
  pressureProfile: [...FLAT_PRESSURE_PROFILE],
  strokeTaper: 0,
  strokeBow: 0,
  terminalFlick: 0,
  strokeOvershoot: 0,
  baselineBounce: 0,
  wobbleFreq: 1.0,
  wobble: 0.08,
  tracking: 24,
  curveSmoothing: 2.2,
};

export interface TypographicDNA {
  sourceLabel: string;
  measuredWeight: number;       // 24 - 165
  measuredContrast: number;     // 0 - 0.85
  measuredPenAngle: number;     // -45 to 45
  measuredSlant: number;        // -14 to 22
  measuredWidth: number;        // 0.65 - 1.45
  measuredTension: number;      // 1.5 - 4.4
  measuredSerifLength: number;  // 0 - 80
  measuredSerifBracket: number; // 0 - 1
  measuredRoundness: number;    // 0 - 1
  measuredWobble: number;       // 0 - 1
  measuredWaistShift: number;   // -0.14 to +0.14
  ductus: HandwritingDuctus;
  detectedGlyphCount: number;
  confidence: number;           // 0 - 1
  summary: string;
}

export type SketchMode = 'single' | 'sheet';

export interface SketchProcessingOptions {
  thresholdOffset: number; // -80 to +80 relative to Otsu
  invert: boolean;
  denoise: number;         // 0 - 3
  mergeGap: number;        // 0.05 - 0.45 relative height for merging dots/diacritics
  simplify: number;        // 0.5 - 6.0 trace simplification
  sheetMapping: string;    // e.g. "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  seedChar: string;        // e.g. "A" for single-letter mode
}

export const DEFAULT_SKETCH_OPTIONS: SketchProcessingOptions = {
  thresholdOffset: 0,
  invert: false,
  denoise: 1,
  mergeGap: 0.22,
  simplify: 1.8,
  sheetMapping: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  seedChar: 'A',
};

/** 2D point in font coordinate space (Y-up, baseline = 0) */
export type Vec2 = [number, number];

/** MultiPolygon compatible with polygon-clipping: [polygon][ring][point] */
export type MultiPoly = Vec2[][][];

export interface TracedGlyphData {
  char: string;
  /** Normalized font-space contours (baseline=0, capHeight=700, centered near x>=0) */
  contours: MultiPoly;
  /** Raw un-slanted width in font units */
  rawWidth: number;
  /** Original bounding box in source image pixels */
  sourceBBox: { x: number; y: number; w: number; h: number };
  /** Thumbnail data URL of the cropped sketch glyph for ghost overlay */
  ghostDataUrl: string;
  /** Whether to prefer traced outline over parametric synthesis for this char */
  useTraced: boolean;
  /** Slant angle (deg) already baked into the traced contours when analyzed */
  capturedSlant: number;
  /** Width ratio already baked into the traced contours when analyzed */
  capturedWidth: number;
}

export interface SkeletonStroke {
  points: Vec2[];
  closed?: boolean;
  /** Relative thickness multiplier (e.g. 0.85 for thin crossbars, 1.0 default) */
  weightScale?: number;
  /** Terminal serif directives */
  startSerif?: 'none' | 'both' | 'left' | 'right' | 'beak-down' | 'beak-up';
  endSerif?: 'none' | 'both' | 'left' | 'right' | 'beak-down' | 'beak-up';
  /** Force specific cap style */
  cap?: 'butt' | 'round' | 'auto';
}

export interface InkTrapSpec {
  vertex: Vec2;
  /** Unit bisector pointing INTO the acute wedge */
  bisector: Vec2;
  /** Width of the notch */
  width: number;
  /** Depth of the notch */
  depth: number;
}

export interface BuiltGlyph {
  char: string;
  unicode: number;
  name: string;
  advanceWidth: number;
  leftSideBearing: number;
  /** SVG path string in font coordinates (Y-up, baseline = 0) */
  svgPathFontYUp: string;
  /** SVG path string in screen coordinates (Y-down, for quick SVG preview) */
  svgPathScreen: string;
  /** Skeleton strokes (for blueprint overlay) */
  skeleton: SkeletonStroke[];
  /** Bounding box in font space (Y-up) */
  bbox: { xMin: number; yMin: number; xMax: number; yMax: number };
  /** Source of this glyph */
  source: 'synthesized' | 'traced';
}

export interface FontMetadata {
  familyName: string;
  styleName: string;
  designer: string;
  version: string;
  copyright: string;
}

export interface CompiledFontStats {
  byteLength: number;
  glyphCount: number;
  unitsPerEm: number;
  ascender: number;
  descender: number;
  validOpenType: boolean;
  tables: string[];
  compileMs: number;
  error?: string;
}

export interface DetectedBox {
  x: number;
  y: number;
  w: number;
  h: number;
  char: string;
}
