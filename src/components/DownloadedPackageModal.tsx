import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileArchive,
  FolderOpen,
  Monitor,
  MousePointer2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import { formatFileSize } from '../utils/cursorValidation';
import {
  downloadManager,
  DownloadTaskState,
  saveTaskToChosenFolder,
  supportsFileSavePicker,
} from '../utils/downloadManager';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface DownloadedPackageModalProps {
  onTryCursorInSite: (cursor: CursorDesign) => void;
  onChangeCursor: () => void;
}

export const DownloadedPackageModal: React.FC<DownloadedPackageModalProps> = ({
  onTryCursorInSite,
  onChangeCursor,
}) => {
  const [task, setTask] = useState<DownloadTaskState | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    return downloadManager.subscribeOpener((t) => {
      setTask(t);
      setSaveFeedback(null);
      setCopiedCmd(false);
    });
  }, []);

  if (!task) return null;

  const canSaveAs = supportsFileSavePicker() && Boolean(task.downloadedBytes?.length);
  const isZip = task.format === 'zip' && Array.isArray(task.zipEntries);

  const handleSaveToFolder = async () => {
    const res = await saveTaskToChosenFolder(task);
    if (res.ok) {
      setSaveFeedback(`تم حفظ "${task.filename}" في المجلد الذي اخترته بنجاح.`);
    } else if (!res.cancelled && res.error) {
      setSaveFeedback(res.error);
    }
  };

  const handleCopyCommand = () => {
    navigator.clipboard?.writeText('main.cpl').catch(() => {});
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="downloaded-package-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => downloadManager.closePackageOpener()}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700/80 bg-[#0F0F16] p-6 text-zinc-100 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {task.cursorRef ? (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-zinc-700 cursor-checker-dark">
                <CursorCanvasPreview cursor={task.cursorRef} size={46} animate />
              </div>
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900">
                <FileArchive className="h-6 w-6 text-sky-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-emerald-400">
                تحميل مجاني 100% · تم حفظه في مجلد التنزيلات (Downloads)
              </div>
              <h2
                id="downloaded-package-title"
                className="mt-0.5 text-base font-bold text-white truncate"
                dir="ltr"
              >
                {task.filename}
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                <span dir="ltr">{task.formattedSize}</span>
                {task.verificationDetail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr" className="text-sky-400">
                      {task.verificationDetail}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => downloadManager.closePackageOpener()}
            aria-label="إغلاق نافذة الملف المحمّل"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Honest Browser Security Clarification */}
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4 text-xs leading-relaxed text-zinc-200 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-sky-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>كيفية فتح وتثبيت الملف على Windows 10 / Windows 11</span>
          </div>
          <p className="text-zinc-300">
            لأمان جهازك، لا تقوم المتصفحات بتشغيل ملفات التثبيت (.bat أو .ps1 أو .exe) صامتاً من
            تلقاء نفسها. افتح الملف المحمّل من مجلد{' '}
            <span className="font-mono-tech text-white" dir="ltr">
              Downloads
            </span>{' '}
            في جهازك (أو احفظه مباشرة في المجلد الذي تريده عبر زر الحفظ أدناه).
          </p>
        </div>

        {/* Step-by-Step Open -> Install -> Use Guide */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-white">خطوات التثبيت السريع في ثوانٍ:</div>

          {task.isInstallerBundle ? (
            <ol className="space-y-2 text-xs text-zinc-300 list-decimal list-inside">
              <li>
                افتح <span className="font-mono-tech text-white">Downloads</span> وفك ضغط{' '}
                <span className="font-mono-tech text-sky-300" dir="ltr">
                  {task.filename}
                </span>{' '}
                (انقر بزر الفأرة الأيمن ← <span dir="ltr">Extract All...</span>).
              </li>
              <li>
                افتح المجلد المستخرج وشغّل{' '}
                <span className="font-mono-tech text-emerald-300" dir="ltr">
                  1-Install-Cursors.bat
                </span>{' '}
                لعرض معاينة المؤشر وزر{' '}
                <span className="font-mono-tech text-white" dir="ltr">
                  INSTALL CURSOR
                </span>
                .
              </li>
              <li>
                وافق على الإذن لتطبيق جميع الحالات الـ 15 تلقائياً وظهور شاشة{' '}
                <span className="font-mono-tech text-emerald-400" dir="ltr">
                  CURSOR SUCCESSFULLY INSTALLED!
                </span>
                {task.isWhipPack &&
                  ' (ويمكنك تفعيل المرافق الخاص بتأثيرات السوط على سطح المكتب من نفس الشاشة أو عبر 4-Start-Whip-Companion.bat).'}
              </li>
            </ol>
          ) : isZip ? (
            <ol className="space-y-2 text-xs text-zinc-300 list-decimal list-inside">
              <li>
                افتح <span className="font-mono-tech text-white">Downloads</span> وفك ضغط الحزمة{' '}
                <span className="font-mono-tech text-sky-300" dir="ltr">
                  {task.filename}
                </span>
                .
              </li>
              <li>
                انقر بزر الفأرة الأيمن على ملف{' '}
                <span className="font-mono-tech text-emerald-300" dir="ltr">
                  Install-Scheme.inf
                </span>{' '}
                واختر <span dir="ltr">Install</span> (في Windows 11: <span dir="ltr">Show more options ← Install</span>).
              </li>
              <li>
                افتح إعدادات الماوس (<span dir="ltr">main.cpl</span>) واختر المخطط واضغط{' '}
                <span dir="ltr">Apply</span>، وسيبقى المؤشر فعالاً حتى بعد إغلاق الموقع أو إعادة تشغيل
                الجهاز.
              </li>
            </ol>
          ) : (
            <ol className="space-y-2 text-xs text-zinc-300 list-decimal list-inside">
              <li>
                افتح مجلد التنزيلات <span className="font-mono-tech text-white">Downloads</span>{' '}
                للتحقق من وجود{' '}
                <span className="font-mono-tech text-sky-300" dir="ltr">
                  {task.filename}
                </span>
                .
              </li>
              <li>
                اضغط <span className="font-mono-tech text-white" dir="ltr">Win + R</span> واكتب{' '}
                <span className="font-mono-tech text-emerald-300" dir="ltr">
                  main.cpl
                </span>{' '}
                ثم افتح تبويب <span dir="ltr">Pointers</span>.
              </li>
              <li>
                اضغط <span dir="ltr">Browse...</span> واختر الملف المحمّل ثم اضغط{' '}
                <span dir="ltr">Apply</span> و <span dir="ltr">OK</span>.
              </li>
            </ol>
          )}
        </div>

        {/* ZIP Contents Inspector */}
        {isZip && task.zipEntries && task.zipEntries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                محتويات الحزمة المحمّلة ({task.zipEntries.length} ملفاً تم التحقق منها):
              </span>
              <span className="font-mono-tech text-[11px] text-emerald-400" dir="ltr">
                CRC-32 OK
              </span>
            </div>
            <div className="max-h-44 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/90 divide-y divide-zinc-800/70">
              {task.zipEntries.map((entry) => (
                <div
                  key={entry.name}
                  className="flex items-center justify-between gap-3 px-3 py-1.5 text-[11px]"
                >
                  <span className="font-mono-tech text-zinc-200 truncate" dir="ltr">
                    {entry.name}
                  </span>
                  <span className="font-mono-tech text-zinc-400 tabular-nums shrink-0" dir="ltr">
                    {formatFileSize(entry.size)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {saveFeedback && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
            {saveFeedback}
          </div>
        )}

        {/* Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-800 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {canSaveAs && (
              <button
                type="button"
                onClick={() => {
                  void handleSaveToFolder();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>حفظ وفتح في مجلد مخصص...</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-sky-500 transition-colors"
            >
              {copiedCmd ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
              <span>{copiedCmd ? 'تم نسخ main.cpl' : 'نسخ أمر إعدادات الماوس (main.cpl)'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {task.cursorRef && (
              <button
                type="button"
                onClick={() => {
                  const ref = task.cursorRef!;
                  downloadManager.closePackageOpener();
                  void startUseThisCursorFlow({ cursor: ref });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
              >
                <Monitor className="h-3.5 w-3.5" />
                <span dir="ltr">USE THIS CURSOR</span>
              </button>
            )}

            {task.cursorRef && (
              <button
                type="button"
                onClick={() => {
                  onTryCursorInSite(task.cursorRef!);
                  downloadManager.closePackageOpener();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/50 bg-purple-950/30 px-3 py-2 text-xs font-medium text-purple-100 hover:bg-purple-900/45 transition-colors"
              >
                <MousePointer2 className="h-3.5 w-3.5 text-purple-400" />
                <span>تجربة في الموقع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                downloadManager.closePackageOpener();
                onChangeCursor();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors"
            >
              <Monitor className="h-3.5 w-3.5 text-zinc-400" />
              <span>تغيير المؤشر</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
