import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownLeft, Archive, Monitor, MousePointer2 } from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import {
  downloadFullCursorPackZip,
  getLiveCssCursorValue,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import heroAtelierImg from '../assets/images/cursor_atelier_hero_1796404560499.jpg';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface HeroSectionProps {
  whipCursor: CursorDesign;
  featuredCursors: CursorDesign[];
  totalPacksCount: number;
  onExploreCatalog: () => void;
  onOpenWhipArena: () => void;
  onViewCursorDetails: (cursor: CursorDesign) => void;
  onToggleSiteCursor: (cursor: CursorDesign) => void;
  activeSiteCursorId: string | null;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  whipCursor,
  featuredCursors,
  totalPacksCount,
  onExploreCatalog,
  onOpenWhipArena,
  onViewCursorDetails,
  onToggleSiteCursor,
  activeSiteCursorId,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [stageCursor, setStageCursor] = useState<CursorDesign>(whipCursor);
  const [testCoords, setTestCoords] = useState<{ x: number; y: number } | null>(null);

  const stageCssCursor = getLiveCssCursorValue(stageCursor, 'normal');
  const isActiveOnSite = activeSiteCursorId === stageCursor.id;
  const totalFilesCount = totalPacksCount * 15;

  return (
    <section
      id="hero"
      className="relative overflow-hidden border-b border-zinc-800/80 bg-[#07070A] pt-10 pb-14 lg:pt-16 lg:pb-20"
    >
      {/* Subtle Dark Fantasy + Gaming Ambient Neon Lighting (Crimson, Purple, Blue) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-1/4 h-96 w-96 rounded-full bg-red-600/10 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/4 h-96 w-96 rounded-full bg-purple-600/12 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-10 h-64 w-64 rounded-full bg-sky-500/10 blur-[110px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Primary Editorial Column */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-between py-2"
          >
            <div>
              <p className="text-xs font-medium tracking-wider text-zinc-400 mb-4">
                مجاني 100% بلا اشتراكات أو تسجيل <span aria-hidden="true">·</span> 15 حالة لكل تصميم{' '}
                <span aria-hidden="true">·</span> ملفات .cur و .ani و .zip
              </p>

              <h1
                dir="ltr"
                className="font-display text-[clamp(2.5rem,5vw,4.35rem)] font-extrabold leading-[1.03] tracking-tight text-white text-left"
                style={{ textWrap: 'balance' }}
              >
                CURSOR{' '}
                <span className="bg-gradient-to-r from-red-500 via-purple-400 to-sky-400 bg-clip-text text-transparent">
                  LEGENDS
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-zinc-300">
                منصة شاملة تضم تصاميم الأنمي الأسطورية، الألعاب التنافسية، الأسلحة الواقعية وعلى رأسها{' '}
                <span className="text-white font-semibold">سوط الجلد الطويل الحصري</span>، مع تجربة
                فورية لجميع حالات المؤشر وتحميل حزم كاملة بصيغة ZIP لنظامي Windows 10 و 11.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onExploreCatalog}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-6 py-3 text-sm font-semibold text-white hover:bg-red-500 shadow-[0_0_24px_rgba(220,38,38,0.28)] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <span>استكشف المكتبة</span>
                  <ArrowDownLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenWhipArena}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-red-500/60 bg-red-950/35 px-5 py-3 text-sm font-semibold text-red-100 hover:bg-red-900/50 transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  <span>دخول WHIP ARENA</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void downloadFullCursorPackZip(stageCursor);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-purple-500/50 bg-[#12121A] px-5 py-3 text-sm font-medium text-zinc-100 hover:border-purple-400 hover:bg-purple-950/30 transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  <Archive className="h-4 w-4 text-purple-400" />
                  <span>تحميل الحزمة (.zip)</span>
                </button>
              </div>
            </div>

            {/* Quantitative Telemetry Strip */}
            <div className="mt-10 pt-6 border-t border-zinc-800/80 grid grid-cols-3 gap-4">
              <div>
                <div className="font-mono-tech text-2xl font-bold text-white tabular-nums">
                  {totalPacksCount}+
                </div>
                <div className="mt-1 text-xs text-zinc-400">حزمة مؤشرات احترافية</div>
              </div>
              <div>
                <div className="font-mono-tech text-2xl font-bold text-purple-400 tabular-nums">
                  {totalFilesCount}+
                </div>
                <div className="mt-1 text-xs text-zinc-400">ملف .cur و .ani حقيقي</div>
              </div>
              <div>
                <div className="font-mono-tech text-2xl font-bold text-sky-400 tabular-nums">
                  10
                </div>
                <div className="mt-1 text-xs text-zinc-400">تصنيفات + أنمي أسطوري</div>
              </div>
            </div>
          </motion.div>

          {/* Interactive Live Preview Stage with Switchable Flagship Cursors */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div
              className="relative w-full min-h-[410px] lg:min-h-full overflow-hidden rounded-xl border border-zinc-800 bg-[#101016] shadow-[0_0_45px_rgba(168,85,247,0.08)]"
              style={{ cursor: stageCssCursor }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setTestCoords({
                  x: Math.round(e.clientX - rect.left),
                  y: Math.round(e.clientY - rect.top),
                });
              }}
              onMouseLeave={() => setTestCoords(null)}
            >
              {!heroImgFailed ? (
                <img
                  src={heroAtelierImg}
                  alt="منصة تجربة مؤشرات الماوس المخصصة للكمبيوتر"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover opacity-45"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#161024] via-[#0E0E14] to-red-950/30" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#07070A] via-[#07070A]/60 to-[#07070A]/35" />

              <div className="relative z-10 flex h-full flex-col justify-between p-6">
                {/* Top Quick Stage Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-black/55 border border-zinc-800 p-1 backdrop-blur-sm">
                    {featuredCursors.slice(0, 4).map((fc) => (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => setStageCursor(fc)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          stageCursor.id === fc.id
                            ? 'bg-red-600 text-white'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {fc.animeLegendaryCharacter ?? (fc.id === 'long-leather-whip' ? 'السوط الحصري' : fc.nameAr)}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono-tech text-xs text-zinc-400 tabular-nums">
                    {testCoords ? `X:${testCoords.x} Y:${testCoords.y}` : 'LIVE STAGE'}
                  </span>
                </div>

                {/* Centerpiece Animated Preview */}
                <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
                  <div className="flex h-36 w-36 items-center justify-center rounded-xl border border-zinc-700/70 bg-[#09090E]/85 backdrop-blur-sm shadow-[0_0_30px_rgba(239,68,68,0.12)]">
                    <CursorCanvasPreview cursor={stageCursor} size={118} animate showHotspot />
                  </div>
                  <p className="mt-3 text-base font-semibold text-white">{stageCursor.nameAr}</p>
                  <p className="mt-0.5 font-mono-tech text-xs text-zinc-400" dir="ltr">
                    {stageCursor.nameEn}
                  </p>
                </div>

                {/* Bottom Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-800/90 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void startUseThisCursorFlow({ cursor: stageCursor });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span dir="ltr">USE THIS CURSOR</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSiteCursor(stageCursor)}
                      className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isActiveOnSite
                          ? 'bg-red-600 text-white'
                          : 'border border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-purple-500'
                      }`}
                    >
                      <MousePointer2 className="h-3.5 w-3.5" />
                      <span>
                        {isActiveOnSite ? 'مفعّل على الموقع' : 'تجربة في الموقع'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewCursorDetails(stageCursor)}
                    className="text-xs font-medium text-sky-400 hover:text-sky-300 underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    معاينة الحالات الـ 15 وتحميل الحزمة
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
