import React, { useMemo, useState } from 'react';
import { Archive, Flame, Heart, Monitor, Sparkles, Star } from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import {
  downloadCollectionZip,
  getLiveCssCursorValue,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface DiscoveryShelvesProps {
  cursors: CursorDesign[];
  favorites: Set<string>;
  onSelectCursor: (cursor: CursorDesign) => void;
  onToggleFavorite: (id: string) => void;
  onDownloadNotify: (msg: string) => void;
}

export const DiscoveryShelves: React.FC<DiscoveryShelvesProps> = ({
  cursors,
  favorites,
  onSelectCursor,
  onToggleFavorite,
  onDownloadNotify,
}) => {
  const [shelfTab, setShelfTab] = useState<'popular' | 'new' | 'favorites'>('popular');

  const items = useMemo(() => {
    if (shelfTab === 'popular') {
      return [...cursors].sort((a, b) => b.downloadsCount - a.downloadsCount).slice(0, 6);
    }
    if (shelfTab === 'new') {
      return [...cursors].sort((a, b) => b.releaseOrder - a.releaseOrder).slice(0, 6);
    }
    return cursors.filter((c) => favorites.has(c.id));
  }, [cursors, shelfTab, favorites]);

  return (
    <section className="border-b border-zinc-800/80 bg-[#0A0A0F] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121218] p-1 self-start">
            <button
              type="button"
              onClick={() => setShelfTab('popular')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                shelfTab === 'popular'
                  ? 'bg-red-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>الأكثر تحميلاً</span>
            </button>

            <button
              type="button"
              onClick={() => setShelfTab('new')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                shelfTab === 'new'
                  ? 'bg-sky-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>أحدث الإضافات</span>
            </button>

            <button
              type="button"
              onClick={() => setShelfTab('favorites')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                shelfTab === 'favorites'
                  ? 'bg-purple-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Heart className="h-3.5 w-3.5" />
              <span>المفضلة ({favorites.size})</span>
            </button>
          </div>

          {shelfTab === 'favorites' && items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void downloadCollectionZip('my-favorite-cursors', items);
              }}
              className="inline-flex items-center gap-2 rounded-md border border-purple-500/50 bg-purple-950/30 px-4 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-900/40 transition-colors self-start sm:self-auto whitespace-nowrap"
            >
              <Archive className="h-3.5 w-3.5 text-purple-400" />
              <span>تحميل كل المفضلة (.zip)</span>
            </button>
          )}
        </div>

        {items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const isFav = favorites.has(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectCursor(item)}
                  style={{ cursor: getLiveCssCursorValue(item, 'normal') }}
                  className="flex items-center gap-4 rounded-xl border border-zinc-800/90 bg-[#121218] p-3.5 hover:border-zinc-600 transition-colors"
                >
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-zinc-800 cursor-checker-dark">
                    <CursorCanvasPreview cursor={item} size={48} animate />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-400 truncate">
                        {item.categoryLabelAr}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-amber-400 tabular-nums shrink-0">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {item.rating.toFixed(1)}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-white truncate mt-0.5">
                      {item.nameAr}
                    </div>
                    <div className="font-mono-tech text-[11px] text-zinc-500 tabular-nums mt-0.5">
                      {item.downloadsCount.toLocaleString('en-US')} تحميل
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void startUseThisCursorFlow({ cursor: item });
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                    >
                      <Monitor className="h-3 w-3" />
                      <span dir="ltr">USE THIS CURSOR</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      aria-label="تبديل المفضلة"
                      className="p-1.5 text-zinc-400 hover:text-red-400 shrink-0"
                    >
                      <Heart className={`h-4 w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-[#111118] py-10 px-6 text-center text-sm text-zinc-400">
            قائمة المفضلة فارغة حالياً — اضغط على أيقونة القلب في أي مؤشر لحفظه هنا وتحميله لاحقاً دفعة واحدة.
          </div>
        )}
      </div>
    </section>
  );
};
