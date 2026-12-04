import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  Monitor,
  MousePointer2,
  Palette,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  COMPLETE_COLLECTIONS,
  CursorDesign,
  CursorStateKind,
  CursorVisualStyleId,
  STATE_LABELS,
  VISUAL_STYLES,
} from '../data/cursors';
import {
  downloadCustomSchemeInstallerBundle,
  downloadCustomSchemeZip,
  getLiveCssCursorValue,
  SchemeStateAssignment,
  triggerCursorDownload,
} from '../utils/cursorBrowserPreview';
import { startUseThisCursorFlow } from '../utils/windowsBridge';
import { CursorCanvasPreview } from './CursorCanvasPreview';

interface AllStatesStudioSectionProps {
  cursors: CursorDesign[];
  onApplyFullScheme: (
    labelAr: string,
    assignments: Record<CursorStateKind, SchemeStateAssignment>,
    primaryStyle: CursorVisualStyleId
  ) => void;
  onResetScheme: () => void;
  hasActiveScheme: boolean;
  onDownloadNotify: (msg: string) => void;
}

export const AllStatesStudioSection: React.FC<AllStatesStudioSectionProps> = ({
  cursors,
  onApplyFullScheme,
  onResetScheme,
  hasActiveScheme,
  onDownloadNotify,
}) => {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    COMPLETE_COLLECTIONS[0].id
  );
  const [globalStyleId, setGlobalStyleId] = useState<CursorVisualStyleId>(
    COMPLETE_COLLECTIONS[0].defaultStyle
  );
  const [editingState, setEditingState] = useState<CursorStateKind | null>(null);
  const [stateOverrides, setStateOverrides] = useState<
    Partial<Record<CursorStateKind, { cursorId?: string; styleId?: CursorVisualStyleId }>>
  >({});

  const selectedCollection = useMemo(
    () =>
      COMPLETE_COLLECTIONS.find((c) => c.id === selectedCollectionId) ?? COMPLETE_COLLECTIONS[0],
    [selectedCollectionId]
  );

  const baseCursor = useMemo(
    () => cursors.find((c) => c.id === selectedCollection.cursorId) ?? cursors[0],
    [cursors, selectedCollection]
  );

  const assignments = useMemo(() => {
    const out = {} as Record<CursorStateKind, SchemeStateAssignment>;
    for (const st of STATE_LABELS) {
      const ov = stateOverrides[st.id];
      const resolvedCursor =
        (ov?.cursorId ? cursors.find((c) => c.id === ov.cursorId) : null) ?? baseCursor;
      const resolvedStyle = ov?.styleId ?? globalStyleId;
      out[st.id] = { cursor: resolvedCursor, styleId: resolvedStyle };
    }
    return out;
  }, [baseCursor, cursors, globalStyleId, stateOverrides]);

  const overrideCount = Object.keys(stateOverrides).length;

  const handleSelectCollection = (colId: string) => {
    const found = COMPLETE_COLLECTIONS.find((c) => c.id === colId);
    if (!found) return;
    setSelectedCollectionId(found.id);
    setGlobalStyleId(found.defaultStyle);
    setStateOverrides({});
    setEditingState(null);
  };

  const handleOverrideState = (
    stateId: CursorStateKind,
    patch: { cursorId?: string; styleId?: CursorVisualStyleId }
  ) => {
    setStateOverrides((prev) => ({
      ...prev,
      [stateId]: {
        cursorId: patch.cursorId ?? prev[stateId]?.cursorId ?? baseCursor.id,
        styleId: patch.styleId ?? prev[stateId]?.styleId ?? globalStyleId,
      },
    }));
  };

  const clearMixOverrides = () => {
    setStateOverrides({});
    setEditingState(null);
  };

  const schemeSlug = `${selectedCollection.id}-${globalStyleId}`;

  return (
    <section
      id="all-states-studio"
      className="border-b border-zinc-800/80 bg-[#09090E] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-purple-400">
              15 حالة ويندوز · 9 أساليب بصرية · 10 مجموعات متكاملة
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
              استوديو حالات الماوس الـ 15 الكاملة والمجموعات الفاخرة
            </h2>
            <p className="mt-2 max-w-3xl text-sm text-zinc-400">
              خصص تجربة الماوس بالكامل وليس السهم العادي فقط. عاين جميع الحالات الـ 15 مباشرة، بدّل
              بين 9 أساليب بصرية، أو امزج تصاميم مختلفة لكل حالة ثم حمّل حزمة Windows كاملة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onApplyFullScheme(
                  `${selectedCollection.titleAr}`,
                  assignments,
                  globalStyleId
                )
              }
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-red-600 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              <span>تطبيق التشكيلة الـ 15 على الموقع</span>
            </button>

            {hasActiveScheme && (
              <button
                type="button"
                onClick={onResetScheme}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:border-red-500 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-red-400" />
                <span>استعادة الافتراضي</span>
              </button>
            )}
          </div>
        </div>

        {/* 10 Complete Collections Picker */}
        <div>
          <div className="text-xs font-semibold text-zinc-300 mb-3">
            1. اختر مجموعة كاملة (تشمل الـ 15 حالة متناسقة):
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {COMPLETE_COLLECTIONS.map((col) => {
              const colCursor = cursors.find((c) => c.id === col.cursorId) ?? baseCursor;
              const isSelected = col.id === selectedCollectionId;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => handleSelectCollection(col.id)}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 text-right transition-all ${
                    isSelected
                      ? 'border-red-500 bg-red-600/12 text-white shadow-[0_0_20px_rgba(239,68,68,0.18)]'
                      : 'border-zinc-800 bg-[#111118] text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-800 cursor-checker-dark">
                    <CursorCanvasPreview
                      cursor={colCursor}
                      size={36}
                      animate={isSelected}
                      styleId={col.defaultStyle}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{col.titleAr}</div>
                    <div className="truncate font-mono-tech text-[10px] text-zinc-500" dir="ltr">
                      {col.titleEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 9 Visual Styles Strip */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#101017] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Palette className="h-4 w-4 text-purple-400" />
              <span>2. الأسلوب البصري الشامل (9 أساليب لكل الحالات الـ 15):</span>
            </div>
            {overrideCount > 0 && (
              <button
                type="button"
                onClick={clearMixOverrides}
                className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 underline underline-offset-4"
              >
                <RotateCcw className="h-3 w-3" />
                <span>إلغاء التخصيصات الفردية ({overrideCount})</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {VISUAL_STYLES.map((st) => {
              const active = globalStyleId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setGlobalStyleId(st.id)}
                  title={st.descriptionAr}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-white/70 bg-zinc-800 text-white'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: st.badgeColor }}
                  />
                  <span>{st.labelAr}</span>
                  <span className="font-mono-tech text-[10px] text-zinc-500" dir="ltr">
                    {st.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* All 15 Windows Mouse States Matrix */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="text-xs font-semibold text-zinc-300">
              3. معاينة وتخصيص كل حالة من حالات الماوس الـ 15 (مرّر الفأرة على أي بطاقة لتجربتها فوراً):
            </div>
            <span className="text-[11px] text-zinc-400">
              اضغط &quot;تبديل التصميم&quot; على أي حالة لمزج تصاميم وأساليب مختلفة بحرية
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {STATE_LABELS.map((st) => {
              const assign = assignments[st.id];
              const isOverridden = Boolean(stateOverrides[st.id]);
              const isEditing = editingState === st.id;
              const liveCss = getLiveCssCursorValue(assign.cursor, st.id, 48, assign.styleId);
              const dlExt: 'cur' | 'ani' =
                st.id === 'normal'
                  ? assign.cursor.format === 'ani'
                    ? 'ani'
                    : 'cur'
                  : st.ext;

              return (
                <div
                  key={st.id}
                  style={{ cursor: liveCss }}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${
                    isEditing
                      ? 'border-purple-500 bg-purple-950/15'
                      : isOverridden
                      ? 'border-amber-500/60 bg-[#13111B]'
                      : 'border-zinc-800/90 bg-[#111118] hover:border-zinc-600'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{st.labelAr}</div>
                        <div className="font-mono-tech text-[10px] text-zinc-500 truncate" dir="ltr">
                          {st.labelEn} · {st.registryKey}
                        </div>
                      </div>
                      <span className="font-mono-tech text-[10px] text-sky-400 shrink-0" dir="ltr">
                        .{dlExt}
                      </span>
                    </div>

                    <div className="my-3 flex h-20 items-center justify-center rounded-lg border border-zinc-800/80 cursor-checker-dark">
                      <CursorCanvasPreview
                        cursor={assign.cursor}
                        size={60}
                        animate
                        stateKind={st.id}
                        styleId={assign.styleId}
                      />
                    </div>

                    <div className="text-[11px] text-zinc-400 truncate mb-2">
                      {assign.cursor.nameAr}
                      {assign.styleId !== 'original' ? ` · ${assign.styleId}` : ''}
                    </div>
                  </div>

                  {/* Mix & Match Inline Drawer */}
                  {isEditing && (
                    <div
                      className="mb-2.5 space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/90 p-2"
                      style={{ cursor: 'auto' }}
                    >
                      <select
                        value={assign.cursor.id}
                        onChange={(e) =>
                          handleOverrideState(st.id, { cursorId: e.target.value })
                        }
                        aria-label={`اختر تصميماً لحالة ${st.labelAr}`}
                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 focus:border-purple-500 focus:outline-none"
                      >
                        {cursors.slice(0, 40).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameAr}
                          </option>
                        ))}
                      </select>
                      <select
                        value={assign.styleId}
                        onChange={(e) =>
                          handleOverrideState(st.id, {
                            styleId: e.target.value as CursorVisualStyleId,
                          })
                        }
                        aria-label={`اختر أسلوباً لحالة ${st.labelAr}`}
                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 focus:border-purple-500 focus:outline-none"
                      >
                        {VISUAL_STYLES.map((vs) => (
                          <option key={vs.id} value={vs.id}>
                            {vs.labelAr} ({vs.labelEn})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-2 border-t border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => setEditingState(isEditing ? null : st.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        isEditing
                          ? 'border-purple-500 bg-purple-600/20 text-purple-200'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      {isEditing ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>تم</span>
                        </>
                      ) : (
                        <>
                          <Sliders className="h-3 w-3" />
                          <span>تخصيص</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void triggerCursorDownload(assign.cursor, dlExt, st.id, assign.styleId);
                      }}
                      title={`تحميل ملف .${dlExt} لهذه الحالة`}
                      className="inline-flex items-center justify-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-600 transition-colors"
                    >
                      <Download className="h-3 w-3" />
                      <span>.{dlExt}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Complete 15-State Package & Installer Bar */}
        <div className="rounded-xl border border-zinc-800 bg-[#111118] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-bold text-white">
              حزمة التثبيت الشاملة: {selectedCollection.titleAr}
              {overrideCount > 0 ? ` (+ ${overrideCount} تخصيصات مدمجة)` : ''}
            </div>
            <p className="text-xs text-zinc-400">
              تشمل جميع الملفات الـ 15 المعاينة أعلاه بصيغ <span className="font-mono-tech text-zinc-200">.cur</span> و{' '}
              <span className="font-mono-tech text-zinc-200">.ani</span> مع ملف <span className="font-mono-tech text-zinc-200">Install-Scheme.inf</span> وأدوات الاستعادة التلقائية لنظام Windows 10/11.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                void startUseThisCursorFlow({
                  cursor: assignments.normal.cursor,
                  styleId: globalStyleId,
                  customSchemeSlug: schemeSlug,
                  customSchemeTitleEn: selectedCollection.titleEn,
                  customAssignments: assignments,
                });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span dir="ltr">USE THIS CURSOR</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void downloadCustomSchemeZip(schemeSlug, selectedCollection.titleEn, assignments);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>تحميل الحزمة الكاملة الـ 15 حالة (.zip)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void downloadCustomSchemeInstallerBundle(
                  schemeSlug,
                  selectedCollection.titleEn,
                  assignments
                );
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/45 bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/45 transition-colors whitespace-nowrap shrink-0"
            >
              <Monitor className="h-3.5 w-3.5 text-emerald-400" />
              <span>مثبت Windows للـ 15 حالة (.zip)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
