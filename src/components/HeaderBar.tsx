import React from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  Grid3X3,
  Type,
  AlertCircle,
} from 'lucide-react';
import type { CompiledFontStats, FontMetadata } from '../types/typography';

export type WorkspaceTab = 'blueprint' | 'specimen' | 'matrix';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  stats: CompiledFontStats | null;
  metadata: FontMetadata;
  tracedCount: number;
  onExportTtf: () => void;
  isCompiling: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  onTabChange,
  stats,
  metadata,
  tracedCount,
  onExportTtf,
  isCompiling,
}) => {
  const kb = stats ? (stats.byteLength / 1024).toFixed(1) : '0.0';

  return (
    <header className="h-13 shrink-0 bg-[#FFFFFF] border-b border-[#E2DED4] px-4 flex items-center justify-between gap-4 select-none">
      {/* Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-7 h-7 rounded-[4px] bg-[#141413] text-[#F5F3EE] flex items-center justify-center font-serif font-bold text-base tracking-tight shrink-0">
          Tg
        </div>
        <div className="flex items-baseline gap-2.5 truncate">
          <span className="font-mono text-xs font-bold tracking-[0.16em] uppercase text-[#141413]">
            Typographs
          </span>
          <span className="text-[11px] text-[#848076] hidden sm:inline">
            Sketch-to-TrueType Foundry
          </span>
          <span className="text-[#D8D4CA] hidden md:inline">/</span>
          <span className="font-mono text-xs text-[#141413] font-medium truncate hidden md:inline">
            {metadata.familyName} {metadata.styleName}
          </span>
        </div>
      </div>

      {/* Center View Tabs */}
      <nav className="flex items-center bg-[#F3F0E9] p-0.5 rounded-[5px] border border-[#E2DED4]">
        <button
          onClick={() => onTabChange('blueprint')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'blueprint'
              ? 'bg-[#FFFFFF] text-[#141413] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              : 'text-[#6C6961] hover:text-[#141413]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Construction</span>
        </button>
        <button
          onClick={() => onTabChange('specimen')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'specimen'
              ? 'bg-[#FFFFFF] text-[#141413] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              : 'text-[#6C6961] hover:text-[#141413]'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>Live Specimen</span>
        </button>
        <button
          onClick={() => onTabChange('matrix')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'matrix'
              ? 'bg-[#FFFFFF] text-[#141413] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              : 'text-[#6C6961] hover:text-[#141413]'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          <span>Glyph Matrix</span>
          {tracedCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#D9381E]/12 text-[#D9381E] font-mono text-[10px]">
              {tracedCount}
            </span>
          )}
        </button>
      </nav>

      {/* Right Status + Export */}
      <div className="flex items-center gap-3 shrink-0">
        {stats && (
          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded border border-[#E2DED4] bg-[#FAF9F6] font-mono text-[11px] text-[#55524B]">
            {stats.validOpenType ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 text-[#D9381E] shrink-0" />
            )}
            <span>
              {isCompiling ? 'Compiling…' : `TTF · ${stats.glyphCount} glyphs · ${kb} KB`}
            </span>
          </div>
        )}

        <button
          onClick={onExportTtf}
          disabled={!stats?.validOpenType}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[#141413] hover:bg-[#D9381E] disabled:opacity-40 text-[#FFFFFF] text-xs font-medium tracking-wide transition-colors cursor-pointer shadow-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download .ttf</span>
        </button>
      </div>
    </header>
  );
};
