import React, { useEffect, useRef, useState } from 'react';
import { Moon, Sun, Type } from 'lucide-react';
import type { FontMetadata } from '../types/typography';

interface TypeTesterProps {
  liveFontFamily: string | null;
  metadata: FontMetadata;
}

const SPECIMEN_PRESETS = [
  {
    id: 'pangram',
    label: 'Pangram',
    headline: 'Handcrafted Typography',
    body: 'Sphinx of black quartz, judge my vow. Pack my box with five dozen liquor jugs! 0123456789 — The quick brown fox jumps over a lazy dog.',
  },
  {
    id: 'poster',
    label: 'Poster',
    headline: 'ARCHIVAL FORM 2026',
    body: 'ABCDEFGHIJKLM NOPQRSTUVWXYZ abcdefghijklm nopqrstuvwxyz 0123456789 &%$@#?!',
  },
  {
    id: 'kerning',
    label: 'Kerning',
    headline: 'AVATAR WAVE TYPO',
    body: 'AV AW AY AT VA TA To Tr Ty LT LV LY FA PA Wa We Wo Yo Ya — Optical spacing & TrueType kerning verified live.',
  },
];

export const TypeTester: React.FC<TypeTesterProps> = ({
  liveFontFamily,
  metadata,
}) => {
  const [activePreset, setActivePreset] = useState(SPECIMEN_PRESETS[0].id);
  const [headline, setHeadline] = useState(SPECIMEN_PRESETS[0].headline);
  const [body, setBody] = useState(SPECIMEN_PRESETS[0].body);
  const [fontSize, setFontSize] = useState(56);
  const [tracking, setTracking] = useState(0);
  const [lineHeight, setLineHeight] = useState(1.18);
  const [darkPaper, setDarkPaper] = useState(false);

  const headlineRef = useRef<HTMLTextAreaElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const fontStack = liveFontFamily
    ? `'${liveFontFamily}', sans-serif`
    : 'sans-serif';

  // Auto-fit textarea heights so text never clips or shows inner scrollbars
  const syncTextareaHeights = () => {
    for (const el of [headlineRef.current, bodyRef.current]) {
      if (!el) continue;
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight + 4}px`;
    }
  };

  useEffect(() => {
    syncTextareaHeights();
    const onResize = () => syncTextareaHeights();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [headline, body, fontSize, tracking, lineHeight, liveFontFamily]);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[#F5F3EE]">
      {/* Specimen Controls Toolbar (auto-height, two crisp non-overlapping rows) */}
      <div className="shrink-0 bg-[#FFFFFF] border-b border-[#E2DED4] px-4 py-2 space-y-2 select-none">
        {/* Row 1: Title, Badge, Presets & Theme */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Type className="w-3.5 h-3.5 text-[#D9381E] shrink-0" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#141413] whitespace-nowrap">
              Live Specimen
            </span>
            <span className="hidden lg:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-800 whitespace-nowrap">
              Real .ttf FontFace
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-[#F3F0E9] p-0.5 rounded border border-[#E2DED4]">
              {SPECIMEN_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setActivePreset(p.id);
                    setHeadline(p.headline);
                    setBody(p.body);
                  }}
                  className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    activePreset === p.id
                      ? 'bg-[#FFFFFF] text-[#141413] shadow-2xs'
                      : 'text-[#6C6961] hover:text-[#141413]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setDarkPaper(!darkPaper)}
              className="p-1.5 rounded border border-[#E2DED4] bg-[#FFFFFF] hover:bg-[#F5F3EE] text-[#141413] cursor-pointer shrink-0"
              title="Toggle light/dark specimen paper"
            >
              {darkPaper ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Row 2: Live Specimen Sliders */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 border-t border-[#F0EDE5]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-[#6C6961] whitespace-nowrap w-14">
              Size {fontSize}px
            </span>
            <input
              type="range"
              min={24}
              max={128}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="foundry-slider w-24"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-[#6C6961] whitespace-nowrap w-16">
              Track {tracking > 0 ? `+${tracking}` : tracking}
            </span>
            <input
              type="range"
              min={-6}
              max={20}
              step={0.5}
              value={tracking}
              onChange={(e) => setTracking(Number(e.target.value))}
              className="foundry-slider w-20"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-[#6C6961] whitespace-nowrap w-20">
              Leading {lineHeight.toFixed(2)}
            </span>
            <input
              type="range"
              min={0.95}
              max={1.8}
              step={0.05}
              value={lineHeight}
              onChange={(e) => setLineHeight(Number(e.target.value))}
              className="foundry-slider w-20"
            />
          </div>
        </div>
      </div>

      {/* Specimen Sheet */}
      <div
        className={`flex-1 overflow-y-auto p-6 lg:p-8 transition-colors ${
          darkPaper ? 'bg-[#141413] text-[#F5F3EE]' : 'bg-[#FAF9F6] text-[#141413]'
        }`}
      >
        <div className="max-w-4xl mx-auto space-y-7">
          {/* Foundry Sheet Header */}
          <div
            className={`pb-2.5 border-b flex items-baseline justify-between gap-4 font-mono text-[10px] ${
              darkPaper
                ? 'border-white/15 text-white/60'
                : 'border-[#141413]/15 text-[#6C6961]'
            }`}
          >
            <span className="truncate">
              SPECIMEN 01 — {metadata.familyName.toUpperCase()} {metadata.styleName.toUpperCase()}
            </span>
            <span className="whitespace-nowrap shrink-0">CLICK TEXT TO EDIT</span>
          </div>

          {/* Editable Hero Headline (auto-growing height, never clipped) */}
          <textarea
            ref={headlineRef}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            rows={1}
            spellCheck={false}
            style={{
              fontFamily: fontStack,
              fontSize: `${fontSize}px`,
              letterSpacing: `${tracking * 0.01}em`,
              lineHeight,
            }}
            className={`w-full bg-transparent resize-none overflow-hidden focus:outline-none border-b border-transparent focus:border-[#D9381E]/40 transition-colors ${
              darkPaper ? 'text-[#F5F3EE]' : 'text-[#141413]'
            }`}
          />

          {/* Editable Body Paragraph + Optical Copy */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              spellCheck={false}
              style={{
                fontFamily: fontStack,
                fontSize: '23px',
                letterSpacing: `${tracking * 0.008}em`,
                lineHeight: 1.4,
              }}
              className={`xl:col-span-7 w-full bg-transparent resize-none overflow-hidden focus:outline-none ${
                darkPaper ? 'text-[#EAE6DC]' : 'text-[#22211F]'
              }`}
            />

            <div className="xl:col-span-5 space-y-3.5">
              <div
                style={{
                  fontFamily: fontStack,
                  fontSize: '17px',
                  lineHeight: 1.5,
                }}
                className={darkPaper ? 'text-white/80' : 'text-[#3B3935]'}
              >
                Good typography is the craft of turning a single expressive sketch into a disciplined, living system of proportion, rhythm, and counterform.
              </div>
              <div
                style={{
                  fontFamily: fontStack,
                  fontSize: '13px',
                  lineHeight: 1.6,
                }}
                className={darkPaper ? 'text-white/65' : 'text-[#55524B]'}
              >
                13PX OPTICAL CHECK — 0123456789 · $480.00 · (1000 UPM) · A–Z / a–z · Built & compiled directly in your browser to an installable .ttf font file.
              </div>
            </div>
          </div>

          {/* Waterfall Scale */}
          <div
            className={`pt-5 border-t space-y-3.5 ${
              darkPaper ? 'border-white/15' : 'border-[#141413]/15'
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-60">
              Optical Size Waterfall
            </div>

            {[48, 36, 26, 19, 14].map((sz) => (
              <div key={sz} className="flex items-baseline gap-3 min-w-0">
                <span className="font-mono text-[10px] opacity-45 w-9 shrink-0 tabular-nums">
                  {sz}px
                </span>
                <div
                  className="min-w-0 flex-1 truncate"
                  style={{
                    fontFamily: fontStack,
                    fontSize: `${sz}px`,
                    letterSpacing: `${tracking * 0.008}em`,
                    lineHeight: 1.28,
                  }}
                >
                  Hamburgefontsiv 0123456789 — Quick Zephyrs Blow
                </div>
              </div>
            ))}
          </div>

          {/* Complete Alphabet Display */}
          <div
            className={`pt-5 border-t space-y-2.5 ${
              darkPaper ? 'border-white/15' : 'border-[#141413]/15'
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-60">
              Complete Character Set
            </div>
            <div
              className="space-y-1.5 break-words"
              style={{
                fontFamily: fontStack,
                fontSize: '28px',
                letterSpacing: '0.06em',
                lineHeight: 1.45,
              }}
            >
              <div>A B C D E F G H I J K L M N O P Q R S T U V W X Y Z</div>
              <div>a b c d e f g h i j k l m n o p q r s t u v w x y z</div>
              <div>0 1 2 3 4 5 6 7 8 9 . , ! ? : ; &apos; &quot; - ( ) [ ] / &amp; @ # $ % + = *</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
