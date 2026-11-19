import type { SketchMode } from '../types/typography';

export interface SampleSketchPreset {
  id: string;
  label: string;
  subtitle: string;
  mode: SketchMode;
  seedChar: string;
  sheetMapping: string;
  generateDataUrl: () => string;
}

/** Add subtle warm archival sketchbook paper texture */
function drawPaperBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#F6F3EC';
  ctx.fillRect(0, 0, w, h);

  // Subtle faint pencil baseline / cap guidelines (light enough to stay above Otsu threshold)
  ctx.strokeStyle = 'rgba(180, 175, 165, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.2);
  ctx.lineTo(w, h * 0.2);
  ctx.moveTo(0, h * 0.82);
  ctx.lineTo(w, h * 0.82);
  ctx.stroke();

  // Gentle paper grain
  ctx.fillStyle = 'rgba(120, 110, 95, 0.04)';
  for (let i = 0; i < 420; i++) {
    const x = ((i * 733) % w);
    const y = ((i * 1297) % h);
    ctx.fillRect(x, y, 2, 2);
  }
}

/** Draw an organic hand-inked stroke by stamping slight jittered brush dabs */
function drawOrganicStroke(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  width: number,
  wobbleAmp = 2.0,
  seed = 1
) {
  ctx.fillStyle = '#181715';
  let s = seed * 9973;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };

  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(4, Math.ceil(dist / 2.2));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = x0 + (x1 - x0) * t + rand() * wobbleAmp;
      const y = y0 + (y1 - y0) * t + rand() * wobbleAmp;
      const r = width * 0.5 * (0.94 + rand() * 0.08);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.5, r), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function makeCalligraphicSerifA(): string {
  const w = 480;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawPaperBackground(ctx, w, h);

  // High-contrast editorial serif A: thin upstroke left, thick downstroke right, flared serifs
  drawOrganicStroke(ctx, [[105, 390], [238, 86]], 22, 1.4, 11);
  drawOrganicStroke(ctx, [[242, 86], [372, 390]], 54, 1.6, 23);
  // Thin crossbar
  drawOrganicStroke(ctx, [[148, 286], [326, 286]], 17, 1.0, 31);
  // Bracketed feet serifs
  drawOrganicStroke(ctx, [[64, 392], [156, 392]], 18, 1.1, 41);
  drawOrganicStroke(ctx, [[318, 392], [418, 392]], 20, 1.1, 53);
  // Bracket fill accents
  ctx.fillStyle = '#181715';
  ctx.beginPath();
  ctx.moveTo(92, 392);
  ctx.quadraticCurveTo(108, 376, 116, 354);
  ctx.lineTo(132, 392);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(334, 392);
  ctx.quadraticCurveTo(354, 376, 350, 352);
  ctx.lineTo(394, 392);
  ctx.closePath();
  ctx.fill();

  return canvas.toDataURL('image/png');
}

function makeBrutalistH(): string {
  const w = 480;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawPaperBackground(ctx, w, h);

  // Ultra-heavy condensed geometric H
  ctx.fillStyle = '#161514';
  ctx.fillRect(112, 82, 82, 316);
  ctx.fillRect(286, 82, 82, 316);
  ctx.fillRect(160, 206, 160, 68);

  return canvas.toDataURL('image/png');
}

function makeItalicBrushR(): string {
  const w = 480;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawPaperBackground(ctx, w, h);

  // Slanted forward ~14 degrees, expressive brush contrast
  ctx.save();
  ctx.translate(240, 240);
  ctx.transform(1, 0, -0.25, 1, 0, 0);
  ctx.translate(-240, -240);

  drawOrganicStroke(ctx, [[132, 390], [132, 92]], 44, 2.6, 7);
  // Top bowl
  const bowlPts: Array<[number, number]> = [[132, 102], [250, 102]];
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI * 0.5 + (i / 20) * Math.PI;
    bowlPts.push([250 + Math.cos(a) * 86, 174 + Math.sin(a) * 72]);
  }
  bowlPts.push([132, 246]);
  drawOrganicStroke(ctx, bowlPts, 32, 2.4, 19);
  // Expressive diagonal leg
  drawOrganicStroke(ctx, [[236, 246], [304, 326], [358, 392]], 42, 2.8, 29);

  ctx.restore();
  return canvas.toDataURL('image/png');
}

function makeRoundedMarkerG(): string {
  const w = 480;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawPaperBackground(ctx, w, h);

  // Monoline playful rounded marker 'g'
  const bowl: Array<[number, number]> = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    bowl.push([232 + Math.cos(a) * 86, 192 + Math.sin(a) * 82]);
  }
  drawOrganicStroke(ctx, bowl, 38, 1.5, 43);

  const desc: Array<[number, number]> = [[318, 112], [318, 324]];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 0.85;
    desc.push([234 + Math.cos(a) * 84, 324 + Math.sin(a) * 64]);
  }
  drawOrganicStroke(ctx, desc, 38, 1.5, 61);

  return canvas.toDataURL('image/png');
}

function makeAlphabetSheetAZ(): string {
  const w = 1120;
  const h = 760;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  drawPaperBackground(ctx, w, h);

  const rows = [
    'ABCDEFG',
    'HIJKLMN',
    'OPQRSTU',
    'VWXYZ',
  ];

  ctx.fillStyle = '#181715';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  rows.forEach((rowStr, rIdx) => {
    const y = 115 + rIdx * 175;
    // Faint notebook guideline
    ctx.strokeStyle = 'rgba(170, 165, 155, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(45, y + 48);
    ctx.lineTo(w - 45, y + 48);
    ctx.stroke();

    for (let cIdx = 0; cIdx < rowStr.length; cIdx++) {
      const ch = rowStr[cIdx];
      const x = 110 + cIdx * 150;

      ctx.save();
      // Slight hand-lettered angle/scale variation per glyph
      const jitterRot = (((rIdx * 7 + cIdx * 13) % 7) - 3) * 0.012;
      ctx.translate(x, y);
      ctx.rotate(jitterRot);
      ctx.font = '700 112px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#181715';
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  });

  return canvas.toDataURL('image/png');
}

export const SAMPLE_SKETCHES: SampleSketchPreset[] = [
  {
    id: 'serif-a',
    label: 'Editorial Serif "A"',
    subtitle: 'High-contrast calligraphy · Flared serifs',
    mode: 'single',
    seedChar: 'A',
    sheetMapping: 'A',
    generateDataUrl: makeCalligraphicSerifA,
  },
  {
    id: 'brutalist-h',
    label: 'Brutalist Slab "H"',
    subtitle: 'Ultra-heavy architectural · Condensed',
    mode: 'single',
    seedChar: 'H',
    sheetMapping: 'H',
    generateDataUrl: makeBrutalistH,
  },
  {
    id: 'italic-r',
    label: 'Brush Italic "R"',
    subtitle: 'Slanted 14° · Expressive hand stroke',
    mode: 'single',
    seedChar: 'R',
    sheetMapping: 'R',
    generateDataUrl: makeItalicBrushR,
  },
  {
    id: 'marker-g',
    label: 'Rounded Marker "g"',
    subtitle: 'Monoline soft terminals · Playful',
    mode: 'single',
    seedChar: 'g',
    sheetMapping: 'g',
    generateDataUrl: makeRoundedMarkerG,
  },
  {
    id: 'sheet-az',
    label: 'Full Alphabet Sheet (A–Z)',
    subtitle: '26 sketched glyphs · Auto-segmented & traced',
    mode: 'sheet',
    seedChar: 'A',
    sheetMapping: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    generateDataUrl: makeAlphabetSheetAZ,
  },
];
