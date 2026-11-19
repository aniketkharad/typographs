import React, { useMemo, useState } from 'react';
import {
  Eye,
  GitCommitHorizontal,
  Layers,
  Ruler,
  ScanLine,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type * as opentype from 'opentype.js';
import { extractCompiledNodes } from '../engine/fontCompiler';
import type {
  BuiltGlyph,
  ConstructionParams,
  TracedGlyphData,
} from '../types/typography';

interface ConstructionCanvasProps {
  selectedChar: string;
  onSelectChar: (ch: string) => void;
  glyph: BuiltGlyph;
  tracedData?: TracedGlyphData;
  onToggleUseTraced: (ch: string) => void;
  params: ConstructionParams;
  opentypeFont: opentype.Font | null;
  tracedChars: Set<string>;
}

const QUICK_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&?!@%$'.split('');

export const ConstructionCanvas: React.FC<ConstructionCanvasProps> = ({
  selectedChar,
  onSelectChar,
  glyph,
  tracedData,
  onToggleUseTraced,
  params,
  opentypeFont,
  tracedChars,
}) => {
  const [showMetrics, setShowMetrics] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showNodes, setShowNodes] = useState(true);
  const [showFill, setShowFill] = useState(true);
  const [showGhost, setShowGhost] = useState(true);
  const [zoom, setZoom] = useState(1);

  const compiledNodes = useMemo(
    () => extractCompiledNodes(opentypeFont, selectedChar),
    [opentypeFont, selectedChar]
  );

  // Coordinate mapping: font Y-up (baseline = 0, ascender ~760, descender ~-220) -> SVG Y-down (baseline = 0 -> screen y = 0)
  const capH = params.capHeight;
  const xH = Math.round(capH * params.xHeightRatio);
  const asc = capH + params.ascenderExtra;
  const desc = -params.descenderDepth;
  const adv = glyph.advanceWidth;

  const padX = 240;
  const viewW = Math.max(920, adv + padX * 2) / zoom;
  const viewH = 1280 / zoom;
  const centerX = adv * 0.5;
  const centerY = -(capH * 0.42);
  const viewBox = `${centerX - viewW * 0.5} ${centerY - viewH * 0.5} ${viewW} ${viewH}`;

  // Convert skeleton strokes to SVG polylines in screen Y-down
  const skeletonPaths = useMemo(() => {
    return glyph.skeleton.map((s) => {
      if (s.points.length < 2) return '';
      const d = s.points
        .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)} ${(-y).toFixed(1)}`)
        .join(' ');
      return s.closed ? `${d} Z` : d;
    });
  }, [glyph.skeleton]);

  // Ghost image placement in font space
  const ghostBox = useMemo(() => {
    if (!tracedData) return null;
    const isLower = /^[a-z]$/.test(selectedChar);
    const hasAsc = /^[bdfhklt]$/.test(selectedChar);
    const hasDesc = /^[gjpqy]$/.test(selectedChar);
    let h = capH;
    let yTop = -capH;
    if (isLower) {
      if (hasAsc) {
        h = asc;
        yTop = -asc;
      } else if (hasDesc) {
        h = xH + params.descenderDepth;
        yTop = -xH;
      } else {
        h = xH;
        yTop = -xH;
      }
    }
    const aspect = tracedData.sourceBBox.w / Math.max(1, tracedData.sourceBBox.h);
    const relWidth = params.width / Math.max(0.45, tracedData.capturedWidth ?? 1.0);
    const w = h * aspect * relWidth;
    return {
      x: glyph.leftSideBearing,
      y: yTop,
      w,
      h,
    };
  }, [tracedData, selectedChar, capH, asc, xH, params.descenderDepth, params.width, glyph.leftSideBearing]);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[#F5F3EE]">
      {/* Canvas Toolbar */}
      <div className="h-11 shrink-0 bg-[#FFFFFF] border-b border-[#E2DED4] px-4 flex items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-bold text-[#141413] w-7 h-7 rounded bg-[#F3F0E9] border border-[#E2DED4] flex items-center justify-center">
              {selectedChar}
            </span>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-[#141413]">
                  U+{glyph.unicode.toString(16).toUpperCase().padStart(4, '0')}
                </span>
                <span
                  className={`font-mono text-[9px] uppercase px-1.5 py-0.2 rounded ${
                    glyph.source === 'traced'
                      ? 'bg-[#D9381E]/12 text-[#D9381E]'
                      : 'bg-[#141413]/8 text-[#55524B]'
                  }`}
                >
                  {glyph.source === 'traced' ? 'Traced Sketch' : 'Parametric DNA'}
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#848076]">
                ADV {glyph.advanceWidth}u · LSB {glyph.leftSideBearing}u · {compiledNodes.nodes.length} TTF nodes
              </div>
            </div>
          </div>

          {tracedData && (
            <button
              onClick={() => onToggleUseTraced(selectedChar)}
              className="px-2.5 py-1 rounded border border-[#D4CFC3] hover:border-[#D9381E] bg-[#FAF9F6] text-[11px] font-medium text-[#141413] transition-colors cursor-pointer"
              title="Switch between verbatim traced sketch outline and DNA-synthesized parametric construction"
            >
              {tracedData.useTraced ? 'Switch to Parametric' : 'Use Traced Sketch'}
            </button>
          )}
        </div>

        {/* Layer Toggles & Zoom */}
        <div className="flex items-center gap-1.5">
          {[
            { active: showFill, toggle: () => setShowFill(!showFill), icon: Layers, label: 'Fill' },
            { active: showMetrics, toggle: () => setShowMetrics(!showMetrics), icon: Ruler, label: 'Guides' },
            { active: showSkeleton, toggle: () => setShowSkeleton(!showSkeleton), icon: ScanLine, label: 'Skeleton' },
            { active: showNodes, toggle: () => setShowNodes(!showNodes), icon: GitCommitHorizontal, label: 'TTF Nodes' },
          ].map((btn) => (
            <button
              key={btn.label}
              onClick={btn.toggle}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                btn.active
                  ? 'bg-[#141413] text-white border-[#141413]'
                  : 'bg-[#FFFFFF] text-[#6C6961] border-[#E2DED4] hover:text-[#141413]'
              }`}
            >
              <btn.icon className="w-3 h-3" />
              <span className="hidden xl:inline">{btn.label}</span>
            </button>
          ))}

          {tracedData && (
            <button
              onClick={() => setShowGhost(!showGhost)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                showGhost
                  ? 'bg-[#D9381E] text-white border-[#D9381E]'
                  : 'bg-[#FFFFFF] text-[#6C6961] border-[#E2DED4] hover:text-[#141413]'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span className="hidden xl:inline">Sketch Ghost</span>
            </button>
          )}

          <div className="w-px h-4 bg-[#E2DED4] mx-1" />

          <button
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="p-1 rounded border border-[#E2DED4] bg-[#FFFFFF] hover:bg-[#F5F3EE] text-[#141413] cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[10px] text-[#6C6961] w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="p-1 rounded border border-[#E2DED4] bg-[#FFFFFF] hover:bg-[#F5F3EE] text-[#141413] cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Drafting SVG Canvas */}
      <div className="flex-1 relative drafting-grid overflow-hidden flex items-center justify-center">
        {/* Calligraphic Pen Nib Indicator (top-right badge) */}
        <div className="absolute top-3 right-3 bg-[#FFFFFF]/90 backdrop-blur-xs border border-[#E2DED4] rounded-[5px] px-2.5 py-2 flex items-center gap-2.5 pointer-events-none shadow-2xs">
          <svg width="34" height="34" viewBox="-20 -20 40 40">
            <circle cx="0" cy="0" r="17" fill="none" stroke="#E2DED4" strokeWidth="1" strokeDasharray="2 2" />
            <g transform={`rotate(${-params.penAngle})`}>
              <ellipse
                cx="0"
                cy="0"
                rx={Math.max(4, Math.min(15, params.weight * 0.11))}
                ry={Math.max(2, Math.min(15, params.weight * 0.11 * (1 - params.contrast * 0.85)))}
                fill="#141413"
              />
            </g>
          </svg>
          <div className="font-mono text-[10px] leading-tight text-[#55524B]">
            <div className="font-bold text-[#141413]">PEN NIB</div>
            <div>{params.penAngle}° · {Math.round(params.contrast * 100)}% ctr</div>
          </div>
        </div>

        <svg
          viewBox={viewBox}
          className="w-full h-full max-w-full max-h-full select-none"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Metric Guidelines */}
          {showMetrics && (
            <g className="pointer-events-none">
              {/* Advance Width Shaded Box */}
              <rect
                x={0}
                y={-asc}
                width={adv}
                height={asc - desc}
                fill="rgba(20, 20, 19, 0.018)"
              />

              {/* Left & Right Sidebearing Verticals */}
              <line
                x1={0}
                y1={-asc - 140}
                x2={0}
                y2={-desc + 140}
                stroke="#3B82F6"
                strokeWidth={1.6 / zoom}
                strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                opacity={0.55}
              />
              <line
                x1={adv}
                y1={-asc - 140}
                x2={adv}
                y2={-desc + 140}
                stroke="#3B82F6"
                strokeWidth={1.6 / zoom}
                strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                opacity={0.55}
              />

              {/* Slant Reference Axis */}
              {Math.abs(params.slant) >= 1 && (
                <line
                  x1={0}
                  y1={0}
                  x2={Math.tan((params.slant * Math.PI) / 180) * capH}
                  y2={-capH}
                  stroke="#D9381E"
                  strokeWidth={1.3 / zoom}
                  strokeDasharray={`${4 / zoom} ${4 / zoom}`}
                  opacity={0.45}
                />
              )}

              {/* Horizontal Typographic Lines */}
              {[
                { y: -asc, label: `ASC ${asc}`, color: '#848076', dash: '6 5' },
                { y: -capH, label: `CAP ${capH}`, color: '#D9381E', dash: '8 4' },
                { y: -xH, label: `X-H ${xH}`, color: '#2563EB', dash: '5 5' },
                { y: 0, label: 'BASELINE 0', color: '#141413', dash: '' },
                { y: -desc, label: `DESC ${desc}`, color: '#848076', dash: '6 5' },
              ].map((line) => (
                <g key={line.label}>
                  <line
                    x1={centerX - viewW}
                    y1={line.y}
                    x2={centerX + viewW}
                    y2={line.y}
                    stroke={line.color}
                    strokeWidth={(line.y === 0 ? 1.8 : 1.3) / zoom}
                    strokeDasharray={line.dash}
                    opacity={line.y === 0 ? 0.65 : 0.42}
                  />
                  <text
                    x={-150}
                    y={line.y - 8 / zoom}
                    fill={line.color}
                    fontSize={22 / zoom}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    opacity={0.85}
                  >
                    {line.label}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Original Sketch Ghost Overlay (if this char was traced) */}
          {showGhost && tracedData && ghostBox && (
            <image
              href={tracedData.ghostDataUrl}
              x={ghostBox.x}
              y={ghostBox.y}
              width={ghostBox.w}
              height={ghostBox.h}
              preserveAspectRatio="none"
              opacity={0.32}
            />
          )}

          {/* Constructed Glyph Fill & Outline */}
          {glyph.svgPathScreen && (
            <path
              d={glyph.svgPathScreen}
              fill={showFill ? '#141413' : 'rgba(20,20,19,0.06)'}
              fillOpacity={showSkeleton && showFill ? 0.88 : 1}
              fillRule="nonzero"
              stroke={showFill ? 'none' : '#141413'}
              strokeWidth={showFill ? 0 : 2.5 / zoom}
            />
          )}

          {/* Parametric Skeleton Centerlines */}
          {showSkeleton && skeletonPaths.length > 0 && (
            <g className="pointer-events-none">
              {skeletonPaths.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke="#D9381E"
                  strokeWidth={3.2 / zoom}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.9}
                />
              ))}
            </g>
          )}

          {/* Compiled TrueType Quadratic Nodes from opentype.js */}
          {showNodes && compiledNodes.nodes.length > 0 && (
            <g className="pointer-events-none">
              {compiledNodes.nodes.map((pt, idx) =>
                pt.onCurve ? (
                  <rect
                    key={idx}
                    x={pt.x - 4.5 / zoom}
                    y={-pt.y - 4.5 / zoom}
                    width={9 / zoom}
                    height={9 / zoom}
                    fill="#FFFFFF"
                    stroke="#D9381E"
                    strokeWidth={2 / zoom}
                  />
                ) : (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={-pt.y}
                    r={3.6 / zoom}
                    fill="#2563EB"
                    opacity={0.85}
                  />
                )
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Bottom Quick-Select Glyph Strip */}
      <div className="shrink-0 bg-[#FFFFFF] border-t border-[#E2DED4] px-3 py-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {QUICK_GLYPHS.map((ch) => {
            const isSelected = ch === selectedChar;
            const isTraced = tracedChars.has(ch);
            return (
              <button
                key={ch}
                onClick={() => onSelectChar(ch)}
                className={`relative w-7 h-7 rounded-[4px] font-mono text-xs font-medium flex items-center justify-center transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#141413] text-[#FFFFFF]'
                    : 'bg-[#FAF9F6] text-[#141413] border border-[#E6E2D8] hover:border-[#141413]'
                }`}
              >
                {ch}
                {isTraced && (
                  <span
                    className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                      isSelected ? 'bg-[#FF785A]' : 'bg-[#D9381E]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
