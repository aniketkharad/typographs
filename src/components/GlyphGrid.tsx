import React from 'react';
import { Grid3X3 } from 'lucide-react';
import {
  LOWERCASE_CHARS,
  NUMERAL_CHARS,
  PUNCTUATION_CHARS,
  UPPERCASE_CHARS,
} from '../engine/glyphDefinitions';
import type { BuiltGlyph, ConstructionParams, TracedGlyphData } from '../types/typography';

interface GlyphGridProps {
  glyphMap: Record<string, BuiltGlyph>;
  tracedMap: Record<string, TracedGlyphData>;
  selectedChar: string;
  onSelectGlyph: (ch: string) => void;
  onToggleAllTraced: (useTraced: boolean) => void;
  params: ConstructionParams;
}

export const GlyphGrid: React.FC<GlyphGridProps> = ({
  glyphMap,
  tracedMap,
  selectedChar,
  onSelectGlyph,
  onToggleAllTraced,
  params,
}) => {
  const sections = [
    { title: 'Uppercase A–Z', chars: UPPERCASE_CHARS },
    { title: 'Lowercase a–z', chars: LOWERCASE_CHARS },
    { title: 'Numerals 0–9', chars: NUMERAL_CHARS },
    { title: 'Punctuation & Symbols', chars: PUNCTUATION_CHARS },
  ];

  const tracedKeys = Object.keys(tracedMap);
  const activeTracedCount = tracedKeys.filter((k) => tracedMap[k].useTraced).length;

  const asc = params.capHeight + params.ascenderExtra;
  const desc = -params.descenderDepth;
  const totalH = asc - desc;

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[#F5F3EE]">
      {/* Toolbar */}
      <div className="h-11 shrink-0 bg-[#FFFFFF] border-b border-[#E2DED4] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Grid3X3 className="w-3.5 h-3.5 text-[#D9381E]" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#141413]">
            Full Character Matrix ({Object.keys(glyphMap).length} glyphs)
          </span>
        </div>

        {tracedKeys.length > 0 && (
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-mono text-[#6C6961]">
              {activeTracedCount}/{tracedKeys.length} using traced sketch
            </span>
            <button
              onClick={() => onToggleAllTraced(true)}
              className="px-2 py-1 rounded border border-[#DCD8CE] bg-[#FFFFFF] hover:border-[#D9381E] text-[#141413] cursor-pointer"
            >
              Use All Traced
            </button>
            <button
              onClick={() => onToggleAllTraced(false)}
              className="px-2 py-1 rounded border border-[#DCD8CE] bg-[#FFFFFF] hover:border-[#141413] text-[#141413] cursor-pointer"
            >
              Use All Parametric
            </button>
          </div>
        )}
      </div>

      {/* Grid Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {sections.map((sec) => (
          <section key={sec.title} className="space-y-2.5">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#6C6961]">
              {sec.title}
            </h3>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 xl:grid-cols-9 gap-2">
              {sec.chars.map((ch) => {
                const g = glyphMap[ch];
                if (!g) return null;
                const isSelected = ch === selectedChar;
                const adv = Math.max(g.advanceWidth, 420);
                const vbW = Math.max(adv + 160, 720);
                const vbX = adv * 0.5 - vbW * 0.5;
                const vbY = -(asc + 80);
                const vbH = totalH + 160;

                return (
                  <button
                    key={ch}
                    onClick={() => onSelectGlyph(ch)}
                    className={`group relative rounded-[5px] border bg-[#FFFFFF] p-1.5 flex flex-col items-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#D9381E] ring-1 ring-[#D9381E]'
                        : 'border-[#E2DED4] hover:border-[#141413]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between px-0.5">
                      <span className="font-mono text-[10px] font-bold text-[#6C6961] group-hover:text-[#141413]">
                        {ch}
                      </span>
                      {g.source === 'traced' && (
                        <span className="font-mono text-[8px] uppercase px-1 py-0.2 rounded bg-[#D9381E]/12 text-[#D9381E]">
                          Trace
                        </span>
                      )}
                    </div>

                    <svg
                      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
                      className="w-full h-16 my-0.5"
                      preserveAspectRatio="xMidYMid meet"
                    >
                      {/* Subtle baseline */}
                      <line
                        x1={vbX}
                        y1={0}
                        x2={vbX + vbW}
                        y2={0}
                        stroke="#E2DED4"
                        strokeWidth={10}
                      />
                      {g.svgPathScreen && (
                        <path
                          d={g.svgPathScreen}
                          fill="#141413"
                          fillRule="nonzero"
                        />
                      )}
                    </svg>

                    <span className="font-mono text-[9px] text-[#9A958A]">
                      {g.advanceWidth}u
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
