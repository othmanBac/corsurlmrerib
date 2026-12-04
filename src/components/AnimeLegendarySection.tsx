import React from 'react';
import { Archive, Download, Heart, Monitor, Star } from 'lucide-react';
import { ANIME_LEGENDARY_CHARACTERS, CursorDesign } from '../data/cursors';
import {
  downloadCollectionZip,
  downloadFullCursorPackZip,
  getLiveCssCursorValue,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface AnimeLegendarySectionProps {
  cursors: CursorDesign[];
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onSelectCursor: (cursor: CursorDesign) => void;
  onDownloadNotify: (msg: string) => void;
}

export const AnimeLegendarySection: React.FC<AnimeLegendarySectionProps> = ({
  cursors,
  favorites,
  onToggleFavorite,
  onSelectCursor,
  onDownloadNotify,
}) => {
  const animeLegendaryPacks = ANIME_LEGENDARY_CHARACTERS.map((charName) =>
    cursors.find((c) => c.animeLegendaryCharacter === charName)
  ).filter((c): c is CursorDesign => Boolean(c));

  return (
    <section
      id="anime-legendary"
      className="relative border-b border-zinc-800/80 bg-[#08080C] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-purple-400">
              قسم الشخصيات الأسطورية · Anime Legendary
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
              أقوى 12 شخصية أنمي بحزم مؤشرات كاملة (15 حالة)
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              كل شخصية تضم حزمة كاملة من 15 حالة مؤشر مستوحاة من أسلوب قتالها وألوانها وطاقتها الخاصة
              جاهزة للتحميل الفوري بصيغ .cur و .ani و .zip.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void downloadCollectionZip('anime-legendary-12-pack', animeLegendaryPacks);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-purple-500/50 bg-purple-950/30 px-4 py-2.5 text-xs font-semibold text-purple-100 hover:bg-purple-900/40 transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
          >
            <Archive className="h-4 w-4 text-purple-400" />
            <span>تحميل جميع شخصيات الأنمي الـ 12 (.zip)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {animeLegendaryPacks.map((pack) => {
            const isFav = favorites.has(pack.id);
            const liveCss = getLiveCssCursorValue(pack, 'normal');

            return (
              <article
                key={pack.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111118] hover:border-purple-500/60 hover:-translate-y-0.5 transition-all duration-150"
              >
                {/* Live Hover Preview Stage */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectCursor(pack)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCursor(pack);
                    }
                  }}
                  style={{ cursor: liveCss }}
                  className="relative flex h-44 w-full items-center justify-center border-b border-zinc-800/80 cursor-checker-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-20 group-hover:opacity-40 transition-opacity"
                    style={{
                      background: `radial-gradient(circle at center, ${
                        pack.visual.auraHex ?? pack.visual.accentHex
                      }40 0%, transparent 65%)`,
                    }}
                  />
                  <div className="relative transition-transform duration-200 group-hover:scale-105">
                    <CursorCanvasPreview cursor={pack} size={102} animate />
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(pack.id);
                    }}
                    aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                    className="absolute top-3 left-3 rounded-md bg-black/50 p-1.5 text-zinc-400 hover:text-red-400 transition-colors"
                  >
                    <Heart
                      className={`h-4 w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`}
                    />
                  </button>

                  <span
                    dir="ltr"
                    className="pointer-events-none absolute top-3 right-3 font-mono-tech text-[11px] font-semibold text-zinc-300"
                  >
                    {pack.animeLegendaryCharacter}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>{pack.franchise}</span>
                      <span className="inline-flex items-center gap-1 font-mono-tech text-amber-400 tabular-nums">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {pack.rating.toFixed(1)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectCursor(pack)}
                      className="mt-1.5 block w-full text-right"
                    >
                      <h3 className="text-sm font-semibold text-white group-hover:text-purple-300 transition-colors truncate">
                        {pack.nameAr}
                      </h3>
                    </button>

                    {pack.characterPowerAr && (
                      <p className="mt-1.5 text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                        {pack.characterPowerAr}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 pt-3 border-t border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        void startUseThisCursorFlow({ cursor: pack });
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span dir="ltr">USE THIS CURSOR</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void downloadFullCursorPackZip(pack);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>حزمة .zip</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectCursor(pack)}
                        className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-purple-500 transition-colors whitespace-nowrap"
                      >
                        15 حالة
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
