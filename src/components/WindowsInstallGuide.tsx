import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Layers,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CursorDesign } from '../data/cursors';
import {
  downloadWindowsCompanionSourceZip,
  downloadWindowsInstallerBundle,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';

interface WindowsInstallGuideProps {
  defaultInstallerCursor?: CursorDesign;
  availableCursors?: CursorDesign[];
  onNotify?: (msg: string) => void;
}

export const WindowsInstallGuide: React.FC<WindowsInstallGuideProps> = ({
  defaultInstallerCursor,
  availableCursors = [],
  onNotify,
}) => {
  const [osTab, setOsTab] = useState<'win11' | 'win10'>('win11');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [selectedPackId, setSelectedPackId] = useState<string>(
    defaultInstallerCursor?.id ?? availableCursors[0]?.id ?? ''
  );

  const chosenCursor =
    availableCursors.find((c) => c.id === selectedPackId) ??
    defaultInstallerCursor ??
    availableCursors[0];

  const handleCopyCommand = () => {
    navigator.clipboard?.writeText('main.cpl');
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const win11Steps = [
    {
      num: '01',
      title: 'تحميل مجاني 100% بلا تسجيل أو اشتراك',
      detail:
        'اضغط زر Download أو تحميل مثبت Windows لتنزيل الحزمة مباشرة. بعد التحميل يمكنك الضغط على «فتح الملف وخطوات التثبيت» لاستعراض محتويات الـ ZIP أو حفظها في مجلد تختاره.',
    },
    {
      num: '02',
      title: 'فك الضغط وتشغيل مثبت Windows بنقرة واحدة',
      detail:
        'افتح مجلد Downloads ← فك ضغط الملف ← شغّل 1-Install-Cursors.bat. ستظهر شاشة معاينة المؤشر وزر INSTALL CURSOR الواضح.',
    },
    {
      num: '03',
      title: 'الموافقة الصريحة والتطبيق الدائم على النظام',
      detail:
        'بعد تأكيدك، ينسخ المثبت الحالات الـ 15 إلى %LOCALAPPDATA%\\CursorLegends\\Cursors ويطبقها عبر السجل لتعمل في Windows 11 حتى بعد إغلاق المتصفح أو إعادة التشغيل.',
    },
    {
      num: '04',
      title: 'شاشة النجاح وخيارات التبديل والاستعادة',
      detail:
        'عند ظهور "CURSOR SUCCESSFULLY INSTALLED!" يمكنك فتح إعدادات الماوس، تغيير المؤشر، إيقاف تأثير السوط، أو الضغط على RESTORE DEFAULT.',
    },
  ];

  const win10Steps = [
    {
      num: '01',
      title: 'حزمة مجانية مع معاينة وموافقة صريحة',
      detail:
        'يطلب مثبت CURSOR LEGENDS موافقتك أولاً عند الضغط على INSTALL CURSOR ويحتفظ بنسخة احتياطية كاملة لمؤشرات النظام الأصلية.',
    },
    {
      num: '02',
      title: 'فتح الملف وتشغيله من مجلد التنزيلات',
      detail:
        'افتح الملف المحمّل من مجلد Downloads وشغّل 1-Install-Cursors.bat، أو ثبّت يدوياً عبر Control Panel ← Mouse ← Pointers ← Browse.',
    },
    {
      num: '03',
      title: 'تثبيت تلقائي للحالات الـ 15 وتأثير السوط الاختياري',
      detail:
        'يُثبّت المثبت ملفات .cur و .ani للـ 15 حالة مع خيار تفعيل مرافق السوط التفاعلي لسطح المكتب على حزم السوط الجلدي الأسطوري.',
    },
    {
      num: '04',
      title: 'استعادة المؤشر الأصلي أو إلغاء التثبيت نظيفاً',
      detail:
        'من شاشة النجاح أو عبر 2-Restore-Windows-Defaults.bat و 3-Uninstall-CursorLegends.bat يمكنك العودة فوراً لمؤشرات Windows الافتراضية.',
    },
  ];

  const activeSteps = osTab === 'win11' ? win11Steps : win10Steps;

  return (
    <section
      id="install-guide"
      className="border-b border-zinc-800/80 bg-[#0D0D10] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Integration Architecture Hub: Browser vs Windows Installer vs Companion */}
        <div>
          <p className="text-xs font-semibold text-red-500">التكامل الكامل بين المتصفح و Windows</p>
          <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
            معاينة داخل المتصفح، ومثبت حقيقي لنظام Windows 10 و 11
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-zinc-400">
            يعمل هذا الموقع بشكل ثابت 100% على GitHub Pages بدون خادم خلفي. ولهذا صممنا ثلاثة مسارات
            واضحة وآمنة تفصل بين التأثيرات داخل المتصفح وتثبيت مؤشرات نظام التشغيل نفسه:
          </p>

          <div className="mt-7 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 1. Browser Preview */}
            <div className="rounded-xl border border-zinc-800 bg-[#121218] p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-950/30">
                    <Globe className="h-5 w-5 text-sky-400" />
                  </span>
                  <span className="font-mono-tech text-[11px] text-sky-400">BROWSER ONLY</span>
                </div>
                <h3 className="text-base font-bold text-white">1. معاينة مباشرة داخل الموقع</h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  تطبيق فوري للمؤشر عبر CSS وتأثيرات النار والبرق والظل والجليد والسوط الفيزيائي عبر
                  HTML5 Canvas داخل المتصفح فقط دون المساس بنظام ويندوز، مع زر استعادة فوري.
                </p>
              </div>
              <div className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-400">
                لا يحتاج تثبيتاً · يحافظ على النقر والسحب والتمرير وتحديد النصوص بالكامل.
              </div>
            </div>

            {/* 2. Separate Windows Desktop Installer */}
            <div className="rounded-xl border border-emerald-500/35 bg-[#111516] p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-950/30">
                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  </span>
                  <span className="font-mono-tech text-[11px] text-emerald-400">WINDOWS 10 / 11</span>
                </div>
                <h3 className="text-base font-bold text-white">2. مثبت Windows المستقل</h3>
                <p className="text-xs leading-relaxed text-zinc-300">
                  حزمة تثبيت حقيقية (PowerShell + مصدر EXE و MSI) تطلب موافقتك الصريحة، وتنسخ ملفات{' '}
                  <span className="font-mono-tech text-white">.cur/.ani</span> محلياً لتبقى دائمة حتى بعد
                  إغلاق الموقع، مع نسخة احتياطية تلقائية وخيارات استعادة الافتراضي وإلغاء التثبيت.
                </p>

                {chosenCursor && availableCursors.length > 0 && (
                  <div className="pt-1">
                    <label htmlFor="installer-pack-select" className="block text-[11px] text-zinc-400 mb-1">
                      اختر التصميم المرفق داخل المثبت:
                    </label>
                    <select
                      id="installer-pack-select"
                      value={chosenCursor.id}
                      onChange={(e) => setSelectedPackId(e.target.value)}
                      className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                    >
                      {availableCursors.slice(0, 24).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nameAr} — {c.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {chosenCursor && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      void startUseThisCursorFlow({ cursor: chosenCursor });
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    <span dir="ltr">USE THIS CURSOR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void downloadWindowsInstallerBundle(chosenCursor);
                      onNotify?.(`تم بدء تجهيز مثبت Windows لـ ${chosenCursor.nameAr}.`);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/45 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>تحميل مثبت Windows + الحزمة مجاناً (.zip)</span>
                  </button>
                </div>
              )}
            </div>

            {/* 3. Optional Windows Companion App */}
            <div className="rounded-xl border border-purple-500/30 bg-[#121119] p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-purple-500/40 bg-purple-950/30">
                    <Layers className="h-5 w-5 text-purple-400" />
                  </span>
                  <span className="font-mono-tech text-[11px] text-purple-400">OPTIONAL OVERLAY</span>
                </div>
                <h3 className="text-base font-bold text-white">3. تطبيق المرافق لتأثيرات سطح المكتب</h3>
                <p className="text-xs leading-relaxed text-zinc-300">
                  تطبيق مرافق اختياري خفيف (<span className="font-mono-tech text-zinc-100">.NET 8 Win32</span>)
                  يعرض تأثيرات النار والبرق والظل والجليد والسوط الجلدي عبر سطح المكتب بالكامل مع
                  إعدادات شريط المهام وصوت اختياري واستهلاك منخفض للمعالج.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  void downloadWindowsCompanionSourceZip();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-purple-500/50 bg-purple-950/35 px-4 py-2.5 text-xs font-semibold text-purple-100 hover:bg-purple-900/45 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-300" />
                <span>تحميل مشروع المرافق Companion (.zip)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Manual / Detailed Windows 10 & 11 Instructions */}
        <div className="pt-4 border-t border-zinc-800/80">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs font-semibold text-red-500">خطوات التثبيت اليدوي والاستعادة</p>
              <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
                تثبيت واستعادة المؤشرات على Windows 10 و Windows 11
              </h3>
            </div>

            {/* OS Switcher */}
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] p-1 self-start">
              <button
                type="button"
                onClick={() => setOsTab('win11')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  osTab === 'win11'
                    ? 'bg-red-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span dir="ltr">Windows 11</span>
              </button>
              <button
                type="button"
                onClick={() => setOsTab('win10')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  osTab === 'win10'
                    ? 'bg-red-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span dir="ltr">Windows 10</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {activeSteps.map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-zinc-800 bg-[#121216] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="font-mono-tech text-2xl font-bold text-red-500 tabular-nums">
                    {step.num}
                  </div>
                  <h4 className="mt-3 text-base font-semibold text-white">{step.title}</h4>
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{step.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#121216] px-6 py-4">
            <div className="text-xs text-zinc-300">
              <span className="font-semibold text-white">اختصار سريع لكلا النظامين:</span> اضغط{' '}
              <kbd
                dir="ltr"
                className="mx-1 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono-tech text-[11px] text-zinc-200"
              >
                Win + R
              </kbd>{' '}
              واكتب الأمر التالي لفتح إعدادات المؤشرات مباشرة:
            </div>

            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 font-mono-tech text-xs text-zinc-100 hover:border-red-500 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
              dir="ltr"
            >
              <span>main.cpl</span>
              {copiedCmd ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
