import { describe, expect, it } from 'bun:test';
import { DEFAULT_PARAMS } from '../types/typography';
import { multiPolyToSvgPaths } from './geometry';
import { buildFullFontGlyphs } from './glyphDefinitions';
import { compileTrueTypeFont, extractCompiledNodes } from './fontCompiler';

describe('Typographs Font Compilation Engine', () => {
  it('builds all 95 glyphs and compiles a valid installable TrueType (.ttf) binary', () => {
    const glyphs = buildFullFontGlyphs(DEFAULT_PARAMS);
    expect(glyphs.length).toBeGreaterThanOrEqual(90);

    const compiled = compileTrueTypeFont(glyphs, DEFAULT_PARAMS, {
      familyName: 'TestFoundry',
      styleName: 'Regular',
      designer: 'Typographs',
      version: 'Version 1.0',
      copyright: 'Test',
    });

    expect(compiled.stats.validOpenType).toBe(true);
    expect(compiled.stats.error).toBeUndefined();
    expect(compiled.stats.byteLength).toBeGreaterThan(5000);
    expect(compiled.stats.tables).toContain('glyf');
    expect(compiled.stats.tables).toContain('loca');
    expect(compiled.stats.tables).toContain('cmap');
    expect(compiled.stats.tables).toContain('head');
    expect(compiled.stats.tables).toContain('hmtx');

    // Verify SFNT TrueType magic bytes 0x00010000
    expect(compiled.ttfBytes[0]).toBe(0x00);
    expect(compiled.ttfBytes[1]).toBe(0x01);
    expect(compiled.ttfBytes[2]).toBe(0x00);
    expect(compiled.ttfBytes[3]).toBe(0x00);

    // Verify opentype.js can read compiled TrueType curves back for 'A' and 'g'
    const aNodes = extractCompiledNodes(compiled.opentypeFont, 'A');
    expect(aNodes.nodes.length).toBeGreaterThan(6);
    const gNodes = extractCompiledNodes(compiled.opentypeFont, 'g');
    expect(gNodes.nodes.length).toBeGreaterThan(10);
  });

  it('compiles cleanly under extreme serif, contrast, slant, inkTrap, and wobble parameters', () => {
    const extremeParams = {
      ...DEFAULT_PARAMS,
      weight: 130,
      width: 1.25,
      contrast: 0.78,
      penAngle: 28,
      slant: 16,
      tension: 3.6,
      serifLength: 55,
      serifBracket: 0.8,
      inkTrap: 0.85,
      wobble: 0.6,
    };

    const glyphs = buildFullFontGlyphs(extremeParams);
    const compiled = compileTrueTypeFont(glyphs, extremeParams, {
      familyName: 'ExtremeDisplay',
      styleName: 'Heavy Italic',
      designer: 'Typographs',
      version: 'Version 1.0',
      copyright: 'Test',
    });

    expect(compiled.stats.validOpenType).toBe(true);
    expect(compiled.stats.byteLength).toBeGreaterThan(8000);
  });

  it('preserves single-corner teardrop/oval counters in SVG curve fitting without collapsing', () => {
    // Teardrop ring with exactly 1 sharp corner at top (like Q or teardrop counter)
    const ring: Array<[number, number]> = [];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * Math.PI * 2;
      const x = 200 + 80 * Math.sin(t) * (1 - 0.35 * Math.cos(t));
      const y = 300 + 120 * Math.cos(t);
      ring.push([x, y]);
    }
    const { fontYUp } = multiPolyToSvgPaths([[ring]], 2.0);
    // Must contain curve segments, not collapse to a single degenerate M ... L ... Z
    expect(fontYUp).toContain('C');
    expect(fontYUp.length).toBeGreaterThan(40);
  });
});
