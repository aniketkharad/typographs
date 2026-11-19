import React, { useRef, useState } from 'react';
import {
  Dna,
  FileImage,
  Grid2X2,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SAMPLE_SKETCHES, type SampleSketchPreset } from '../engine/sampleSketches';
import type {
  SketchMode,
  SketchProcessingOptions,
  TypographicDNA,
} from '../types/typography';

interface SketchPanelProps {
  mode: SketchMode;
  onModeChange: (mode: SketchMode) => void;
  options: SketchProcessingOptions;
  onOptionsChange: (next: SketchProcessingOptions) => void;
  previewDataUrl: string | null;
  dna: TypographicDNA | null;
  isAnalyzing: boolean;
  onImageUpload: (dataUrl: string, label: string) => void;
  onSelectPreset: (preset: SampleSketchPreset) => void;
  onOpenSketchPad: () => void;
  onSyncDnaToSliders: () => void;
}

export const SketchPanel: React.FC<SketchPanelProps> = ({
  mode,
  onModeChange,
  options,
  onOptionsChange,
  previewDataUrl,
  dna,
  isAnalyzing,
  onImageUpload,
  onSelectPreset,
  onOpenSketchPad,
  onSyncDnaToSliders,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const readFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImageUpload(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  return (
    <aside className="w-[300px] xl:w-[320px] shrink-0 bg-[#FFFFFF] border-r border-[#E2DED4] flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-[#E2DED4] flex items-center justify-between bg-[#FAF9F6]">
        <div className="flex items-center gap-1.5">
          <FileImage className="w-3.5 h-3.5 text-[#D9381E]" />
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#141413]">
            Sketch Source
          </h2>
        </div>
        <button
          onClick={onOpenSketchPad}
          className="flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#DCD8CE] bg-[#FFFFFF] hover:border-[#141413] text-[11px] font-medium text-[#141413] transition-colors cursor-pointer"
        >
          <PenTool className="w-3 h-3 text-[#D9381E]" />
          Draw Pad
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F3F0E9] rounded-[5px] border border-[#E2DED4]">
          <button
            onClick={() => onModeChange('single')}
            className={`py-1.5 px-2 rounded-[4px] text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'single'
                ? 'bg-[#FFFFFF] text-[#141413] shadow-2xs'
                : 'text-[#6C6961] hover:text-[#141413]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Single Letter
          </button>
          <button
            onClick={() => onModeChange('sheet')}
            className={`py-1.5 px-2 rounded-[4px] text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'sheet'
                ? 'bg-[#FFFFFF] text-[#141413] shadow-2xs'
                : 'text-[#6C6961] hover:text-[#141413]'
            }`}
          >
            <Grid2X2 className="w-3 h-3" />
            Alphabet Sheet
          </button>
        </div>

        {/* Upload Dropzone & Live Segmentation Preview */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative rounded-[6px] border border-dashed transition-colors cursor-pointer overflow-hidden ${
            isDragging
              ? 'border-[#D9381E] bg-[#D9381E]/5'
              : 'border-[#CFCAC0] hover:border-[#141413] bg-[#FAF9F6]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) readFile(f);
              e.target.value = '';
            }}
          />

          {previewDataUrl ? (
            <div className="relative group">
              <img
                src={previewDataUrl}
                alt="Analyzed sketch preview"
                className="w-full h-44 object-contain bg-[#FAF9F6] p-2"
              />
              {isAnalyzing && (
                <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                  <RefreshCw className="w-5 h-5 text-[#D9381E] animate-spin" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141413]/80 to-transparent px-2.5 py-2 flex items-center justify-between text-[10px] text-white opacity-95 group-hover:opacity-100">
                <span className="font-mono truncate max-w-[175px]">
                  {dna?.sourceLabel || 'Sketch Loaded'}
                </span>
                <span className="flex items-center gap-1 underline">
                  <Upload className="w-3 h-3" /> Replace
                </span>
              </div>
            </div>
          ) : (
            <div className="py-8 px-4 text-center space-y-2">
              <Upload className="w-6 h-6 mx-auto text-[#848076]" />
              <p className="text-xs font-medium text-[#141413]">
                Drop a letter or alphabet sketch image
              </p>
              <p className="text-[11px] text-[#848076]">
                PNG, JPG, WebP, or photo of paper
              </p>
            </div>
          )}
        </div>

        {/* Character Mapping Controls */}
        {mode === 'single' ? (
          <div className="flex items-center justify-between gap-2 bg-[#FAF9F6] border border-[#E2DED4] rounded-[5px] px-2.5 py-2">
            <label className="text-[11px] font-medium text-[#55524B]">
              Sketched Letter
            </label>
            <input
              type="text"
              maxLength={1}
              value={options.seedChar}
              onChange={(e) =>
                onOptionsChange({
                  ...options,
                  seedChar: e.target.value.slice(0, 1) || 'A',
                })
              }
              className="w-12 text-center font-mono text-sm font-bold bg-[#FFFFFF] border border-[#D4CFC3] rounded px-1.5 py-0.5 text-[#141413] focus:outline-none focus:border-[#D9381E]"
            />
          </div>
        ) : (
          <div className="space-y-1.5 bg-[#FAF9F6] border border-[#E2DED4] rounded-[5px] p-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-[#55524B]">
                Sheet Order Mapping
              </label>
              <span className="font-mono text-[10px] text-[#848076]">
                {dna?.detectedGlyphCount ?? 0} detected
              </span>
            </div>
            <input
              type="text"
              value={options.sheetMapping}
              onChange={(e) =>
                onOptionsChange({ ...options, sheetMapping: e.target.value })
              }
              placeholder="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
              className="w-full font-mono text-[11px] bg-[#FFFFFF] border border-[#D4CFC3] rounded px-2 py-1 text-[#141413] focus:outline-none focus:border-[#D9381E]"
            />
            <div className="flex gap-1 pt-0.5">
              {[
                { label: 'A–Z', val: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
                { label: 'a–z', val: 'abcdefghijklmnopqrstuvwxyz' },
                { label: '0–9', val: '0123456789' },
              ].map((m) => (
                <button
                  key={m.label}
                  onClick={() => onOptionsChange({ ...options, sheetMapping: m.val })}
                  className="px-1.5 py-0.5 rounded bg-[#EAE6DC] hover:bg-[#DCD8CE] font-mono text-[10px] text-[#141413] cursor-pointer"
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Vectorization / Threshold Pre-Processing */}
        <div className="space-y-2.5 pt-1 border-t border-[#ECE9E0]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#6C6961]">
              <SlidersHorizontal className="w-3 h-3" />
              Trace Cleanup
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-[#55524B] cursor-pointer">
              <input
                type="checkbox"
                checked={options.invert}
                onChange={(e) =>
                  onOptionsChange({ ...options, invert: e.target.checked })
                }
                className="accent-[#D9381E]"
              />
              Invert
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#55524B]">Ink Threshold</span>
              <span className="font-mono text-[#141413]">
                {options.thresholdOffset >= 0 ? `+${options.thresholdOffset}` : options.thresholdOffset}
              </span>
            </div>
            <input
              type="range"
              min={-75}
              max={75}
              value={options.thresholdOffset}
              onChange={(e) =>
                onOptionsChange({
                  ...options,
                  thresholdOffset: Number(e.target.value),
                })
              }
              className="foundry-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#55524B]">Denoise</span>
                <span className="font-mono text-[#141413]">{options.denoise}×</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={options.denoise}
                onChange={(e) =>
                  onOptionsChange({ ...options, denoise: Number(e.target.value) })
                }
                className="foundry-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#55524B]">Simplify</span>
                <span className="font-mono text-[#141413]">{options.simplify.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={5.0}
                step={0.2}
                value={options.simplify}
                onChange={(e) =>
                  onOptionsChange({ ...options, simplify: Number(e.target.value) })
                }
                className="foundry-slider"
              />
            </div>
          </div>
        </div>

        {/* Extracted Typographic DNA Card */}
        {dna && (
          <div className="rounded-[6px] border border-[#E2DED4] bg-[#FAF9F6] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Dna className="w-3.5 h-3.5 text-[#D9381E]" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
                  Extracted DNA
                </span>
              </div>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EAE6DC] text-[#55524B]">
                {Math.round(dna.confidence * 100)}% conf
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#141413] leading-snug">
                {dna.summary}
              </p>
              <span className="shrink-0 font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#D9381E]/12 text-[#D9381E] font-semibold">
                {dna.ductus.gestureTag}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[10px] pt-0.5">
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Stem Wt</span>
                <span className="text-[#141413] font-semibold">{dna.measuredWeight}u</span>
              </div>
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Contrast</span>
                <span className="text-[#141413] font-semibold">
                  {Math.round(dna.measuredContrast * 100)}%
                </span>
              </div>
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Slant</span>
                <span className="text-[#141413] font-semibold">{dna.measuredSlant}°</span>
              </div>
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Width</span>
                <span className="text-[#141413] font-semibold">{dna.measuredWidth}×</span>
              </div>
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Serifs</span>
                <span className="text-[#141413] font-semibold">
                  {dna.measuredSerifLength > 6 ? `${dna.measuredSerifLength}u` : 'None'}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#ECE9E0] pb-1">
                <span className="text-[#848076]">Wobble</span>
                <span className="text-[#141413] font-semibold">
                  {Math.round(dna.measuredWobble * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#848076]">Spine Bow</span>
                <span className="text-[#141413] font-semibold">
                  {dna.ductus.strokeBow >= 0 ? '+' : ''}
                  {Math.round(dna.ductus.strokeBow * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#848076]">Tip Taper</span>
                <span className="text-[#141413] font-semibold">
                  {dna.ductus.strokeTaper > 0.05
                    ? `${Math.round(dna.ductus.strokeTaper * 100)}%`
                    : dna.ductus.strokeTaper < -0.05
                    ? `Dwell ${Math.round(Math.abs(dna.ductus.strokeTaper) * 100)}%`
                    : 'Flat'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#848076]">Flick</span>
                <span className="text-[#141413] font-semibold">
                  {Math.round(dna.ductus.terminalFlick * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#848076]">Overshoot</span>
                <span className="text-[#141413] font-semibold">
                  {Math.round(dna.ductus.strokeOvershoot * 100)}%
                </span>
              </div>
            </div>

            {/* Medial-Axis Stroke Pressure Profile Sparkline */}
            <div className="rounded bg-[#FFFFFF] border border-[#E6E2D8] px-2 py-1.5 space-y-1">
              <div className="flex items-center justify-between font-mono text-[9px] text-[#848076]">
                <span>STROKE PRESSURE PROFILE</span>
                <span>ENTRY → EXIT</span>
              </div>
              <svg viewBox="0 0 180 28" className="w-full h-7 overflow-visible">
                <line x1="0" y1="14" x2="180" y2="14" stroke="#E6E2D8" strokeWidth="1" strokeDasharray="3 3" />
                {(() => {
                  const prof = dna.ductus.pressureProfile;
                  const ptsTop: string[] = [];
                  const ptsBot: string[] = [];
                  for (let i = 0; i < prof.length; i++) {
                    const x = (i / Math.max(1, prof.length - 1)) * 180;
                    const halfH = Math.max(2, Math.min(12, prof[i] * 8.5));
                    ptsTop.push(`${x.toFixed(1)},${(14 - halfH).toFixed(1)}`);
                    ptsBot.unshift(`${x.toFixed(1)},${(14 + halfH).toFixed(1)}`);
                  }
                  const poly = `M ${ptsTop.join(' L ')} L ${ptsBot.join(' L ')} Z`;
                  return <path d={poly} fill="#141413" fillOpacity="0.82" stroke="#D9381E" strokeWidth="0.9" />;
                })()}
              </svg>
            </div>

            <button
              onClick={onSyncDnaToSliders}
              className="w-full py-1.5 rounded-[4px] bg-[#141413] hover:bg-[#D9381E] text-white text-[11px] font-medium transition-colors cursor-pointer"
            >
              Sync Construction Sliders to DNA
            </button>
          </div>
        )}

        {/* Built-in Sample Sketches */}
        <div className="space-y-1.5 pt-1 border-t border-[#ECE9E0]">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#6C6961]">
            Sample Sketches
          </span>
          <div className="space-y-1">
            {SAMPLE_SKETCHES.map((preset) => (
              <button
                key={preset.id}
                onClick={() => onSelectPreset(preset)}
                className="w-full text-left px-2.5 py-2 rounded-[5px] border border-[#E6E2D8] hover:border-[#141413] bg-[#FFFFFF] hover:bg-[#FAF9F6] transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#141413] group-hover:text-[#D9381E] transition-colors">
                    {preset.label}
                  </span>
                  <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#F3F0E9] text-[#6C6961]">
                    {preset.mode === 'sheet' ? 'A-Z' : preset.seedChar}
                  </span>
                </div>
                <p className="text-[10px] text-[#848076] mt-0.5">{preset.subtitle}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
