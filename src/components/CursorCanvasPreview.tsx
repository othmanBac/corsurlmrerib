import React, { useEffect, useRef } from 'react';
import { CursorDesign, CursorStateKind, CursorVisualStyleId } from '../data/cursors';
import { getStateHotspot } from '../utils/cursorBrowserPreview';
import { renderCursorFrame } from '../utils/cursorRasterizer';

interface CursorCanvasPreviewProps {
  cursor: CursorDesign;
  size?: number;
  animate?: boolean;
  showHotspot?: boolean;
  stateKind?: CursorStateKind;
  styleId?: CursorVisualStyleId;
  className?: string;
}

export const CursorCanvasPreview: React.FC<CursorCanvasPreviewProps> = ({
  cursor,
  size = 112,
  animate = true,
  showHotspot = false,
  stateKind = 'normal',
  styleId,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderSize = Math.round(size * dpr);
    canvas.width = renderSize;
    canvas.height = renderSize;

    if (cursor.customDataUrl && stateKind === 'normal' && (!styleId || styleId === 'original')) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, renderSize, renderSize);
        ctx.drawImage(img, 0, 0, renderSize, renderSize);
      };
      img.src = cursor.customDataUrl;
      return;
    }

    const isAnimated =
      animate &&
      (stateKind === 'loading' ||
        stateKind === 'working' ||
        cursor.format === 'ani' ||
        cursor.format === 'both' ||
        cursor.visual.motif !== 'none' ||
        Boolean(styleId && styleId !== 'original'));
    const totalFrames = isAnimated ? (cursor.frameCount ?? 10) : 1;
    const fps = Math.max(12, cursor.fps ?? 16);

    const offscreens: ImageData[] = [];
    for (let f = 0; f < totalFrames; f++) {
      const rgba = renderCursorFrame(cursor, renderSize, f, totalFrames, stateKind, styleId);
      offscreens.push(new ImageData(new Uint8ClampedArray(rgba), renderSize, renderSize));
    }

    let frameIdx = 0;
    ctx.putImageData(offscreens[0], 0, 0);

    if (!isAnimated) return;

    const intervalMs = Math.round(1000 / fps);
    const timer = window.setInterval(() => {
      frameIdx = (frameIdx + 1) % totalFrames;
      ctx.putImageData(offscreens[frameIdx], 0, 0);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [cursor, size, animate, stateKind, styleId]);

  const hs = getStateHotspot(cursor, stateKind);
  const hxPct = (hs.x / 64) * 100;
  const hyPct = (hs.y / 64) * 100;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block"
        aria-label={`معاينة مؤشر ${cursor.nameAr} (${stateKind})`}
      />
      {showHotspot && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${hxPct}%`, top: `${hyPct}%` }}
          title={`Hotspot: (${hs.x}, ${hs.y})`}
        >
          <span className="block h-5 w-px bg-red-500/80 mx-auto" />
          <span className="block w-5 h-px bg-red-500/80 -mt-2.5" />
          <span className="block h-2 w-2 rounded-full border border-red-400 bg-red-500/40 mx-auto -mt-1" />
        </div>
      )}
    </div>
  );
};
