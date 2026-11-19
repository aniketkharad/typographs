import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, RotateCcw, Sparkles, X } from 'lucide-react';
import type { SketchMode } from '../types/typography';

interface SketchPadModalProps {
  isOpen: boolean;
  mode: SketchMode;
  seedChar: string;
  onClose: () => void;
  onConfirm: (dataUrl: string, label: string) => void;
}

type NibType = 'round' | 'calligraphy' | 'flat';

export const SketchPadModal: React.FC<SketchPadModalProps> = ({
  isOpen,
  mode,
  seedChar,
  onClose,
  onConfirm,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [nib, setNib] = useState<NibType>('calligraphy');
  const [brushSize, setBrushSize] = useState(34);
  const [nibAngle, setNibAngle] = useState(32);
  const [isEraser, setIsEraser] = useState(false);

  const canvasW = mode === 'sheet' ? 880 : 520;
  const canvasH = mode === 'sheet' ? 420 : 460;

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
  };

  useEffect(() => {
    if (isOpen) {
      setTimeout(clearCanvas, 10);
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const stampNib = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = isEraser ? '#FFFFFF' : '#141413';

    if (nib === 'round' || isEraser) {
      ctx.beginPath();
      ctx.arc(0, 0, brushSize * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (nib === 'calligraphy') {
      ctx.rotate((-nibAngle * Math.PI) / 180);
      ctx.beginPath();
      ctx.ellipse(0, 0, brushSize * 0.56, Math.max(3, brushSize * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.rotate((-nibAngle * Math.PI) / 180);
      ctx.fillRect(-brushSize * 0.55, -brushSize * 0.12, brushSize * 1.1, brushSize * 0.24);
    }
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = getPos(e);
    isDrawingRef.current = true;
    lastPtRef.current = pos;
    const ctx = canvasRef.current!.getContext('2d')!;
    stampNib(ctx, pos.x, pos.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const pos = getPos(e);
    const prev = lastPtRef.current;
    const ctx = canvasRef.current!.getContext('2d')!;
    const dist = Math.hypot(pos.x - prev.x, pos.y - prev.y);
    const steps = Math.max(1, Math.ceil(dist / 2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      stampNib(ctx, prev.x + (pos.x - prev.x) * t, prev.y + (pos.y - prev.y) * t);
    }
    lastPtRef.current = pos;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleUseSketch = () => {
    const c = canvasRef.current;
    if (!c) return;
    const url = c.toDataURL('image/png');
    onConfirm(
      url,
      mode === 'single' ? `Hand-Drawn "${seedChar}"` : 'Hand-Drawn Sheet'
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141413]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FFFFFF] border border-[#DCD8CE] rounded-[8px] shadow-2xl max-w-[940px] w-full overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[#E2DED4] flex items-center justify-between bg-[#FAF9F6]">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-[#D9381E]" />
            <h2 className="text-sm font-semibold text-[#141413]">
              {mode === 'single'
                ? `Sketch Seed Letter "${seedChar}"`
                : 'Sketch Multiple Letters (Left to Right)'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[#EAE6DC] text-[#6C6961] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawing Toolbar */}
        <div className="px-4 py-2.5 border-b border-[#E2DED4] flex flex-wrap items-center gap-4 text-xs bg-[#FFFFFF]">
          <div className="flex items-center gap-1 bg-[#F3F0E9] p-0.5 rounded border border-[#E2DED4]">
            {(['calligraphy', 'round', 'flat'] as NibType[]).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setNib(t);
                  setIsEraser(false);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize cursor-pointer ${
                  !isEraser && nib === t
                    ? 'bg-[#141413] text-[#FFFFFF]'
                    : 'text-[#6C6961] hover:text-[#141413]'
                }`}
              >
                {t} nib
              </button>
            ))}
            <button
              onClick={() => setIsEraser(!isEraser)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                isEraser
                  ? 'bg-[#D9381E] text-[#FFFFFF]'
                  : 'text-[#6C6961] hover:text-[#141413]'
              }`}
            >
              <Eraser className="w-3 h-3" />
              Eraser
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[#6C6961]">Size {brushSize}px</span>
            <input
              type="range"
              min={8}
              max={64}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="foundry-slider w-24"
            />
          </div>

          {nib !== 'round' && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[#6C6961]">Angle {nibAngle}°</span>
              <input
                type="range"
                min={0}
                max={80}
                value={nibAngle}
                onChange={(e) => setNibAngle(Number(e.target.value))}
                className="foundry-slider w-24"
              />
            </div>
          )}

          <button
            onClick={clearCanvas}
            className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCD8CE] hover:bg-[#F5F3EE] text-[#141413] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Clear
          </button>
        </div>

        {/* Canvas Area */}
        <div className="p-5 bg-[#F5F3EE] flex justify-center">
          <div className="relative rounded border border-[#D4CFC3] shadow-inner bg-white overflow-hidden">
            {/* Non-exported visual guide overlay */}
            <div className="pointer-events-none absolute inset-0">
              <div
                className="absolute left-0 right-0 border-t border-dashed border-[#D9381E]/35"
                style={{ top: '18%' }}
              >
                <span className="text-[9px] font-mono text-[#D9381E]/60 px-1.5">CAP HEIGHT</span>
              </div>
              <div
                className="absolute left-0 right-0 border-t border-dashed border-[#3B82F6]/30"
                style={{ top: '42%' }}
              >
                <span className="text-[9px] font-mono text-[#3B82F6]/60 px-1.5">X-HEIGHT</span>
              </div>
              <div
                className="absolute left-0 right-0 border-t border-[#D9381E]/55"
                style={{ top: '80%' }}
              >
                <span className="text-[9px] font-mono text-[#D9381E]/75 px-1.5">BASELINE</span>
              </div>
            </div>

            <canvas
              ref={canvasRef}
              width={canvasW}
              height={canvasH}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="block touch-none cursor-crosshair max-w-full h-auto"
              style={{ maxHeight: '55vh' }}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#E2DED4] bg-[#FAF9F6] flex items-center justify-between">
          <span className="text-[11px] text-[#6C6961]">
            Tip: Broad calligraphy nib naturally imparts stroke contrast & pen angle DNA.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded text-xs text-[#6C6961] hover:text-[#141413] cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleUseSketch}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-[4px] bg-[#D9381E] hover:bg-[#B82C15] text-white text-xs font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Analyze & Build Typeface
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
