import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Monitor,
  MousePointer2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import { downloadWindowsInstallerBundle } from '../utils/cursorBrowserPreview';
import {
  buildCursorLegendsProtocolUri,
  closeWindowsActivationModal,
  recheckActivationInModal,
  restoreWindowsDefaultViaBridge,
  subscribeWindowsActivationModal,
  WindowsActivationModalState,
} from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface UseCursorModalProps {
  onTryCursorInSite: (cursor: CursorDesign) => void;
  onChangeCursor: () => void;
  onNotify: (msg: string) => void;
}

export const UseCursorModal: React.FC<UseCursorModalProps> = ({
  onTryCursorInSite,
  onChangeCursor,
  onNotify,
}) => {
  const [state, setState] = useState<WindowsActivationModalState | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    return subscribeWindowsActivationModal((next) => setState(next));
  }, []);

  if (!state || !state.isOpen || !state.cursor) return null;

  const cursor = state.cursor;
  const slug = state.customSchemeSlug ?? cursor.slug;
  const displayName = state.customSchemeTitleEn ?? cursor.nameEn;
  const protocolUri = buildCursorLegendsProtocolUri(slug, displayName);

  const flowSteps = [
    { id: 'dl', label: 'DOWNLOAD', done: Boolean(state.downloadedInstaller?.ok) || Boolean(state.bridgeHealth?.reachable) },
    { id: 'open', label: 'OPEN', done: Boolean(state.bridgeHealth?.reachable) },
    { id: 'install', label: 'INSTALL', done: state.alreadyInstalledLocally || state.phase === 'verified-active' },
    { id: 'use', label: 'USE THIS CURSOR', done: state.phase === 'activating-bridge' || state.phase === 'verified-active' },
    { id: 'active', label: 'ACTIVE ON WINDOWS', done: state.phase === 'verified-active' },
  ];

  const handleRestoreDefaults = async () => {
    setRestoring(true);
    const res = await restoreWindowsDefaultViaBridge();
    setRestoring(false);
    if (res.ok) {
      onNotify('تمت استعادة مؤشرات Windows الافتراضية بنجاح.');
      closeWindowsActivationModal();
    } else if (res.error) {
      onNotify(res.error);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="use-cursor-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={closeWindowsActivationModal}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-700/80 bg-[#0F0F16] p-6 text-zinc-100 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-zinc-700 cursor-checker-dark">
              <CursorCanvasPreview cursor={cursor} size={52} animate styleId={state.styleId} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-red-400">
                تفعيل حقيقي على نظام Windows 10 و Windows 11
              </div>
              <h2 id="use-cursor-modal-title" className="mt-0.5 text-lg font-bold text-white truncate">
                {cursor.nameAr}
              </h2>
              <p className="font-mono-tech text-xs text-zinc-400 truncate" dir="ltr">
                {displayName} · 15/15 Windows Roles (.cur + .ani)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeWindowsActivationModal}
            aria-label="إغلاق نافذة التفعيل"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Flow Stepper */}
        <div
          dir="ltr"
          className="grid grid-cols-5 gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-center"
        >
          {flowSteps.map((step, idx) => (
            <div key={step.id} className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`font-mono-tech text-[10px] font-semibold truncate max-w-full ${
                  step.done ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              >
                {idx + 1}. {step.label}
              </span>
            </div>
          ))}
        </div>

        {/* Phase: Probing Local Windows App */}
        {state.phase === 'probing' && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 flex items-center gap-4">
            <Loader2 className="h-6 w-6 text-sky-400 animate-spin shrink-0" />
            <div>
              <div className="text-sm font-semibold text-white">
                جاري فحص اتصال تطبيق CURSOR LEGENDS على Windows...
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                يتم التحقق من الجسر المحلي الآمن (127.0.0.1:47821) والحزم المثبتة على جهازك.
              </p>
            </div>
          </div>
        )}

        {/* Phase: Waiting for Native Windows Permission Dialog */}
        {state.phase === 'activating-bridge' && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-6 flex items-start gap-4">
            <ShieldCheck className="h-6 w-6 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-white">
                بانتظار موافقتك الصريحة داخل نافذة Windows...
              </div>
              <p className="text-xs leading-relaxed text-zinc-300">
                ظهرت الآن رسالة إذن رسمية على سطح مكتب Windows لتثبيت وتفعيل{' '}
                <span className="font-mono-tech text-white" dir="ltr">
                  {displayName}
                </span>
                . اضغط <strong className="text-emerald-300">Yes</strong> لإتمام التثبيت والتحقق الفعلي
                من تطبيق المؤشر في سجل Windows.
              </p>
            </div>
          </div>
        )}

        {/* Phase: Verified Active on Windows */}
        {state.phase === 'verified-active' && state.activationResult && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/25 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-7 w-7 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-mono-tech text-sm font-bold text-emerald-300" dir="ltr">
                    CURSOR ACTIVATED SUCCESSFULLY
                  </div>
                  <div className="text-xs text-zinc-200 mt-0.5">
                    تم التحقق فعلياً من قبول نظام Windows للمؤشر الجديد وتحديث سجل النظام فوراً.
                  </div>
                </div>
              </div>

              <div className="border-t border-emerald-500/20 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-zinc-400">المخطط النشط في Windows:</span>
                  <div className="font-mono-tech text-white truncate mt-0.5" dir="ltr">
                    {state.activationResult.activeScheme}
                  </div>
                </div>
                <div>
                  <span className="text-zinc-400">نظام التشغيل الموثق:</span>
                  <div className="font-mono-tech text-emerald-300 truncate mt-0.5" dir="ltr">
                    {state.activationResult.osVersion || 'Windows 10/11'}
                  </div>
                </div>
                {state.activationResult.activeArrowPath && (
                  <div className="sm:col-span-2">
                    <span className="text-zinc-400">مسار المؤشر المفعّل على القرص:</span>
                    <div className="font-mono-tech text-[11px] text-zinc-300 truncate mt-0.5" dir="ltr">
                      {state.activationResult.activeArrowPath}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onTryCursorInSite(cursor);
                    closeWindowsActivationModal();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <MousePointer2 className="h-3.5 w-3.5" />
                  <span>تفعيل التأثيرات داخل الموقع أيضاً</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRestoreDefaults()}
                  disabled={restoring}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-red-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-red-400" />
                  <span>{restoring ? 'جاري الاستعادة...' : 'RESTORE DEFAULT'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  closeWindowsActivationModal();
                  onChangeCursor();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Monitor className="h-3.5 w-3.5 text-zinc-400" />
                <span>تغيير المؤشر</span>
              </button>
            </div>
          </div>
        )}

        {/* Phase: Needs Native Windows App / Installer Handoff */}
        {state.phase === 'needs-installer' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-sky-500/35 bg-sky-950/20 p-4 text-xs leading-relaxed text-zinc-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sky-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>تنويه أمني صادق: تطبيق سطح المكتب مطلوب لتغيير مؤشر Windows</span>
              </div>
              <p className="text-zinc-300">
                المواقع المستضافة على GitHub Pages تعمل داخل المتصفح فقط ولا تستطيع تعديل إعدادات
                الماوس في Windows مباشرة. لإكمال التفعيل الحقيقي على سطح المكتب (وليس داخل الموقع فقط)،
                اتبع الخطوات التالية:
              </p>
            </div>

            {state.errorMessage && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3.5 text-xs text-amber-100 space-y-1">
                <div className="font-semibold">{state.errorMessage}</div>
                {state.fixHint && <div className="text-amber-200/80">{state.fixHint}</div>}
              </div>
            )}

            {/* Downloaded Installer Status */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  1. حزمة التثبيت والتفعيل لـ Windows (.zip — مجانية 100%)
                </div>
                {state.downloadedInstaller?.ok ? (
                  <div className="mt-1 font-mono-tech text-[11px] text-emerald-400 truncate" dir="ltr">
                    Downloaded: {state.downloadedInstaller.filename} ({state.downloadedInstaller.formattedSize})
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-zinc-400">
                    جاري تجهيز وتحميل الحزمة الكاملة (15 ملف .cur/.ani + مثبت Windows + الجسر المحلي)...
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  void downloadWindowsInstallerBundle(cursor, state.styleId);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-red-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-red-400" />
                <span>إعادة تحميل الحزمة</span>
              </button>
            </div>

            {/* Numbered Real Windows Steps */}
            <ol className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5 text-xs text-zinc-300 list-decimal list-inside">
              <li>
                افتح مجلد <span className="font-mono-tech text-white" dir="ltr">Downloads</span> وفك
                ضغط ملف الحزمة المحمّل.
              </li>
              <li>
                شغّل <span className="font-mono-tech text-emerald-300" dir="ltr">1-Install-Cursors.bat</span>{' '}
                (أو افتح مثبت <span className="font-mono-tech text-white" dir="ltr">.exe / .msi</span>)،
                ثم اضغط <span className="font-mono-tech text-white" dir="ltr">INSTALL CURSOR</span> ووافق
                على الإذن لتثبيت الـ 15 حالة في{' '}
                <span className="font-mono-tech text-zinc-200" dir="ltr">%LOCALAPPDATA%\CursorLegends</span>.
              </li>
              <li>
                لربط الموقع بتطبيق سطح المكتب مستقبلاً بنقرة واحدة، شغّل{' '}
                <span className="font-mono-tech text-sky-300" dir="ltr">5-Start-Desktop-Bridge.bat</span>{' '}
                (أو اضغط <span className="font-mono-tech text-white" dir="ltr">Start Website Bridge</span>{' '}
                داخل المثبت) ثم اضغط زر التحقق أدناه.
              </li>
            </ol>

            {/* Primary Handoff & Verification Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void recheckActivationInModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>التحقق من التفعيل على Windows الآن</span>
                </button>

                <a
                  href={protocolUri}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-950/30 px-3.5 py-2.5 text-xs font-medium text-sky-200 hover:bg-sky-900/40 transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح المثبت المثبّت (cursorlegends://)</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  onTryCursorInSite(cursor);
                  closeWindowsActivationModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:border-purple-500 transition-colors whitespace-nowrap shrink-0"
              >
                <MousePointer2 className="h-3.5 w-3.5 text-purple-400" />
                <span>تجربة داخل المتصفح مؤقتاً</span>
              </button>
            </div>
          </div>
        )}

        {/* Phase: Activation Failed (Exact Reason + Fix) */}
        {state.phase === 'failed' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-500/50 bg-red-950/25 p-5 space-y-2.5">
              <div className="flex items-center gap-2.5 text-sm font-bold text-red-300">
                <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
                <span>تعذر إتمام أو توثيق التفعيل على Windows</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-200">
                {state.errorMessage || 'لم يؤكد نظام Windows تفعيل المخطط الجديد.'}
              </p>
              {state.fixHint && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3 text-xs text-sky-200">
                  <strong>الحل المقترح:</strong> {state.fixHint}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void recheckActivationInModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>إعادة المحاولة والتحقق</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void downloadWindowsInstallerBundle(cursor, state.styleId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-zinc-400" />
                  <span>تحميل مثبت Windows يدوياً</span>
                </button>
              </div>

              <button
                type="button"
                onClick={closeWindowsActivationModal}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs text-zinc-300 hover:text-white"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
