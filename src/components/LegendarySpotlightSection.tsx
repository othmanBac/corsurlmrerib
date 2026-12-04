import React, { useState } from 'react';
import { Archive, Crosshair, Download, Monitor, Play, Square, Star } from 'lucide-react';
import { CursorDesign, CursorStateKind, STATE_LABELS } from '../data/cursors';
import {
  downloadFullCursorPackZip,
  getLiveCssCursorValue,
  triggerCursorDownload,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import whipSpotlightImg from '../assets/images/whip_cursor_spotlight_1796404558973.jpg';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface LegendarySpotlightSectionProps {
  whipCursor: CursorDesign;
  weeklyLegendary: CursorDesign;
  onOpenDetail: (cursor: CursorDesign) => void;
  onOpenWhipArena: () => void;
  onDownloadNotify: (msg: string) => void;
}

export const LegendarySpotlightSection: React.FC<LegendarySpotlightSectionProps> = ({
  whipCursor,
  weeklyLegendary,
  onOpenDetail,
  onOpenWhipArena,
  onDownloadNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'whip' | 'weekly'>('whip');
  const [activeState, setActiveState] = useState<CursorStateKind>('normal');
  const [surfaceTone, setSurfaceTone] = useState<'dark' | 'light'>('dark');
  const [showHotspot, setShowHotspot] = useState(true);
  const [animateOn, setAnimateOn] = useState(true);
  const [photoFailed, setPhotoFailed] = useState(false);

  const currentCursor = activeTab === 'whip' ? whipCursor : weeklyLegendary;
  const liveCss = getLiveCssCursorValue(currentCursor, activeState);

  return (
    <section
      id="exclusive-whip"
      className="border-b border-zinc-800/80 bg-[#0A0A0F] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-red-500">
              أسطورة الأسبوع والإصدار الحصري · Legendary of the Week
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
              {currentCursor.nameAr} —{' '}
              <span dir="ltr" className="text-zinc-300">
                {currentCursor.nameEn}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121218] p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setActiveTab('whip');
                setActiveState('normal');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'whip'
                  ? 'bg-red-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              السوط الجلدي الحصري
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('weekly');
                setActiveState('normal');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'weekly'
                  ? 'bg-purple-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              أسطورة الأسبوع: {weeklyLegendary.animeLegendaryCharacter ?? weeklyLegendary.nameAr}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Craft & Visual Story Card */}
          <div className="lg:col-span-5 flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111118]">
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
              {activeTab === 'whip' && !photoFailed ? (
                <img
                  src={whipSpotlightImg}
                  alt="سوط جلد طويل مضفور باللون البني الداكن مع مقبض جلدي مخيط"
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1C1030] via-[#101018] to-red-950/30 p-8">
                  <CursorCanvasPreview cursor={currentCursor} size={160} animate />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#111118] via-transparent to-transparent" />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-3 text-xs text-zinc-400 mb-2">
                  <span>{currentCursor.categoryLabelAr}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-400 font-mono-tech tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {currentCursor.rating.toFixed(2)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech tabular-nums">
                    {currentCursor.downloadsCount.toLocaleString('en-US')} تحميل
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-zinc-300">
                  {currentCursor.descriptionAr}
                </p>
                {currentCursor.characterPowerAr && (
                  <p className="mt-2.5 text-xs text-purple-300">{currentCursor.characterPowerAr}</p>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenWhipArena}
                    className="rounded-md bg-red-600/20 border border-red-500/50 px-3 py-1.5 font-semibold text-red-200 hover:bg-red-600/35 transition-colors"
                  >
                    تجربة الفيزياء في WHIP ARENA
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(currentCursor)}
                    className="font-medium text-sky-400 hover:text-sky-300 underline underline-offset-4"
                  >
                    التفاصيل الكاملة
                  </button>
                </div>
                <span className="font-mono-tech text-zinc-400 tabular-nums" dir="ltr">
                  32px · 48px · 64px
                </span>
              </div>
            </div>
          </div>

          {/* 15-State Interactive Test & Download Stage */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#111118] p-6">
            {/* Top Controls: 15 States + Surface + Options */}
            <div className="flex flex-col gap-3 border-b border-zinc-800 pb-4">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-900 p-1">
                {STATE_LABELS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveState(st.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeState === st.id
                        ? 'bg-red-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {st.labelAr}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSurfaceTone((s) => (s === 'dark' ? 'light' : 'dark'))}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  {surfaceTone === 'dark' ? 'خلفية فاتحة' : 'خلفية داكنة'}
                </button>
                <button
                  type="button"
                  onClick={() => setAnimateOn((v) => !v)}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white"
                  title="تشغيل/إيقاف الحركة"
                >
                  {animateOn ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHotspot((v) => !v)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs ${
                    showHotspot
                      ? 'border-red-500/60 bg-red-600/15 text-red-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                  }`}
                  title="نقطة النقر Hotspot"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Canvas Stage */}
            <div
              className={`my-5 flex flex-col items-center justify-center rounded-lg border border-zinc-800/80 py-9 px-6 transition-colors ${
                surfaceTone === 'dark' ? 'cursor-checker-dark' : 'cursor-checker-light'
              }`}
              style={{ cursor: liveCss }}
            >
              <CursorCanvasPreview
                cursor={currentCursor}
                size={156}
                animate={animateOn}
                showHotspot={showHotspot}
                stateKind={activeState}
              />
              <p
                className={`mt-4 text-xs font-medium ${
                  surfaceTone === 'dark' ? 'text-zinc-400' : 'text-zinc-700'
                }`}
              >
                اختبر حالة «{STATE_LABELS.find((s) => s.id === activeState)?.labelAr}» بتحريك الفأرة هنا
              </p>
            </div>

            {/* Activation & Download Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void startUseThisCursorFlow({ cursor: currentCursor });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-3 text-xs font-bold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Monitor className="h-4 w-4" />
                <span dir="ltr">USE THIS CURSOR</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void triggerCursorDownload(currentCursor, 'cur', activeState);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3.5 py-3 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>تحميل (.cur)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void triggerCursorDownload(
                    currentCursor,
                    'ani',
                    activeState === 'normal' ? 'normal' : 'loading'
                  );
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-3 text-xs font-semibold text-zinc-100 hover:border-sky-500 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4 text-sky-400" />
                <span>متحرك (.ani)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void downloadFullCursorPackZip(currentCursor);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-purple-500/50 bg-purple-950/30 px-3.5 py-3 text-xs font-semibold text-purple-100 hover:bg-purple-900/40 transition-colors whitespace-nowrap"
              >
                <Archive className="h-4 w-4 text-purple-400" />
                <span>الحزمة (.zip)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
