import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  FileCode2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { ArenaTarget, WhipSimulation, WhipVfxTheme } from '../utils/whipPhysics';
import { whipAudio, WhipSoundProfile } from '../utils/whipAudio';
import { renderWhipScene } from '../utils/whipRenderer';

export interface WhipSettings {
  nodeCount: number;
  segmentLength: number;
  stiffness: number;
  powerMultiplier: number;
  vfxIntensity: number;
  soundProfile: WhipSoundProfile;
  showPath: boolean;
  whipMode: boolean;
  vfxTheme?: WhipVfxTheme;
}

interface WhipArenaPageProps {
  settings: WhipSettings;
  onUpdateSettings: (partial: Partial<WhipSettings>) => void;
  siteOverlayActive: boolean;
  onToggleSiteOverlay: () => void;
  onDownloadWhipCur: () => void;
  onDownloadWhipAni: () => void;
  onDownloadWhipZip: () => void;
  onBack: () => void;
}

function createInitialTargets(width: number, height: number): ArenaTarget[] {
  const floorY = height - 56;
  const w = Math.max(600, width);
  return [
    {
      id: 'gong-1',
      kind: 'gong',
      label: 'جرس التدريب البرونزي',
      x: w * 0.25,
      y: 165,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 34,
      anchorX: w * 0.25,
      anchorY: 28,
      hp: 999,
      maxHp: 999,
      hitFlash: 0,
      restY: floorY - 120,
    },
    {
      id: 'orb-1',
      kind: 'orb',
      label: 'كرة الطاقة الأولى',
      x: w * 0.52,
      y: floorY - 165,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 26,
      hp: 200,
      maxHp: 200,
      hitFlash: 0,
      restY: floorY - 26,
    },
    {
      id: 'orb-2',
      kind: 'orb',
      label: 'كرة الطاقة الثانية',
      x: w * 0.68,
      y: floorY - 210,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 22,
      hp: 200,
      maxHp: 200,
      hitFlash: 0,
      restY: floorY - 22,
    },
    {
      id: 'crate-1',
      kind: 'crate',
      label: 'صندوق تدريب 1',
      x: w * 0.78,
      y: floorY - 26,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 26,
      hp: 150,
      maxHp: 150,
      hitFlash: 0,
      restY: floorY - 26,
    },
    {
      id: 'crate-2',
      kind: 'crate',
      label: 'صندوق تدريب 2',
      x: w * 0.78,
      y: floorY - 78,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 24,
      hp: 150,
      maxHp: 150,
      hitFlash: 0,
      restY: floorY - 24,
    },
    {
      id: 'crate-3',
      kind: 'crate',
      label: 'صندوق تدريب 3',
      x: w * 0.85,
      y: floorY - 26,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      radius: 26,
      hp: 150,
      maxHp: 150,
      hitFlash: 0,
      restY: floorY - 26,
    },
  ];
}

function downloadWindowsCompanionHelper(): void {
  const script = `# CURSOR LEGENDS — Safe Windows Desktop Whip Helper
# This safe helper opens Windows Mouse Properties and configures your downloaded
# Long Leather Whip (.cur / .ani) without modifying or hooking any external applications.

Write-Host "CURSOR LEGENDS Desktop Helper — Long Leather Whip Setup" -ForegroundColor Red
$cursorDir = "$env:LOCALAPPDATA\\CursorLegends\\Cursors"
if (!(Test-Path $cursorDir)) { New-Item -ItemType Directory -Path $cursorDir | Out-Null }

Write-Host "Place your downloaded long-leather-whip.cur and long-leather-whip.ani in:"
Write-Host $cursorDir -ForegroundColor Yellow
Write-Host "Opening Windows Mouse Pointers Settings..."
Start-Process "control.exe" -ArgumentList "main.cpl,,1"
`;
  const blob = new Blob([script], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'CursorLegends-WhipHelper.ps1';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const WhipArenaPage: React.FC<WhipArenaPageProps> = ({
  settings,
  onUpdateSettings,
  siteOverlayActive,
  onToggleSiteOverlay,
  onDownloadWhipCur,
  onDownloadWhipAni,
  onDownloadWhipZip,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<WhipSimulation | null>(null);
  const targetsRef = useRef<ArenaTarget[]>([]);
  const settingsRef = useRef<WhipSettings>(settings);
  settingsRef.current = settings;

  const [hitCounter, setHitCounter] = useState(0);
  const [crackCounter, setCrackCounter] = useState(0);
  const [peakTipSpeed, setPeakTipSpeed] = useState(0);
  const [isChargingUi, setIsChargingUi] = useState(false);

  const resetTargets = useCallback(() => {
    const container = containerRef.current;
    const w = container?.clientWidth || 900;
    const h = container?.clientHeight || 560;
    targetsRef.current = createInitialTargets(w, h);
    setHitCounter(0);
    setPeakTipSpeed(0);
  }, []);

  // Initialize physics simulation & resize listener
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.round(rect.width * dpr));
      canvas.height = Math.max(420, Math.round(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (targetsRef.current.length === 0) {
        targetsRef.current = createInitialTargets(rect.width, rect.height);
      }
    };

    updateSize();

    simRef.current = new WhipSimulation(
      {
        nodeCount: settingsRef.current.nodeCount,
        segmentLength: settingsRef.current.segmentLength,
        gravity: 0.42,
        damping: 0.968,
        stiffness: settingsRef.current.stiffness,
        powerMultiplier: settingsRef.current.powerMultiplier,
      },
      (container.clientWidth || 800) * 0.42,
      200
    );

    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Sync live settings into running physics simulation
  useEffect(() => {
    simRef.current?.updateConfig({
      nodeCount: settings.nodeCount,
      segmentLength: settings.segmentLength,
      stiffness: settings.stiffness,
      powerMultiplier: settings.powerMultiplier,
    });
  }, [settings.nodeCount, settings.segmentLength, settings.stiffness, settings.powerMultiplier]);

  // 60fps animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dtMs = now - lastTime;
      lastTime = now;
      const dtScale = dtMs / 16.667;

      const canvas = canvasRef.current;
      const container = containerRef.current;
      const sim = simRef.current;

      if (canvas && container && sim) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const curSettings = settingsRef.current;

        const res = sim.step(
          dtScale,
          w,
          h,
          targetsRef.current,
          curSettings.vfxIntensity,
          curSettings.vfxTheme ?? 'classic'
        );

        if (res.cracked) {
          setCrackCounter((c) => c + 1);
          setPeakTipSpeed((prev) => Math.max(prev, Math.round(res.tipSpeed * 12)));
          whipAudio.playCrack(curSettings.soundProfile, Math.min(1.15, res.tipSpeed / 26));
        }

        if (res.hits.length > 0) {
          setHitCounter((c) => c + res.hits.length);
          for (const hItem of res.hits) {
            whipAudio.playImpact(curSettings.soundProfile, hItem.target.kind);
          }
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderWhipScene(ctx, w, h, sim, targetsRef.current, {
            showPath: curSettings.showPath,
            vfxIntensity: curSettings.vfxIntensity,
            whipModeActive: curSettings.whipMode,
            vfxTheme: curSettings.vfxTheme ?? 'classic',
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    simRef.current?.setPointerPosition(x, y);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { x, y } = getLocalCoords(e);
    const sim = simRef.current;
    if (!sim) return;
    sim.setPointerPosition(x, y);

    if (settings.whipMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      sim.beginCharge();
      setIsChargingUi(true);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const sim = simRef.current;
    if (!sim) return;

    if (sim.isCharging) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const fired = sim.releaseStrike();
      setIsChargingUi(false);
      if (fired) {
        whipAudio.playCrack(settings.soundProfile, 0.85 + sim.chargeAmount * 0.3);
        setCrackCounter((c) => c + 1);
      }
    }
    sim.setPointerPosition(x, y);
  };

  return (
    <div className="min-h-screen bg-[#07070A] py-8 lg:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <ArrowRight className="h-4 w-4 text-red-500" />
              <span>العودة للرئيسية</span>
            </button>
            <span className="text-zinc-700">|</span>
            <div>
              <h1
                dir="ltr"
                className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white"
              >
                WHIP <span className="text-red-500">ARENA</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="font-mono-tech text-zinc-300 tabular-nums">
              الإصابات: <span className="text-amber-400 font-bold">{hitCounter}</span>
            </div>
            <div className="font-mono-tech text-zinc-300 tabular-nums">
              ضربات السوط: <span className="text-red-400 font-bold">{crackCounter}</span>
            </div>
            <div className="font-mono-tech text-zinc-300 tabular-nums">
              أقصى سرعة: <span className="text-sky-400 font-bold">{peakTipSpeed} km/h</span>
            </div>
            <button
              type="button"
              onClick={resetTargets}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-red-500 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة ترتيب الأهداف</span>
            </button>
          </div>
        </div>

        {/* Main Split: Interactive Arena Canvas (8 cols) + Physics & VFX Controls (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Arena Viewport */}
          <div className="lg:col-span-8 flex flex-col">
            <div
              ref={containerRef}
              className="relative h-[500px] sm:h-[580px] w-full overflow-hidden rounded-xl border border-zinc-800 bg-[#08080D] shadow-[0_0_50px_rgba(220,38,38,0.08)] select-none"
            >
              <canvas
                ref={canvasRef}
                onPointerMove={handlePointerMove}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block h-full w-full cursor-none touch-none"
              />

              {/* Arena HUD Instruction Overlay */}
              <div className="pointer-events-none absolute top-4 right-4 left-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="rounded-md bg-black/60 border border-zinc-800 px-3 py-1.5 text-zinc-300 backdrop-blur-sm">
                  {isChargingUi
                    ? 'جارٍ الشحن... وجّه الفأرة وأفلت الزر لتنفيذ ضربة السوط!'
                    : settings.whipMode
                    ? 'حرّك الفأرة للتحكم المرن بالسوط · اضغط مطوّلاً بالزر الأيسر للشحن ثم أفلت للضرب'
                    : 'حرّك الفأرة بسرعة لتوجيه السوط وضرب الأهداف'}
                </div>

                <div className="font-mono-tech text-[11px] text-zinc-400 bg-black/50 px-2.5 py-1 rounded border border-zinc-800/80">
                  LEGENDARY REALISTIC LEATHER WHIP
                </div>
              </div>
            </div>
          </div>

          {/* Live Physics, Sound & VFX Studio Panel */}
          <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#111118] p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="border-b border-zinc-800 pb-3">
                <h2 className="font-display text-base font-bold text-white">
                  إعدادات فيزياء السوط والمؤثرات
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  اضبط الخصائص لحظياً واختبر الفارق داخل الساحة.
                </p>
              </div>

              {/* WHIP MODE & Path Toggles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ whipMode: !settings.whipMode })}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    settings.whipMode
                      ? 'border-red-500 bg-red-600/20 text-white'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-red-400" />
                  <span>WHIP MODE</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ showPath: !settings.showPath })}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    settings.showPath
                      ? 'border-purple-500 bg-purple-600/20 text-purple-100'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                  <span>مسار الضربة</span>
                </button>
              </div>

              {/* Sliders */}
              <div className="space-y-3.5 text-xs">
                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>طول السوط (عدد العقد)</span>
                    <span className="font-mono-tech tabular-nums text-zinc-400">
                      {settings.nodeCount} عقدة
                    </span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={42}
                    step={2}
                    value={settings.nodeCount}
                    onChange={(e) => onUpdateSettings({ nodeCount: Number(e.target.value) })}
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>سرعة وقوة الضربة</span>
                    <span className="font-mono-tech tabular-nums text-zinc-400">
                      {settings.powerMultiplier.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.05}
                    value={settings.powerMultiplier}
                    onChange={(e) =>
                      onUpdateSettings({ powerMultiplier: Number(e.target.value) })
                    }
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>صلابة ومرونة الجلد</span>
                    <span className="font-mono-tech tabular-nums text-zinc-400">
                      {Math.round((1 - settings.stiffness) * 100)}% مرونة
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.85}
                    step={0.05}
                    value={settings.stiffness}
                    onChange={(e) => onUpdateSettings({ stiffness: Number(e.target.value) })}
                    className="w-full accent-purple-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>قوة المؤثرات البصرية (VFX)</span>
                    <span className="font-mono-tech tabular-nums text-zinc-400">
                      {Math.round(settings.vfxIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={settings.vfxIntensity}
                    onChange={(e) => onUpdateSettings({ vfxIntensity: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </div>
              </div>

              {/* Elemental VFX Theme Selector */}
              <div className="pt-2 border-t border-zinc-800">
                <div className="mb-2 text-xs font-medium text-zinc-300">
                  نمط المؤثرات البصرية داخل الساحة
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: 'classic', label: 'كلاسيكي' },
                    { id: 'fire', label: 'نار' },
                    { id: 'lightning', label: 'برق' },
                    { id: 'shadow', label: 'ظل' },
                    { id: 'ice', label: 'جليد' },
                  ].map((vt) => (
                    <button
                      key={vt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ vfxTheme: vt.id as WhipVfxTheme })}
                      className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        (settings.vfxTheme ?? 'classic') === vt.id
                          ? 'border-red-500 bg-red-600/20 text-white'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {vt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sound Profile Picker */}
              <div className="pt-2 border-t border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-zinc-300">صوت السوط التفاعلي</span>
                  <button
                    type="button"
                    onClick={() => whipAudio.playCrack(settings.soundProfile, 1)}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>اختبار الصوت</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'classic', label: 'جلدي كلاسيكي' },
                    { id: 'heavy', label: 'جلد ثقيل عميق' },
                    { id: 'arcane', label: 'صاعقة أركين' },
                    { id: 'muted', label: 'صامت' },
                  ].map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        const prof = sp.id as WhipSoundProfile;
                        onUpdateSettings({ soundProfile: prof });
                        whipAudio.playCrack(prof, 0.9);
                      }}
                      className={`rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                        settings.soundProfile === sp.id
                          ? 'border-sky-500 bg-sky-600/20 text-white'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Site-Wide Safe Physics Overlay Toggle */}
            <div className="border-t border-zinc-800 pt-4 space-y-2.5">
              <button
                type="button"
                onClick={onToggleSiteOverlay}
                className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-all ${
                  siteOverlayActive
                    ? 'bg-purple-600 text-white hover:bg-purple-500'
                    : 'border border-purple-500/50 bg-purple-950/30 text-purple-100 hover:bg-purple-900/40'
                }`}
              >
                {siteOverlayActive
                  ? 'إيقاف السوط التفاعلي على كامل الموقع'
                  : 'تفعيل السوط الفيزيائي فوق كامل الموقع'}
              </button>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                يعمل كطبقة مرئية آمنة لا تعطل النقر أو السحب أو أزرار الموقع الأصلية.
              </p>
            </div>
          </div>
        </div>

        {/* Section E: System Compatibility & Desktop Helper Card */}
        <div className="mt-8 rounded-xl border border-zinc-800 bg-[#111118] p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>التوافق الكامل والأمان مع نظام Windows</span>
              </div>
              <h2 className="font-display text-lg font-bold text-white">
                استخدام السوط داخل الموقع وخارجه على سطح المكتب
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                داخل الموقع يعمل السوط بمحرك فيزياء Verlet ثلاثي التظليل على HTML5 Canvas بدون التأثير
                على وظائف الماوس أو النقر. أما خارج الموقع على سطح مكتب Windows 10/11، فيُستخدم
                ملف المؤشر الحقيقي <span className="font-mono-tech text-zinc-200">.cur</span> أو
                المتحرك <span className="font-mono-tech text-zinc-200">.ani</span> مع أداة{' '}
                <span className="font-mono-tech text-zinc-200">Desktop Helper</span> اختيارية آمنة
                لفتح إعدادات النظام بدون التدخل في التطبيقات الخارجية.
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-wrap gap-2.5 lg:justify-end">
              <button
                type="button"
                onClick={onDownloadWhipCur}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تحميل .cur</span>
              </button>
              <button
                type="button"
                onClick={onDownloadWhipAni}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-sky-500 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-sky-400" />
                <span>تحميل .ani</span>
              </button>
              <button
                type="button"
                onClick={onDownloadWhipZip}
                className="inline-flex items-center gap-1.5 rounded-md border border-purple-500/50 bg-purple-950/30 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-900/40 transition-colors whitespace-nowrap"
              >
                <span>الحزمة الكاملة .zip</span>
              </button>
              <button
                type="button"
                onClick={downloadWindowsCompanionHelper}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-emerald-500 transition-colors whitespace-nowrap"
              >
                <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Desktop Helper (.ps1)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
