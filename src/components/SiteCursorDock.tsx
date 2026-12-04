import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Moon,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import {
  BrowserEffectMode,
  CursorVfxConfig,
  EffectIntensityPreset,
} from './SiteEffectsOverlay';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface SiteCursorDockProps {
  activeCursor: CursorDesign | null;
  quickCursors: CursorDesign[];
  effectMode: BrowserEffectMode;
  vfxConfig: CursorVfxConfig;
  onSelectCursor: (cursor: CursorDesign) => void;
  onSelectEffect: (effect: BrowserEffectMode) => void;
  onSelectPreset: (preset: EffectIntensityPreset) => void;
  onUpdateVfxConfig: (partial: Partial<CursorVfxConfig>) => void;
  onResetAll: () => void;
  onDownloadZip: (cursor: CursorDesign) => void;
}

const EFFECTS: { id: BrowserEffectMode; label: string; icon: React.ReactNode }[] = [
  { id: 'none', label: 'بدون', icon: <VolumeX className="h-3 w-3" /> },
  { id: 'fire', label: 'نار', icon: <Flame className="h-3 w-3 text-orange-400" /> },
  { id: 'lightning', label: 'برق', icon: <Zap className="h-3 w-3 text-sky-400" /> },
  { id: 'shadow', label: 'ظل', icon: <Moon className="h-3 w-3 text-purple-400" /> },
  { id: 'ice', label: 'جليد', icon: <Snowflake className="h-3 w-3 text-cyan-300" /> },
  { id: 'galaxy', label: 'مجرة', icon: <Orbit className="h-3 w-3 text-indigo-400" /> },
  { id: 'dragon', label: 'تنين', icon: <Flame className="h-3 w-3 text-amber-400" /> },
  { id: 'anime', label: 'أنمي', icon: <Sparkles className="h-3 w-3 text-rose-400" /> },
  { id: 'sword', label: 'سيف', icon: <Swords className="h-3 w-3 text-slate-200" /> },
  { id: 'neon', label: 'نيون', icon: <Sparkles className="h-3 w-3 text-pink-400" /> },
  { id: 'whip', label: 'سوط', icon: <Wind className="h-3 w-3 text-red-400" /> },
  { id: 'aura', label: 'هالة', icon: <Sparkles className="h-3 w-3 text-emerald-400" /> },
];

const PRESETS: { id: EffectIntensityPreset; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'ULTRA' },
];

const CURSOR_SIZES = [32, 48, 64, 80];

export const SiteCursorDock: React.FC<SiteCursorDockProps> = ({
  activeCursor,
  quickCursors,
  effectMode,
  vfxConfig,
  onSelectCursor,
  onSelectEffect,
  onSelectPreset,
  onUpdateVfxConfig,
  onResetAll,
  onDownloadZip,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [showCustomizer, setShowCustomizer] = useState(false);

  const isVisible = Boolean(activeCursor || effectMode !== 'none' || manualOpen);

  if (!isVisible) {
    return (
      <button
        type="button"
        onClick={() => {
          setManualOpen(true);
          setCollapsed(false);
          setShowCustomizer(true);
          onSelectEffect('galaxy');
        }}
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-lg border border-zinc-700/90 bg-[#0D0D14]/95 px-3.5 py-2 text-xs font-semibold text-zinc-100 shadow-2xl backdrop-blur-md hover:border-red-500/80 hover:text-white transition-colors"
      >
        <Sparkles className="h-3.5 w-3.5 text-red-400" />
        <span>استوديو المؤثرات (10 VFX)</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="شريط التحكم الفوري بمؤشر المتصفح"
      className="fixed bottom-4 right-4 z-40 w-[min(390px,calc(100vw-2rem))] max-h-[84vh] overflow-y-auto rounded-xl border border-zinc-700/90 bg-[#0D0D14]/95 text-zinc-100 shadow-2xl backdrop-blur-md"
    >
      {/* Dock Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-zinc-800 bg-[#0D0D14]/95 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          {activeCursor ? (
            <div className="h-8 w-8 rounded-md border border-zinc-700 bg-zinc-900 flex items-center justify-center shrink-0">
              <CursorCanvasPreview cursor={activeCursor} size={26} animate={false} />
            </div>
          ) : (
            <div className="h-8 w-8 rounded-md border border-zinc-700 bg-zinc-900 flex items-center justify-center shrink-0">
              <Sparkles className="h-4 w-4 text-sky-400" />
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">
              {activeCursor ? activeCursor.nameAr : 'مؤثرات المتصفح المباشرة'}
            </div>
            <div className="text-[10px] text-zinc-400">
              معاينة 60 FPS داخل المتصفح · لا تغيّر نظام Windows
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'توسيع شريط المؤشر' : 'تصغير شريط المؤشر'}
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setManualOpen(false);
              onResetAll();
            }}
            title="استعادة المؤشر الأصلي"
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:border-red-500 hover:text-white transition-colors"
          >
            <RotateCcw className="h-3 w-3 text-red-400" />
            <span>استعادة</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-3.5 space-y-3">
          {/* Instant Cursor Switcher */}
          <div>
            <label htmlFor="quick-cursor-switch" className="block text-[11px] text-zinc-400 mb-1">
              التبديل الفوري للمؤشر داخل الموقع
            </label>
            <select
              id="quick-cursor-switch"
              value={activeCursor?.id ?? ''}
              onChange={(e) => {
                const found = quickCursors.find((c) => c.id === e.target.value);
                if (found) onSelectCursor(found);
              }}
              className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-red-500 focus:outline-none"
            >
              {!activeCursor && <option value="">اختر مؤشراً لتطبيقه فوراً...</option>}
              {quickCursors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameAr} — {c.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* 10 Elemental + Whip/Aura Browser VFX */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-zinc-400">مؤثرات الحركة والهوفر (10+ أنماط)</span>
              <button
                type="button"
                onClick={() => setShowCustomizer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  showCustomizer
                    ? 'border-purple-500/70 bg-purple-500/20 text-purple-200'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <SlidersHorizontal className="h-2.5 w-2.5" />
                <span>تخصيص المؤثرات</span>
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {EFFECTS.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => onSelectEffect(ef.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                    effectMode === ef.id
                      ? 'border-red-500 bg-red-600/20 text-white shadow-[0_0_12px_rgba(239,68,68,0.28)]'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {ef.icon}
                  <span className="truncate">{ef.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Intensity Presets Bar */}
          <div>
            <div className="text-[11px] text-zinc-400 mb-1.5">شدة المؤثرات (Presets)</div>
            <div className="grid grid-cols-4 gap-1.5" dir="ltr">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPreset(p.id)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-bold tracking-wider transition-all ${
                    vfxConfig.preset === p.id
                      ? p.id === 'ultra'
                        ? 'border-amber-400 bg-gradient-to-r from-red-600/35 via-purple-600/35 to-amber-500/30 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.35)]'
                        : 'border-sky-500 bg-sky-500/20 text-white'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Expandable Granular VFX Customizer */}
          {showCustomizer && (
            <div className="space-y-2.5 rounded-lg border border-zinc-800/90 bg-zinc-950/80 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-200">
                  إعدادات الفيزياء والتخصيص الدقيق
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateVfxConfig({ soundEnabled: !vfxConfig.soundEnabled })}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    vfxConfig.soundEnabled
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {vfxConfig.soundEnabled ? (
                    <Volume2 className="h-3 w-3" />
                  ) : (
                    <VolumeX className="h-3 w-3" />
                  )}
                  <span>الصوت {vfxConfig.soundEnabled ? 'مفعّل' : 'مكتوم'}</span>
                </button>
              </div>

              {/* Animation Speed */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>سرعة الحركة (Animation Speed)</span>
                  <span className="tabular-nums text-zinc-200">
                    {vfxConfig.animationSpeed.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={vfxConfig.animationSpeed}
                  onChange={(e) =>
                    onUpdateVfxConfig({ animationSpeed: Number(e.target.value) })
                  }
                  className="w-full accent-red-500 cursor-pointer"
                />
              </label>

              {/* Glow Intensity */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>شدة التوهج (Glow Intensity)</span>
                  <span className="tabular-nums text-zinc-200">
                    {Math.round(vfxConfig.glowIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={vfxConfig.glowIntensity}
                  onChange={(e) =>
                    onUpdateVfxConfig({ glowIntensity: Number(e.target.value) })
                  }
                  className="w-full accent-purple-500 cursor-pointer"
                />
              </label>

              {/* Particle Density */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>كثافة الجسيمات (Particle Density)</span>
                  <span className="tabular-nums text-zinc-200">
                    {Math.round(vfxConfig.particleDensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={2.0}
                  step={0.05}
                  value={vfxConfig.particleDensity}
                  onChange={(e) =>
                    onUpdateVfxConfig({ particleDensity: Number(e.target.value) })
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </label>

              {/* Trail Length */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>طول المسار (Trail Length)</span>
                  <span className="tabular-nums text-zinc-200">
                    {Math.round(vfxConfig.trailLength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={2.0}
                  step={0.05}
                  value={vfxConfig.trailLength}
                  onChange={(e) =>
                    onUpdateVfxConfig({ trailLength: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              {/* Motion Blur */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>ضبابية الحركة (Motion Blur)</span>
                  <span className="tabular-nums text-zinc-200">
                    {Math.round(vfxConfig.motionBlur * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={vfxConfig.motionBlur}
                  onChange={(e) =>
                    onUpdateVfxConfig({ motionBlur: Number(e.target.value) })
                  }
                  className="w-full accent-rose-500 cursor-pointer"
                />
              </label>

              {/* Cursor Size Selector */}
              <div>
                <div className="text-[10px] text-zinc-400 mb-1">حجم المؤشر داخل المتصفح</div>
                <div className="grid grid-cols-4 gap-1" dir="ltr">
                  {CURSOR_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateVfxConfig({ cursorSize: sz })}
                      className={`rounded border py-1 text-[10px] font-semibold tabular-nums transition-colors ${
                        vfxConfig.cursorSize === sz
                          ? 'border-red-500 bg-red-600/25 text-white'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Footer Action */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={() => {
                setManualOpen(false);
                onResetAll();
              }}
              className="text-[11px] text-zinc-400 hover:text-red-400 underline underline-offset-2"
            >
              استعادة المؤشر الأصلي
            </button>
            {activeCursor && (
              <button
                type="button"
                onClick={() => onDownloadZip(activeCursor)}
                className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500 transition-colors"
              >
                تحميل للويندوز (.zip)
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
