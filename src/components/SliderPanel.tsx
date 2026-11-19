import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_PARAMS,
  type CompiledFontStats,
  type ConstructionParams,
  type FontMetadata,
} from '../types/typography';

interface SliderPanelProps {
  params: ConstructionParams;
  onChange: (next: ConstructionParams) => void;
  metadata: FontMetadata;
  onMetadataChange: (next: FontMetadata) => void;
  stats: CompiledFontStats | null;
  onResetToDna: () => void;
  onExportTtf: () => void;
  onExportCss: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  format,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[#4B4842] font-medium">{label}</span>
      <span className="font-mono text-[11px] text-[#141413] tabular-nums">
        {format ? format(value) : `${value}${unit}`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="foundry-slider"
    />
  </div>
);

const STYLE_PRESETS: Array<{ label: string; patch: Partial<ConstructionParams> }> = [
  {
    label: 'Swiss Sans',
    patch: {
      weight: 86,
      width: 1.0,
      contrast: 0.14,
      penAngle: 8,
      slant: 0,
      tension: 2.55,
      serifLength: 0,
      terminalRound: 0.05,
      inkTrap: 0.15,
      wobble: 0,
      waistShift: 0,
    },
  },
  {
    label: 'Didone Serif',
    patch: {
      weight: 94,
      width: 0.96,
      contrast: 0.72,
      penAngle: 0,
      slant: 0,
      tension: 2.2,
      serifLength: 48,
      serifBracket: 0.72,
      terminalRound: 0.04,
      inkTrap: 0.1,
      wobble: 0.04,
    },
  },
  {
    label: 'Brutalist Slab',
    patch: {
      weight: 126,
      width: 0.92,
      contrast: 0.1,
      penAngle: 0,
      slant: 0,
      tension: 3.6,
      serifLength: 44,
      serifBracket: 0.0,
      terminalRound: 0.0,
      inkTrap: 0.55,
      wobble: 0,
    },
  },
  {
    label: 'Hand Sketch',
    patch: {
      weight: 74,
      width: 1.02,
      contrast: 0.34,
      penAngle: 26,
      slant: 9,
      tension: 2.15,
      serifLength: 0,
      serifBracket: 0.7,
      terminalRound: 0.65,
      inkTrap: 0.0,
      wobble: 0.36,
      ductusFidelity: 1.0,
      pressureProfile: [0.58, 0.86, 1.04, 1.1, 1.06, 1.0, 0.9, 0.72, 0.48],
      strokeTaper: 0.55,
      strokeBow: 0.34,
      terminalFlick: 0.44,
      strokeOvershoot: 0.4,
      baselineBounce: 0.48,
      wobbleFreq: 1.15,
    },
  },
];

export const SliderPanel: React.FC<SliderPanelProps> = ({
  params,
  onChange,
  metadata,
  onMetadataChange,
  stats,
  onResetToDna,
  onExportTtf,
  onExportCss,
}) => {
  const [openSections, setOpenSections] = useState({
    proportions: true,
    stroke: true,
    details: true,
    organic: true,
    export: true,
  });

  const toggle = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const set = <K extends keyof ConstructionParams>(
    key: K,
    val: ConstructionParams[K]
  ) => onChange({ ...params, [key]: val });

  return (
    <aside className="w-[310px] xl:w-[330px] shrink-0 bg-[#FFFFFF] border-l border-[#E2DED4] flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-3.5 border-b border-[#E2DED4] flex items-center justify-between bg-[#FAF9F6]">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#D9381E]" />
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#141413]">
            Construction
          </h2>
        </div>
        <button
          onClick={onResetToDna}
          className="flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#DCD8CE] bg-[#FFFFFF] hover:border-[#141413] text-[10px] font-medium text-[#141413] cursor-pointer"
          title="Reset sliders to extracted Sketch DNA"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {/* Scrollable Sliders */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#ECE9E0]">
        {/* Quick Archetype Bar */}
        <div className="p-3.5 space-y-2 bg-[#FAF9F6]/60">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#848076]">
            Instant Archetypes
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {STYLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                onClick={() => onChange({ ...DEFAULT_PARAMS, ...preset.patch })}
                className="px-2 py-1.5 rounded-[4px] border border-[#E2DED4] bg-[#FFFFFF] hover:border-[#D9381E] hover:text-[#D9381E] text-[11px] font-medium text-[#141413] transition-colors cursor-pointer text-left"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Section 1: Proportions & Metrics */}
        <div>
          <button
            onClick={() => toggle('proportions')}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
              01 · Proportions & Metrics
            </span>
            {openSections.proportions ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#848076]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#848076]" />
            )}
          </button>
          {openSections.proportions && (
            <div className="px-3.5 pb-4 space-y-3">
              <SliderRow
                label="Stem Weight"
                value={params.weight}
                min={26}
                max={160}
                step={2}
                unit="u"
                onChange={(v) => set('weight', v)}
              />
              <SliderRow
                label="Width / Proportion"
                value={params.width}
                min={0.65}
                max={1.45}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('width', v)}
              />
              <SliderRow
                label="Cap Height"
                value={params.capHeight}
                min={600}
                max={780}
                step={5}
                unit="u"
                onChange={(v) => set('capHeight', v)}
              />
              <SliderRow
                label="x-Height Ratio"
                value={params.xHeightRatio}
                min={0.48}
                max={0.78}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('xHeightRatio', v)}
              />
              <SliderRow
                label="Crossbar / Waist Shift"
                value={params.waistShift}
                min={-0.14}
                max={0.14}
                step={0.01}
                format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`}
                onChange={(v) => set('waistShift', v)}
              />
            </div>
          )}
        </div>

        {/* Section 2: Calligraphic Stroke Construction */}
        <div>
          <button
            onClick={() => toggle('stroke')}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
              02 · Calligraphic Stroke
            </span>
            {openSections.stroke ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#848076]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#848076]" />
            )}
          </button>
          {openSections.stroke && (
            <div className="px-3.5 pb-4 space-y-3">
              <SliderRow
                label="Stroke Contrast"
                value={params.contrast}
                min={0}
                max={0.85}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('contrast', v)}
              />
              <SliderRow
                label="Pen Nib Angle"
                value={params.penAngle}
                min={-45}
                max={45}
                step={1}
                unit="°"
                onChange={(v) => set('penAngle', v)}
              />
              <SliderRow
                label="Italic Slant"
                value={params.slant}
                min={-14}
                max={22}
                step={0.5}
                unit="°"
                onChange={(v) => set('slant', v)}
              />
              <SliderRow
                label="Squircle Tension (n)"
                value={params.tension}
                min={1.5}
                max={4.2}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={(v) => set('tension', v)}
              />
            </div>
          )}
        </div>

        {/* Section 3: Serifs, Terminals & Optical Details */}
        <div>
          <button
            onClick={() => toggle('details')}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
              03 · Serifs & Optical Details
            </span>
            {openSections.details ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#848076]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#848076]" />
            )}
          </button>
          {openSections.details && (
            <div className="px-3.5 pb-4 space-y-3">
              <SliderRow
                label="Serif Length"
                value={params.serifLength}
                min={0}
                max={80}
                step={2}
                unit="u"
                onChange={(v) => set('serifLength', v)}
              />
              <SliderRow
                label="Serif Bracket Flare"
                value={params.serifBracket}
                min={0}
                max={1}
                step={0.02}
                format={(v) => (v < 0.15 ? 'Slab' : `${Math.round(v * 100)}%`)}
                onChange={(v) => set('serifBracket', v)}
              />
              <SliderRow
                label="Terminal Roundness"
                value={params.terminalRound}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('terminalRound', v)}
              />
              <SliderRow
                label="Ink Traps"
                value={params.inkTrap}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('inkTrap', v)}
              />
              <SliderRow
                label="Optical Overshoot"
                value={params.overshoot}
                min={0}
                max={28}
                step={1}
                unit="u"
                onChange={(v) => set('overshoot', v)}
              />
            </div>
          )}
        </div>

        {/* Section 4: Handwriting Ductus, Organic Sketch Fidelity & Spacing */}
        <div>
          <button
            onClick={() => toggle('organic')}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
              04 · Handwriting Ductus & Organic
            </span>
            {openSections.organic ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#848076]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#848076]" />
            )}
          </button>
          {openSections.organic && (
            <div className="px-3.5 pb-4 space-y-3">
              <SliderRow
                label="Specimen Ductus Transfer"
                value={params.ductusFidelity}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('ductusFidelity', v)}
              />
              <SliderRow
                label="Stroke Taper / Dwell"
                value={params.strokeTaper}
                min={-0.45}
                max={0.95}
                step={0.05}
                format={(v) =>
                  v > 0.03
                    ? `Taper ${Math.round(v * 100)}%`
                    : v < -0.03
                    ? `Dwell ${Math.round(Math.abs(v) * 100)}%`
                    : 'Flat'
                }
                onChange={(v) => set('strokeTaper', v)}
              />
              <SliderRow
                label="Spine Bow / Flex"
                value={params.strokeBow}
                min={-0.75}
                max={0.75}
                step={0.05}
                format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`}
                onChange={(v) => set('strokeBow', v)}
              />
              <SliderRow
                label="Terminal Flick / Hook"
                value={params.terminalFlick}
                min={0}
                max={1}
                step={0.04}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('terminalFlick', v)}
              />
              <SliderRow
                label="Junction Overshoot"
                value={params.strokeOvershoot}
                min={0}
                max={1}
                step={0.04}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('strokeOvershoot', v)}
              />
              <SliderRow
                label="Baseline Rhythm / Bounce"
                value={params.baselineBounce}
                min={0}
                max={1}
                step={0.04}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('baselineBounce', v)}
              />
              <SliderRow
                label="Hand-Inked Wobble"
                value={params.wobble}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => set('wobble', v)}
              />
              <SliderRow
                label="Letter Spacing / Tracking"
                value={params.tracking}
                min={-30}
                max={140}
                step={2}
                format={(v) => `${v >= 0 ? '+' : ''}${v}u`}
                onChange={(v) => set('tracking', v)}
              />
              <SliderRow
                label="Bezier Curve Fit"
                value={params.curveSmoothing}
                min={0.8}
                max={7.0}
                step={0.2}
                format={(v) => v.toFixed(1)}
                onChange={(v) => set('curveSmoothing', v)}
              />
            </div>
          )}
        </div>

        {/* Section 5: Font Metadata & TrueType Export */}
        <div>
          <button
            onClick={() => toggle('export')}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
              05 · Font Identity & Export
            </span>
            {openSections.export ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#848076]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#848076]" />
            )}
          </button>
          {openSections.export && (
            <div className="px-3.5 pb-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono text-[#6C6961] mb-1">
                    Family Name
                  </label>
                  <input
                    type="text"
                    value={metadata.familyName}
                    onChange={(e) =>
                      onMetadataChange({ ...metadata, familyName: e.target.value })
                    }
                    className="w-full px-2 py-1 text-xs bg-[#FAF9F6] border border-[#D4CFC3] rounded focus:outline-none focus:border-[#D9381E]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[#6C6961] mb-1">
                    Style
                  </label>
                  <input
                    type="text"
                    value={metadata.styleName}
                    onChange={(e) =>
                      onMetadataChange({ ...metadata, styleName: e.target.value })
                    }
                    className="w-full px-2 py-1 text-xs bg-[#FAF9F6] border border-[#D4CFC3] rounded focus:outline-none focus:border-[#D9381E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#6C6961] mb-1">
                  Designer / Foundry
                </label>
                <input
                  type="text"
                  value={metadata.designer}
                  onChange={(e) =>
                    onMetadataChange({ ...metadata, designer: e.target.value })
                  }
                  className="w-full px-2 py-1 text-xs bg-[#FAF9F6] border border-[#D4CFC3] rounded focus:outline-none focus:border-[#D9381E]"
                />
              </div>

              {/* SFNT Table Diagnostics */}
              {stats && (
                <div className="rounded bg-[#FAF9F6] border border-[#E2DED4] p-2.5 space-y-1.5 font-mono text-[10px]">
                  <div className="flex justify-between text-[#55524B]">
                    <span>Binary Format</span>
                    <span className="text-[#141413] font-semibold">TrueType (SFNT .ttf)</span>
                  </div>
                  <div className="flex justify-between text-[#55524B]">
                    <span>Size / Build</span>
                    <span className="text-[#141413]">
                      {(stats.byteLength / 1024).toFixed(1)} KB · {stats.compileMs}ms
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {stats.tables.map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.2 rounded bg-[#EAE6DC] text-[#55524B] text-[9px]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={onExportTtf}
                  disabled={!stats?.validOpenType}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[4px] bg-[#D9381E] hover:bg-[#B82C15] disabled:opacity-40 text-white text-xs font-medium cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .ttf
                </button>
                <button
                  onClick={onExportCss}
                  className="px-3 py-2 rounded-[4px] border border-[#D4CFC3] hover:border-[#141413] bg-[#FFFFFF] text-[#141413] text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Download @font-face CSS stylesheet"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  CSS
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
