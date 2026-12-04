import React, { useState } from 'react';
import {
  Archive,
  ArrowRight,
  Crosshair,
  Download,
  FileCode2,
  Heart,
  Monitor,
  MousePointer2,
  Palette,
  Play,
  Square,
  Star,
} from 'lucide-react';
import {
  CursorDesign,
  CursorStateKind,
  CursorVisualStyleId,
  STATE_LABELS,
  VISUAL_STYLES,
} from '../data/cursors';
import {
  downloadFullCursorPackZip,
  downloadWindowsInstallerBundle,
  getLiveCssCursorValue,
  getStateHotspot,
  triggerCursorDownload,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface CursorDetailViewProps {
  cursor: CursorDesign;
  relatedCursors: CursorDesign[];
  isFavorite: boolean;
  userRating: number | null;
  onToggleFavorite: (id: string) => void;
  onRateCursor: (id: string, stars: number) => void;
  onBack: () => void;
  onSelectCursor: (cursor: CursorDesign) => void;
  onToggleSiteCursor: (cursor: CursorDesign, styleId?: CursorVisualStyleId) => void;
  activeSiteCursorId: string | null;
  onGoToInstallGuide: () => void;
  onOpenWhipArena?: () => void;
  onDownloadComplete: (cursor: CursorDesign, label: string) => void;
}

export const CursorDetailView: React.FC<CursorDetailViewProps> = ({
  cursor,
  relatedCursors,
  isFavorite,
  userRating,
  onToggleFavorite,
  onRateCursor,
  onBack,
  onSelectCursor,
  onToggleSiteCursor,
  activeSiteCursorId,
  onGoToInstallGuide,
  onOpenWhipArena,
  onDownloadComplete,
}) => {
  const [selectedState, setSelectedState] = useState<CursorStateKind>('normal');
  const [selectedStyle, setSelectedStyle] = useState<CursorVisualStyleId>('original');
  const [bgMode, setBgMode] = useState<'checker-dark' | 'solid-dark' | 'checker-light'>(
    'checker-dark'
  );
  const [previewSize, setPreviewSize] = useState<number>(184);
  const [showHotspot, setShowHotspot] = useState(true);
  const [animatePreview, setAnimatePreview] = useState(true);
  const [hoverStar, setHoverStar] = useState<number>(0);

  const selectedCss = getLiveCssCursorValue(cursor, selectedState, 48, selectedStyle);
  const selectedHotspot = getStateHotspot(cursor, selectedState);
  const selectedStateMeta = STATE_LABELS.find((s) => s.id === selectedState) ?? STATE_LABELS[0];

  const isActiveSite = activeSiteCursorId === cursor.id;
  const hasAni =
    cursor.format === 'ani' ||
    cursor.format === 'both' ||
    selectedState === 'loading' ||
    selectedState === 'working' ||
    selectedStyle !== 'original';

  return (
    <div className="min-h-[85vh] bg-[#07070A] py-10 lg:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top Breadcrumb */}
        <div className="mb-8 flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors"
          >
            <ArrowRight className="h-4 w-4 text-red-500" />
            <span>العودة إلى المكتبة</span>
          </button>

          <div className="text-xs text-zinc-500 font-mono-tech" dir="ltr">
            {cursor.categoryLabelEn}
            {cursor.franchise ? ` / ${cursor.franchise}` : ''} / {cursor.slug}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left/Start: 15-State Inspection Stage & 9-Style Preview (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Stage Card */}
            <div className="rounded-xl border border-zinc-800 bg-[#111118] p-5">
              {/* Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
                <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-1">
                  {[
                    { id: 'checker-dark', label: 'شبكة داكنة' },
                    { id: 'solid-dark', label: 'أسود صلب' },
                    { id: 'checker-light', label: 'خلفية فاتحة' },
                  ].map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() =>
                        setBgMode(bg.id as 'checker-dark' | 'solid-dark' | 'checker-light')
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        bgMode === bg.id
                          ? 'bg-zinc-700 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHotspot((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showHotspot
                        ? 'border-red-500/60 bg-red-600/15 text-red-300'
                        : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>Hotspot</span>
                  </button>

                  {hasAni && (
                    <button
                      type="button"
                      onClick={() => setAnimatePreview((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        animatePreview
                          ? 'border-purple-500/60 bg-purple-600/15 text-purple-200'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      {animatePreview ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      <span>{animatePreview ? 'إيقاف الحركة' : 'تشغيل الحركة'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 9 Visual Styles Switcher */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                  <Palette className="h-3.5 w-3.5 text-purple-400" />
                  <span>الأسلوب البصري (9 أنماط + الأصلي):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VISUAL_STYLES.map((vs) => (
                    <button
                      key={vs.id}
                      type="button"
                      onClick={() => setSelectedStyle(vs.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        selectedStyle === vs.id
                          ? 'border-purple-400 bg-purple-600/20 text-white'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-sm shrink-0"
                        style={{ backgroundColor: vs.badgeColor }}
                      />
                      <span>{vs.labelAr}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* All 15 Windows States Selector Grid */}
              <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-2">
                {STATE_LABELS.map((st) => {
                  const isSel = selectedState === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedState(st.id)}
                      className={`flex flex-col items-center gap-1 rounded-lg border p-2 transition-colors ${
                        isSel
                          ? 'border-red-500 bg-red-600/12 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <CursorCanvasPreview
                        cursor={cursor}
                        size={36}
                        animate={animatePreview}
                        stateKind={st.id}
                        styleId={selectedStyle}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {st.labelAr}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Zoomed Canvas Stage */}
              <div
                style={{ cursor: selectedCss }}
                className={`mt-4 flex min-h-[290px] flex-col items-center justify-center rounded-lg border border-zinc-800/80 p-8 transition-colors select-none ${
                  bgMode === 'checker-dark'
                    ? 'cursor-checker-dark'
                    : bgMode === 'checker-light'
                    ? 'cursor-checker-light'
                    : 'bg-[#09090B]'
                }`}
              >
                <CursorCanvasPreview
                  cursor={cursor}
                  size={previewSize}
                  animate={animatePreview}
                  showHotspot={showHotspot}
                  stateKind={selectedState}
                  styleId={selectedStyle}
                />
                <p
                  className={`mt-5 text-xs ${
                    bgMode === 'checker-light' ? 'text-zinc-700' : 'text-zinc-400'
                  }`}
                >
                  حالة {selectedStateMeta.labelAr} ({selectedStateMeta.windowsRole}) — حرّك الفأرة هنا
                  لتجربتها مباشرة
                </p>
              </div>

              {/* Scale Bar */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-1 text-xs text-zinc-400">
                <div className="flex items-center gap-2">
                  <span>الحجم:</span>
                  {[96, 144, 184, 224].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPreviewSize(sz)}
                      className={`font-mono-tech px-2.5 py-1 rounded border transition-colors tabular-nums ${
                        previewSize === sz
                          ? 'border-red-500 bg-red-600/15 text-white'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
                <span className="font-mono-tech tabular-nums" dir="ltr">
                  Hotspot ({selectedHotspot.x}, {selectedHotspot.y}) @ 64×64
                </span>
              </div>
            </div>

            {/* Live 15-State Interactive Hover Sandbox */}
            <div
              className="rounded-xl border border-zinc-800 bg-[#111118] p-5 space-y-4"
              style={{ cursor: getLiveCssCursorValue(cursor, 'normal', 48, selectedStyle) }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  منطقة الاختبار التفاعلي لجميع الحالات الـ 15
                </h2>
                <span className="text-xs text-zinc-400">مرّر الفأرة على كل مربع أدناه</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {STATE_LABELS.map((st) => {
                  const cssVal = getLiveCssCursorValue(cursor, st.id, 48, selectedStyle);
                  return (
                    <div
                      key={st.id}
                      style={{ cursor: cssVal }}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2.5 hover:border-purple-500/70 transition-colors"
                    >
                      <div className="text-xs font-semibold text-white truncate">
                        {st.labelAr}
                      </div>
                      <div className="font-mono-tech text-[10px] text-zinc-400 truncate mt-0.5" dir="ltr">
                        {st.windowsRole} ({st.registryKey})
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right/End: Download & Rating Module (5 cols) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-xl border border-zinc-800 bg-[#111118] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span>{cursor.categoryLabelAr}</span>
                  {cursor.franchise && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-400">{cursor.franchise}</span>
                    </>
                  )}
                </div>
                <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
                  {cursor.nameAr}
                </h1>
                <p className="mt-1 font-mono-tech text-sm text-zinc-400" dir="ltr">
                  {cursor.nameEn}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onToggleFavorite(cursor.id)}
                aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                className={`rounded-lg border p-2.5 transition-colors shrink-0 ${
                  isFavorite
                    ? 'border-red-500 bg-red-600/15 text-red-400'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white'
                }`}
              >
                <Heart className={`h-5 w-5 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-zinc-300">{cursor.descriptionAr}</p>
            {cursor.characterPowerAr && (
              <p className="text-xs text-purple-300">{cursor.characterPowerAr}</p>
            )}

            {/* Star Rating Widget */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <span className="font-mono-tech tabular-nums">{cursor.rating.toFixed(2)}</span>
                  <span className="text-xs font-normal text-zinc-400 tabular-nums">
                    ({cursor.ratingCount.toLocaleString('en-US')} تقييم)
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {userRating ? `تقييمك المسجل: ${userRating}/5` : 'قيّم هذا التصميم'}
                </div>
              </div>

              <div className="flex items-center gap-1" dir="ltr">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (hoverStar || userRating || 0) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverStar(star)}
                      onMouseLeave={() => setHoverStar(0)}
                      onClick={() => onRateCursor(cursor.id, star)}
                      aria-label={`تقييم ${star} من 5`}
                      className="p-0.5 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          active ? 'fill-amber-400 text-amber-400' : 'text-zinc-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Specs Table */}
            <div className="border-t border-b border-zinc-800 py-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">الحالة المحددة والأسلوب</span>
                <span className="font-semibold text-white">
                  {selectedStateMeta.labelAr} · {VISUAL_STYLES.find((v) => v.id === selectedStyle)?.labelAr}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">الحالات المتضمنة بالحزمة</span>
                <span className="font-mono-tech text-zinc-100 tabular-nums">
                  15/15 Windows Roles
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">الدقات المدمجة</span>
                <span className="font-mono-tech text-zinc-100 tabular-nums" dir="ltr">
                  {cursor.resolutions}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">إجمالي التحميلات</span>
                <span className="font-mono-tech text-zinc-100 tabular-nums">
                  {cursor.downloadsCount.toLocaleString('en-US')}
                </span>
              </div>
            </div>

            {/* Primary Activation & Download Actions */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  void startUseThisCursorFlow({
                    cursor,
                    styleId: selectedStyle,
                    onDownloadComplete,
                  });
                }}
                className="w-full inline-flex items-center justify-between rounded-lg bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-500 active:scale-[0.99] transition-all"
              >
                <span className="inline-flex items-center gap-2">
                  <Monitor className="h-4 w-4" />
                  <span dir="ltr">USE THIS CURSOR</span>
                </span>
                <span className="text-xs text-emerald-100 whitespace-nowrap">
                  تفعيل فعلي على Windows
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await downloadFullCursorPackZip(cursor, selectedStyle);
                  if (res.ok) onDownloadComplete(cursor, res.filename);
                }}
                className="w-full inline-flex items-center justify-between rounded-lg bg-gradient-to-r from-red-600 to-purple-600 px-4 py-3 text-sm font-semibold text-white hover:brightness-110 active:scale-[0.99] transition-all"
              >
                <span className="inline-flex items-center gap-2">
                  <Archive className="h-4 w-4" />
                  <span>تحميل الحزمة الكاملة الـ 15 حالة (.zip)</span>
                </span>
                <span className="font-mono-tech text-xs text-white/90" dir="ltr">
                  + .inf
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerCursorDownload(
                      cursor,
                      'cur',
                      selectedState,
                      selectedStyle
                    );
                    if (res.ok) onDownloadComplete(cursor, res.filename);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-semibold text-zinc-100 hover:border-red-500 transition-colors"
                >
                  <Download className="h-3.5 w-3.5 text-red-500" />
                  <span>تحميل .cur</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerCursorDownload(
                      cursor,
                      'ani',
                      selectedState === 'normal' || selectedState === 'working'
                        ? selectedState
                        : 'loading',
                      selectedStyle
                    );
                    if (res.ok) onDownloadComplete(cursor, res.filename);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-semibold text-zinc-100 hover:border-sky-500 transition-colors"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  <span>متحرك .ani</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleSiteCursor(cursor, selectedStyle)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${
                    isActiveSite
                      ? 'border-red-500 bg-red-600/15 text-red-200'
                      : 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-zinc-500'
                  }`}
                >
                  <MousePointer2 className="h-3.5 w-3.5" />
                  <span>{isActiveSite ? 'مفعّل على الموقع' : 'تجربة على الموقع'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerCursorDownload(cursor, 'inf', 'normal', selectedStyle);
                    if (res.ok) onDownloadComplete(cursor, res.filename);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/70 px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-purple-400" />
                  <span>ملف التثبيت (.inf)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const res = await downloadWindowsInstallerBundle(cursor, selectedStyle);
                  if (res.ok) onDownloadComplete(cursor, res.filename);
                }}
                className="w-full inline-flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-950/25 px-3.5 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Monitor className="h-3.5 w-3.5 text-emerald-400" />
                  <span>مثبت Windows 10/11 للـ 15 حالة + استعادة</span>
                </span>
                <span className="font-mono-tech text-[11px] text-emerald-300" dir="ltr">
                  Installer
                </span>
              </button>
            </div>

            {cursor.visual.silhouette === 'whip' && onOpenWhipArena && (
              <button
                type="button"
                onClick={onOpenWhipArena}
                className="w-full rounded-lg border border-red-500/60 bg-red-950/35 px-4 py-2.5 text-xs font-semibold text-red-100 hover:bg-red-900/50 transition-colors"
              >
                تجربة السوط بالفيزياء المتقدمة داخل WHIP ARENA
              </button>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={onGoToInstallGuide}
                className="text-xs text-zinc-400 hover:text-white underline underline-offset-4"
              >
                طريقة التثبيت على Windows 10 و Windows 11
              </button>
            </div>
          </div>
        </div>

        {/* Related Cursors */}
        {relatedCursors.length > 0 && (
          <div className="mt-16 pt-12 border-t border-zinc-800/80">
            <h2 className="font-display text-xl font-bold text-white mb-6">
              تصاميم مشابهة من نفس الفئة
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {relatedCursors.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectCursor(rel)}
                  className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-[#111118] p-4 text-right hover:border-zinc-600 transition-colors"
                >
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg cursor-checker-dark border border-zinc-800">
                    <CursorCanvasPreview cursor={rel} size={48} animate />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{rel.nameAr}</div>
                    <div className="font-mono-tech text-xs text-zinc-500 truncate mt-0.5" dir="ltr">
                      {rel.nameEn}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
