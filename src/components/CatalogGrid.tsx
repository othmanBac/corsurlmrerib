import React, { useMemo, useState } from 'react';
import { Archive, Search, X } from 'lucide-react';
import {
  CATEGORY_DEFINITIONS,
  CursorCategory,
  CursorDesign,
} from '../data/cursors';
import { downloadCollectionZip } from '../utils/cursorBrowserPreview';
import { CursorCard } from './CursorCard';

interface CatalogGridProps {
  cursors: CursorDesign[];
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onSelectCursor: (cursor: CursorDesign) => void;
  onDownloadComplete: (cursor: CursorDesign, label: string) => void;
  onBundleNotify: (msg: string) => void;
}

type SortMode = 'popular' | 'newest' | 'rating';

export const CatalogGrid: React.FC<CatalogGridProps> = ({
  cursors,
  favorites,
  onToggleFavorite,
  onSelectCursor,
  onDownloadComplete,
  onBundleNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CursorCategory | 'all'>('all');
  const [activeFranchise, setActiveFranchise] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'cur' | 'ani'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('popular');

  const activeCategoryDef = useMemo(
    () => CATEGORY_DEFINITIONS.find((c) => c.id === activeCategory),
    [activeCategory]
  );

  const filteredCursors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cursors.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (activeFranchise !== 'all' && item.franchise !== activeFranchise) return false;
      if (formatFilter === 'cur' && item.format === 'ani') return false;
      if (formatFilter === 'ani' && item.format === 'cur') return false;
      if (!q) return true;
      return (
        item.nameAr.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.categoryLabelAr.toLowerCase().includes(q) ||
        item.categoryLabelEn.toLowerCase().includes(q) ||
        (item.franchise ?? '').toLowerCase().includes(q) ||
        (item.animeLegendaryCharacter ?? '').toLowerCase().includes(q) ||
        item.descriptionAr.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'popular') return b.downloadsCount - a.downloadsCount;
      if (sortMode === 'rating') return b.rating - a.rating;
      return b.releaseOrder - a.releaseOrder;
    });
  }, [cursors, searchQuery, activeCategory, activeFranchise, formatFilter, sortMode]);

  const handleCategoryChange = (cat: CursorCategory | 'all') => {
    setActiveCategory(cat);
    setActiveFranchise('all');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
    setActiveFranchise('all');
    setFormatFilter('all');
  };

  return (
    <section id="catalog" className="border-b border-zinc-800/80 bg-[#07070A] py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-sky-400">المكتبة الشاملة · 10 تصنيفات</p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
              تصفح جميع حزم المؤشرات المخصصة
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              كل تصميم يأتي مع ملف .cur أو .ani بالإضافة إلى حزمة ZIP كاملة تضم الحالات الـ 15 لنظام ويندوز.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {filteredCursors.length > 0 && filteredCursors.length <= 24 && (
              <button
                type="button"
                onClick={() => {
                  const bundleName =
                    activeFranchise !== 'all'
                      ? activeFranchise.toLowerCase().replace(/\s+/g, '-')
                      : activeCategory;
                  downloadCollectionZip(bundleName, filteredCursors);
                  onBundleNotify(
                    `تم تجميع وتحميل ${filteredCursors.length} حزمة في ملف .zip واحد`
                  );
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-purple-500/40 bg-purple-950/25 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-900/40 transition-colors whitespace-nowrap shrink-0"
              >
                <Archive className="h-3.5 w-3.5 text-purple-400" />
                <span>تحميل المجموعة المعروضة (.zip)</span>
              </button>
            )}
            <div className="font-mono-tech text-xs text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
              {filteredCursors.length} من أصل {cursors.length} حزمة
            </div>
          </div>
        </div>

        {/* Search + Format + Sort Row */}
        <div className="flex flex-col lg:flex-row gap-3 mb-5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم أو الأنمي أو اللعبة... (Gojo, Valorant, Elden Ring, Whip, 3D)"
              aria-label="البحث عن مؤشر ماوس"
              className="w-full rounded-lg border border-zinc-800 bg-[#111118] pr-10 pl-10 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111118] p-1">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'cur', label: '.cur' },
                { id: 'ani', label: '.ani متحرك' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setFormatFilter(fmt.id as 'all' | 'cur' | 'ani')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    formatFilter === fmt.id
                      ? 'bg-red-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="ترتيب المؤشرات"
              className="rounded-lg border border-zinc-800 bg-[#111118] px-3.5 py-2 text-xs font-medium text-zinc-200 focus:border-red-500 focus:outline-none"
            >
              <option value="popular">الأكثر تحميلاً</option>
              <option value="newest">الأحدث إضافة</option>
              <option value="rating">الأعلى تقييماً</option>
            </select>
          </div>
        </div>

        {/* 10 Categories Tab Bar */}
        <div
          role="tablist"
          aria-label="تصنيفات مؤشرات الماوس"
          className="mb-4 flex items-center gap-2 overflow-x-auto pb-2"
        >
          {CATEGORY_DEFINITIONS.map((cat) => {
            const isActive = activeCategory === cat.id;
            const count =
              cat.id === 'all'
                ? cursors.length
                : cursors.filter((c) => c.category === cat.id).length;

            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleCategoryChange(cat.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-red-500 bg-red-600/15 text-white'
                    : 'border-zinc-800 bg-[#111118] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <span>{cat.labelAr}</span>
                <span className="font-mono-tech text-[11px] text-zinc-500 tabular-nums" dir="ltr">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sub-Franchise Filter Row (for Anime & Gaming) */}
        {activeCategoryDef?.subTags && activeCategoryDef.subTags.length > 0 && (
          <div className="mb-7 flex items-center gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setActiveFranchise('all')}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeFranchise === 'all'
                  ? 'border-purple-500 bg-purple-600/20 text-purple-200'
                  : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              كل السلاسل
            </button>
            {activeCategoryDef.subTags.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setActiveFranchise(sub)}
                dir="ltr"
                className={`rounded-md border px-3 py-1.5 font-mono-tech text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeFranchise === sub
                    ? 'border-sky-500 bg-sky-600/20 text-sky-200'
                    : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        {/* Product Grid */}
        {filteredCursors.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-4">
            {filteredCursors.map((cursor) => (
              <CursorCard
                key={cursor.id}
                cursor={cursor}
                isFavorite={favorites.has(cursor.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectCursor}
                onDownloadComplete={onDownloadComplete}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-zinc-800 bg-[#111118] py-14 px-6 text-center">
            <p className="text-base font-semibold text-white">
              لم يتم العثور على مؤشرات مطابقة لبحثك
            </p>
            <p className="mt-1.5 text-sm text-zinc-400">
              جرّب تغيير الفلاتر أو اطلب تصميم المؤشر الذي تريده من نافذة «طلب تصميم».
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex items-center justify-center rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
            >
              إعادة تعيين الفلاتر
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
