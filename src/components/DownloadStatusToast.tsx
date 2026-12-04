import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { downloadManager, DownloadTaskState } from '../utils/downloadManager';

export const DownloadStatusToast: React.FC = () => {
  const [task, setTask] = useState<DownloadTaskState | null>(() => downloadManager.getTask());

  useEffect(() => {
    return downloadManager.subscribe(setTask);
  }, []);

  if (!task || task.dismissed) return null;

  const isBusy =
    task.status === 'preparing' || task.status === 'downloading' || task.status === 'verifying';
  const isError = task.status === 'error';
  const isSuccess = task.status === 'success';

  const statusTitle =
    task.status === 'preparing'
      ? 'جاري تجهيز الملف المجاني...'
      : task.status === 'downloading'
      ? 'جاري التحميل والتحقق...'
      : task.status === 'verifying'
      ? 'جاري فحص التوافق مع Windows...'
      : isSuccess
      ? 'اكتمل التحميل المجاني إلى Downloads'
      : 'تعذر إكمال التحميل';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed bottom-5 left-5 z-50 w-[min(380px,calc(100vw-2.5rem))] rounded-xl border bg-[#111118]/95 p-4 text-xs text-zinc-100 shadow-2xl backdrop-blur-md ${
        isError
          ? 'border-red-500/70'
          : isSuccess
          ? 'border-emerald-500/60'
          : 'border-zinc-700'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {isBusy && <Loader2 className="h-4 w-4 animate-spin text-sky-400 shrink-0" />}
          {isSuccess && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
          {isError && <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />}
          <span className="font-semibold text-white truncate">{statusTitle}</span>
        </div>

        <button
          type="button"
          onClick={() => downloadManager.dismiss()}
          aria-label="إغلاق إشعار التحميل"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Actual filename & verified size */}
      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-2">
        <span className="font-mono-tech text-[11px] text-zinc-200 truncate" dir="ltr">
          {task.filename}
        </span>
        <span
          className="font-mono-tech text-[11px] font-semibold text-sky-400 tabular-nums shrink-0"
          dir="ltr"
        >
          {task.formattedSize}
        </span>
      </div>

      {/* Progress bar during active download/compilation */}
      {isBusy && (
        <div className="mt-2.5 space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-500 via-purple-500 to-sky-400 transition-all duration-150"
              style={{ width: `${task.progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-zinc-400 tabular-nums">
            <span>{task.format.toUpperCase()}</span>
            <span>{task.progress}%</span>
          </div>
        </div>
      )}

      {/* Verification confirmation + OPEN FILE action */}
      {isSuccess && (
        <div className="mt-2.5 space-y-2.5">
          {task.verificationDetail && (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate" dir="ltr">
                {task.verificationDetail}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => downloadManager.openDownloadedPackage(task)}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>فتح الملف وخطوات التثبيت</span>
            </button>

            <span className="text-[10px] text-zinc-400">مجاني 100%</span>
          </div>
        </div>
      )}

      {/* Clear error state with Retry & Alternative actions */}
      {isError && (
        <div className="mt-2.5 space-y-2">
          <p className="text-[11px] leading-relaxed text-red-300">{task.errorMessage}</p>
          <div className="flex flex-wrap items-center gap-2">
            {task.retryFn && (
              <button
                type="button"
                onClick={() => {
                  void task.retryFn?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500 transition-colors"
              >
                <RefreshCw className="h-3 w-3" />
                <span>إعادة المحاولة</span>
              </button>
            )}
            {task.alternativeFn && (
              <button
                type="button"
                onClick={() => {
                  void task.alternativeFn?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/50 bg-emerald-950/40 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/50 transition-colors"
              >
                <span>{task.alternativeLabel || 'تحميل بديل مضمون'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
