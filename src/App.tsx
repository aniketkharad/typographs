import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HeaderBar, type WorkspaceTab } from './components/HeaderBar';
import { SketchPanel } from './components/SketchPanel';
import { SketchPadModal } from './components/SketchPadModal';
import { ConstructionCanvas } from './components/ConstructionCanvas';
import { TypeTester } from './components/TypeTester';
import { GlyphGrid } from './components/GlyphGrid';
import { SliderPanel } from './components/SliderPanel';
import { buildFullFontGlyphs, buildGlyph } from './engine/glyphDefinitions';
import {
  compileTrueTypeFont,
  downloadCssKit,
  downloadTtfFile,
  registerLiveBrowserFont,
  type CompiledFontBundle,
} from './engine/fontCompiler';
import { analyzeSketchImage } from './engine/sketchAnalyzer';
import { SAMPLE_SKETCHES, type SampleSketchPreset } from './engine/sampleSketches';
import {
  DEFAULT_PARAMS,
  DEFAULT_SKETCH_OPTIONS,
  type BuiltGlyph,
  type ConstructionParams,
  type FontMetadata,
  type SketchMode,
  type SketchProcessingOptions,
  type TracedGlyphData,
  type TypographicDNA,
} from './types/typography';

function dnaToParams(dna: TypographicDNA, current: ConstructionParams): ConstructionParams {
  const d = dna.ductus;
  return {
    ...current,
    weight: Math.max(26, Math.min(160, Math.round(dna.measuredWeight))),
    width: Number(Math.max(0.65, Math.min(1.45, dna.measuredWidth)).toFixed(2)),
    contrast: Number(Math.max(0, Math.min(0.85, dna.measuredContrast)).toFixed(2)),
    penAngle: Math.max(-45, Math.min(45, Math.round(dna.measuredPenAngle))),
    slant: Math.max(-14, Math.min(22, dna.measuredSlant)),
    tension: Number(Math.max(1.5, Math.min(4.2, dna.measuredTension)).toFixed(2)),
    waistShift: Number(Math.max(-0.14, Math.min(0.14, dna.measuredWaistShift)).toFixed(2)),
    serifLength: Math.max(0, Math.min(80, Math.round(dna.measuredSerifLength))),
    serifBracket: Number(Math.max(0, Math.min(1, dna.measuredSerifBracket)).toFixed(2)),
    terminalRound: Number(Math.max(0, Math.min(1, dna.measuredRoundness)).toFixed(2)),
    wobble: Number(Math.max(0, Math.min(1, dna.measuredWobble)).toFixed(2)),
    pressureProfile: [...d.pressureProfile],
    strokeTaper: Number(Math.max(-0.45, Math.min(0.95, d.strokeTaper)).toFixed(2)),
    strokeBow: Number(Math.max(-0.8, Math.min(0.8, d.strokeBow)).toFixed(2)),
    terminalFlick: Number(Math.max(0, Math.min(1, d.terminalFlick)).toFixed(2)),
    strokeOvershoot: Number(Math.max(0, Math.min(1, d.strokeOvershoot)).toFixed(2)),
    baselineBounce: Number(Math.max(0, Math.min(1, d.baselineBounce)).toFixed(2)),
    wobbleFreq: Number(Math.max(0.5, Math.min(2.2, d.wobbleFreq)).toFixed(2)),
  };
}

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('blueprint');
  const [params, setParams] = useState<ConstructionParams>(DEFAULT_PARAMS);
  const [metadata, setMetadata] = useState<FontMetadata>({
    familyName: 'SketchFoundry',
    styleName: 'Regular',
    designer: 'Typographs Studio',
    version: 'Version 1.0',
    copyright: 'Created with Typographs Sketch-to-TTF Foundry',
  });

  // Sketch state
  const [sketchMode, setSketchMode] = useState<SketchMode>('single');
  const [sketchOptions, setSketchOptions] = useState<SketchProcessingOptions>(
    DEFAULT_SKETCH_OPTIONS
  );
  const [sourceImage, setSourceImage] = useState<{ dataUrl: string; label: string } | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [dna, setDna] = useState<TypographicDNA | null>(null);
  const [tracedMap, setTracedMap] = useState<Record<string, TracedGlyphData>>({});
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [sketchPadOpen, setSketchPadOpen] = useState(false);

  // Selected glyph in Construction Blueprint
  const [selectedChar, setSelectedChar] = useState<string>('A');

  // Compiled TrueType state
  const [compiled, setCompiled] = useState<CompiledFontBundle | null>(null);
  const [allGlyphsMap, setAllGlyphsMap] = useState<Record<string, BuiltGlyph>>({});
  const [liveFontFamily, setLiveFontFamily] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);

  const autoSyncNextAnalysisRef = useRef(true);

  // Instant 60fps single-glyph build for the active Blueprint canvas
  const activeGlyph = useMemo(
    () => buildGlyph(selectedChar, params, tracedMap),
    [selectedChar, params, tracedMap]
  );

  // Load default sample sketch on mount so studio opens rich and ready
  useEffect(() => {
    const initial = SAMPLE_SKETCHES[0];
    const dataUrl = initial.generateDataUrl();
    autoSyncNextAnalysisRef.current = true;
    setSketchMode(initial.mode);
    setSketchOptions((prev) => ({
      ...prev,
      seedChar: initial.seedChar,
      sheetMapping: initial.sheetMapping,
    }));
    setSelectedChar(initial.seedChar);
    setSourceImage({ dataUrl, label: initial.label });
  }, []);

  // Run sketch analysis whenever image, mode, or trace options change
  useEffect(() => {
    if (!sourceImage) return;
    let cancelled = false;
    setIsAnalyzing(true);

    const timer = setTimeout(async () => {
      try {
        const res = await analyzeSketchImage(
          sourceImage.dataUrl,
          sketchMode,
          sketchOptions,
          sourceImage.label
        );
        if (cancelled) return;
        setPreviewDataUrl(res.previewDataUrl);
        setDna(res.dna);
        setTracedMap(res.tracedGlyphs);

        if (autoSyncNextAnalysisRef.current) {
          autoSyncNextAnalysisRef.current = false;
          setParams((prev) => dnaToParams(res.dna, prev));
        }
      } catch (err) {
        console.error('Sketch analysis error:', err);
      } finally {
        if (!cancelled) setIsAnalyzing(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sourceImage, sketchMode, sketchOptions]);

  // Debounced full 95-glyph build + real .ttf compilation + browser FontFace registration
  useEffect(() => {
    let cancelled = false;
    setIsCompiling(true);

    const timer = setTimeout(async () => {
      try {
        const glyphs = buildFullFontGlyphs(params, tracedMap);
        const map: Record<string, BuiltGlyph> = {};
        for (const g of glyphs) map[g.char] = g;

        const bundle = compileTrueTypeFont(glyphs, params, metadata);
        if (cancelled) return;

        setAllGlyphsMap(map);
        setCompiled(bundle);

        if (bundle.stats.validOpenType) {
          const family = await registerLiveBrowserFont(bundle.ttfBytes);
          if (!cancelled) setLiveFontFamily(family);
        }
      } catch (err) {
        console.error('Font compile error:', err);
      } finally {
        if (!cancelled) setIsCompiling(false);
      }
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [params, tracedMap, metadata]);

  const handleImageUpload = useCallback((dataUrl: string, label: string) => {
    autoSyncNextAnalysisRef.current = true;
    setSourceImage({ dataUrl, label });
  }, []);

  const handleSelectPreset = useCallback((preset: SampleSketchPreset) => {
    autoSyncNextAnalysisRef.current = true;
    const dataUrl = preset.generateDataUrl();
    setSketchMode(preset.mode);
    setSketchOptions((prev) => ({
      ...prev,
      thresholdOffset: 0,
      invert: false,
      seedChar: preset.seedChar,
      sheetMapping: preset.sheetMapping,
    }));
    setSelectedChar(preset.seedChar);
    setSourceImage({ dataUrl, label: preset.label });

    // Derive friendly family name from preset
    const nameMap: Record<string, string> = {
      'handwritten-a': 'HandwrittenPen',
      'serif-a': 'EditorialSketch',
      'brutalist-h': 'BrutalistSlab',
      'italic-r': 'BrushItalic',
      'marker-g': 'MarkerRound',
      'sheet-az': 'AlphabetSheet',
    };
    setMetadata((prev) => ({
      ...prev,
      familyName: nameMap[preset.id] || prev.familyName,
    }));
  }, []);

  const handleSyncDnaToSliders = useCallback(() => {
    if (!dna) return;
    setParams((prev) => dnaToParams(dna, prev));
  }, [dna]);

  const handleToggleUseTraced = useCallback((ch: string) => {
    setTracedMap((prev) => {
      const existing = prev[ch];
      if (!existing) return prev;
      return {
        ...prev,
        [ch]: { ...existing, useTraced: !existing.useTraced },
      };
    });
  }, []);

  const handleToggleAllTraced = useCallback((useTraced: boolean) => {
    setTracedMap((prev) => {
      const next: Record<string, TracedGlyphData> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = { ...v, useTraced };
      }
      return next;
    });
  }, []);

  const handleExportTtf = useCallback(() => {
    // Compile fresh synchronously so exported .ttf matches exact slider state even mid-debounce
    const glyphs = buildFullFontGlyphs(params, tracedMap);
    const bundle = compileTrueTypeFont(glyphs, params, metadata);
    setCompiled(bundle);
    if (bundle.stats.validOpenType) {
      downloadTtfFile(bundle.ttfBytes, metadata);
    }
  }, [params, tracedMap, metadata]);

  const handleExportCss = useCallback(() => {
    downloadCssKit(metadata);
  }, [metadata]);

  const tracedCharsSet = useMemo(
    () =>
      new Set(
        Object.values(tracedMap)
          .filter((t) => t.useTraced)
          .map((t) => t.char)
      ),
    [tracedMap]
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F5F3EE] text-[#141413]">
      <HeaderBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        stats={compiled?.stats ?? null}
        metadata={metadata}
        tracedCount={tracedCharsSet.size}
        onExportTtf={handleExportTtf}
        isCompiling={isCompiling}
      />

      <main className="flex-1 flex min-h-0 overflow-hidden">
        <SketchPanel
          mode={sketchMode}
          onModeChange={(nextMode) => {
            autoSyncNextAnalysisRef.current = false;
            setSketchMode(nextMode);
          }}
          options={sketchOptions}
          onOptionsChange={(nextOpts) => {
            autoSyncNextAnalysisRef.current = false;
            setSketchOptions(nextOpts);
            if (sketchMode === 'single' && nextOpts.seedChar !== sketchOptions.seedChar) {
              setSelectedChar(nextOpts.seedChar);
            }
          }}
          previewDataUrl={previewDataUrl}
          dna={dna}
          isAnalyzing={isAnalyzing}
          onImageUpload={handleImageUpload}
          onSelectPreset={handleSelectPreset}
          onOpenSketchPad={() => setSketchPadOpen(true)}
          onSyncDnaToSliders={handleSyncDnaToSliders}
        />

        {activeTab === 'blueprint' && (
          <ConstructionCanvas
            selectedChar={selectedChar}
            onSelectChar={setSelectedChar}
            glyph={activeGlyph}
            tracedData={tracedMap[selectedChar]}
            onToggleUseTraced={handleToggleUseTraced}
            params={params}
            opentypeFont={compiled?.opentypeFont ?? null}
            tracedChars={tracedCharsSet}
          />
        )}

        {activeTab === 'specimen' && (
          <TypeTester liveFontFamily={liveFontFamily} metadata={metadata} />
        )}

        {activeTab === 'matrix' && (
          <GlyphGrid
            glyphMap={allGlyphsMap}
            tracedMap={tracedMap}
            selectedChar={selectedChar}
            onSelectGlyph={(ch) => {
              setSelectedChar(ch);
              setActiveTab('blueprint');
            }}
            onToggleAllTraced={handleToggleAllTraced}
            params={params}
          />
        )}

        <SliderPanel
          params={params}
          onChange={setParams}
          metadata={metadata}
          onMetadataChange={setMetadata}
          stats={compiled?.stats ?? null}
          onResetToDna={handleSyncDnaToSliders}
          onExportTtf={handleExportTtf}
          onExportCss={handleExportCss}
        />
      </main>

      <SketchPadModal
        isOpen={sketchPadOpen}
        mode={sketchMode}
        seedChar={sketchOptions.seedChar}
        onClose={() => setSketchPadOpen(false)}
        onConfirm={handleImageUpload}
      />
    </div>
  );
}

export default App;
