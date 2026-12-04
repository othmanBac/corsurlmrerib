import React from 'react';
import { motion } from 'motion/react';
import { Archive, ArrowUpLeft, Download, Heart, Monitor, Star } from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import {
  downloadFullCursorPackZip,
  getLiveCssCursorValue,
  triggerCursorDownload,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface CursorCardProps {
  cursor: CursorDesign;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (cursor: CursorDesign) => void;
  onDownloadComplete: (cursor: CursorDesign, label: string) => void;
}

export const CursorCard: React.FC<CursorCardProps> = ({
  cursor,
  isFavorite,
  onToggleFavorite,
  onSelect,
  onDownloadComplete,
}) => {
  const liveCss = getLiveCssCursorValue(cursor, 'normal');
  const primaryExt: 'cur' | 'ani' = cursor.format === 'ani' ? 'ani' : 'cur';
  const formatLabel =
    cursor.format === 'both'
      ? '.cur + .ani'
      : cursor.format === 'ani'
      ? '.ani متحرك'
      : '.cur ثابت';
  const sizeLabel =
    primaryExt === 'ani'
      ? `${cursor.fileSizeAniKb ?? 109} KB`
      : `${cursor.fileSizeCurKb ?? 30} KB`;

  const handleQuickDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await triggerCursorDownload(cursor, primaryExt, 'normal');
    if (res.ok) {
      onDownloadComplete(cursor, res.filename);
    }
  };

  const handleZipDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await downloadFullCursorPackZip(cursor);
    if (res.ok) {
      onDownloadComplete(cursor, res.filename);
    }
  };

  const handleUseThisCursor = (e: React.MouseEvent) => {
    e.stopPropagation();
    void startUseThisCursorFlow({
      cursor,
      onDownloadComplete,
    });
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111118] hover:border-zinc-600 hover:-translate-y-0.5 transition-all duration-150"
    >
      {/* Live Hover Cursor Preview Stage */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(cursor)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(cursor);
          }
        }}
        style={{ cursor: liveCss }}
        className="relative flex h-52 w-full items-center justify-center border-b border-zinc-800/80 cursor-checker-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-35 transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at center, ${
              cursor.visual.auraHex ?? cursor.visual.accentHex
            }38 0%, transparent 65%)`,
          }}
        />

        <div className="relative transition-transform duration-200 group-hover:scale-105">
          <CursorCanvasPreview cursor={cursor} size={112} animate />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(cursor.id);
          }}
          aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
          className="absolute top-3 left-3 rounded-md bg-black/55 p-1.5 text-zinc-400 hover:text-red-400 transition-colors"
        >
          <Heart className={`h-4 w-4 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
        </button>

        {cursor.exclusive ? (
          <span className="pointer-events-none absolute top-3 right-3 text-xs font-semibold text-red-500">
            حصري
          </span>
        ) : cursor.isNew ? (
          <span className="pointer-events-none absolute top-3 right-3 text-xs font-semibold text-sky-400">
            جديد
          </span>
        ) : null}

        <span className="pointer-events-none absolute bottom-2.5 left-3 text-[11px] text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity">
          حرّك الفأرة للتجربة
        </span>
      </div>

      {/* Metadata & Download Actions */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 truncate">
              <span>{cursor.franchise ?? cursor.categoryLabelAr}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tech" dir="ltr">
                {formatLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tech tabular-nums" dir="ltr">
                {sizeLabel}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 font-mono-tech text-amber-400 tabular-nums shrink-0">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {cursor.rating.toFixed(1)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(cursor)}
            className="mt-2 block text-right w-full group/title focus-visible:outline-none"
          >
            <h3 className="text-base font-semibold text-white group-hover/title:text-red-400 transition-colors truncate">
              {cursor.nameAr}
            </h3>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p className="font-mono-tech text-xs text-zinc-500 truncate" dir="ltr">
                {cursor.nameEn}
              </p>
              <span className="font-mono-tech text-[11px] text-zinc-500 tabular-nums shrink-0">
                {cursor.downloadsCount.toLocaleString('en-US')} تحميل
              </span>
            </div>
          </button>

          <p className="mt-2.5 text-xs leading-relaxed text-zinc-400 line-clamp-2">
            {cursor.descriptionAr}
          </p>
        </div>

        <div className="mt-5 space-y-2 pt-4 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={handleUseThisCursor}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span dir="ltr">USE THIS CURSOR</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickDownload}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تحميل {primaryExt === 'ani' ? '.ani' : '.cur'}</span>
            </button>

            <button
              type="button"
              onClick={handleZipDownload}
              title="تحميل الحزمة الكاملة (15 حالة + .inf)"
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-purple-500/40 bg-purple-950/25 px-3 py-2 text-xs font-medium text-purple-200 hover:bg-purple-900/40 transition-colors whitespace-nowrap shrink-0"
            >
              <Archive className="h-3.5 w-3.5 text-purple-400" />
              <span>ZIP</span>
            </button>

            <button
              type="button"
              onClick={() => onSelect(cursor)}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>معاينة</span>
              <ArrowUpLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
};
