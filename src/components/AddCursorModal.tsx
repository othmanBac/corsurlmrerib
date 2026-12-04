import React, { useRef, useState } from 'react';
import { Crosshair, Upload, X } from 'lucide-react';
import {
  CATEGORY_DEFINITIONS,
  CursorCategory,
  CursorDesign,
} from '../data/cursors';
import { CursorImageFrame, encodeCurFile } from '../utils/cursorBinary';
import { validateCurBinary } from '../utils/cursorValidation';

interface AddCursorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCursor: (newCursor: CursorDesign) => void;
}

export const AddCursorModal: React.FC<AddCursorModalProps> = ({
  isOpen,
  onClose,
  onAddCursor,
}) => {
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [category, setCategory] = useState<CursorCategory>('minimal');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [hotspotX, setHotspotX] = useState(4);
  const [hotspotY, setHotspotY] = useState(4);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleHotspotPick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0, Math.min(63, Math.round(((e.clientX - rect.left) / rect.width) * 64)));
    const ry = Math.max(0, Math.min(63, Math.round(((e.clientY - rect.top) / rect.height) * 64)));
    setHotspotX(rx);
    setHotspotY(ry);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() || !nameEn.trim()) {
      setErrorMsg('يرجى إدخال اسم المؤشر بالعربية والإنجليزية.');
      return;
    }
    if (!previewDataUrl) {
      setErrorMsg('يرجى رفع صورة أو أيقونة (PNG / SVG) لتحويلها إلى ملف .cur حقيقي.');
      return;
    }

    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('تعذر قراءة الصورة المرفوعة.'));
        img.src = previewDataUrl;
      });

      const sizes = [32, 48, 64];
      const frames: CursorImageFrame[] = sizes.map((sz) => {
        const c = document.createElement('canvas');
        c.width = sz;
        c.height = sz;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.clearRect(0, 0, sz, sz);
        ctx.drawImage(img, 0, 0, sz, sz);
        const data = ctx.getImageData(0, 0, sz, sz).data;
        const scale = sz / 64;
        return {
          width: sz,
          height: sz,
          hotspotX: Math.round(hotspotX * scale),
          hotspotY: Math.round(hotspotY * scale),
          rgba: data,
        };
      });

      const curBytes = encodeCurFile(frames);
      const curCheck = validateCurBinary(curBytes);
      if (!curCheck.valid) {
        throw new Error(curCheck.reason || 'ملف .cur الناتج غير متوافق مع Windows.');
      }
      const curBlob = new Blob([new Uint8Array(curBytes)], { type: 'application/octet-stream' });
      const curBlobUrl = URL.createObjectURL(curBlob);

      // Also build normalized 64x64 PNG dataUrl for persistent localStorage preview
      const normCanvas = document.createElement('canvas');
      normCanvas.width = 64;
      normCanvas.height = 64;
      const nCtx = normCanvas.getContext('2d');
      nCtx?.drawImage(img, 0, 0, 64, 64);
      const normalizedDataUrl = normCanvas.toDataURL('image/png');

      const catDef = CATEGORY_DEFINITIONS.find((c) => c.id === category);
      const slug =
        nameEn
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `custom-${Date.now()}`;

      const newCursor: CursorDesign = {
        id: `custom-${Date.now()}`,
        slug,
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        category,
        categoryLabelAr: catDef?.labelAr ?? 'مؤشر مخصص',
        categoryLabelEn: catDef?.labelEn ?? 'Custom Cursors',
        descriptionAr:
          descriptionAr.trim() || 'مؤشر مخصص تم إنشاؤه وتصديره بصيغة Windows .cur متعددة الدقات.',
        craftNotesAr: `تم إنشاؤه محلياً بنقطة ارتكاز (${hotspotX}, ${hotspotY}) ودقات 32×32 و 48×48 و 64×64.`,
        format: 'cur',
        hotspotX,
        hotspotY,
        resolutions: '32×32 · 48×48 · 64×64',
        fileSizeCurKb: Math.max(1, Math.round(curBytes.length / 1024)),
        downloadsCount: 1,
        rating: 5.0,
        ratingCount: 1,
        releaseOrder: 999,
        isNew: true,
        visual: {
          silhouette: 'arrow',
          primaryHex: '#18181B',
          secondaryHex: '#3F3F46',
          accentHex: '#EF4444',
          motif: 'none',
        },
        customDataUrl: normalizedDataUrl,
        customCurBlobUrl: curBlobUrl,
      };

      onAddCursor(newCursor);
      setNameAr('');
      setNameEn('');
      setDescriptionAr('');
      setPreviewDataUrl('');
      onClose();
    } catch {
      setErrorMsg('حدث خطأ أثناء تحويل الصورة إلى ملف .cur. تأكد من صلاحية الملف.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-cursor-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-zinc-800 bg-[#121216] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 id="add-cursor-title" className="font-display text-lg font-bold text-white">
              إضافة مؤشر جديد وتصديره بصيغة (.cur)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              ارفع أي تصميم PNG أو SVG، حدد نقطة النقر، وأضفه فوراً إلى الكتالوج مع ملف Windows جاهز للتحميل.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Image upload + interactive hotspot picker */}
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-2">
                صورة المؤشر ونقطة النقر (Hotspot)
              </label>

              <div
                onClick={previewDataUrl ? handleHotspotPick : () => fileInputRef.current?.click()}
                className="relative flex h-52 w-full cursor-crosshair items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-700 cursor-checker-dark hover:border-red-500/70 transition-colors"
              >
                {previewDataUrl ? (
                  <>
                    <img
                      src={previewDataUrl}
                      alt="معاينة المؤشر المرفوع"
                      className="h-40 w-40 object-contain pointer-events-none select-none"
                    />
                    <div
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                      style={{
                        left: `${(hotspotX / 64) * 100}%`,
                        top: `${(hotspotY / 64) * 100}%`,
                      }}
                    >
                      <Crosshair className="h-6 w-6 text-red-500" />
                    </div>
                  </>
                ) : (
                  <div className="text-center px-4">
                    <Upload className="mx-auto h-7 w-7 text-zinc-500" />
                    <p className="mt-2 text-xs font-medium text-zinc-300">
                      اضغط لاختيار صورة (PNG / SVG / WebP)
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      يفضّل خلفية شفافة بحجم مربع
                    </p>
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/svg+xml,image/webp,image/jpeg"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-red-400 hover:text-red-300 underline underline-offset-4"
                >
                  {previewDataUrl ? 'تغيير الصورة' : 'استعراض الملفات'}
                </button>
                <span className="font-mono-tech tabular-nums" dir="ltr">
                  Hotspot: ({hotspotX}, {hotspotY})
                </span>
              </div>
            </div>

            {/* Metadata Inputs */}
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  اسم المؤشر (بالعربية)
                </label>
                <input
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder="مثال: سيف الكريستال الأحمر"
                  className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  الاسم بالإنجليزية (لإسم الملف)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Red Crystal Blade"
                  className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">التصنيف</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CursorCategory)}
                  className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
                >
                  {CATEGORY_DEFINITIONS.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelAr} ({c.labelEn})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  وصف مختصر (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                  placeholder="وصف شكل المؤشر وتفاصيله..."
                  className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-red-400" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-md bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
            >
              حفظ وإضافة للكتالوج
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
