import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import { CATEGORY_DEFINITIONS, CursorCategory } from '../data/cursors';

export interface CursorDesignRequest {
  id: string;
  title: string;
  category: CursorCategory;
  reference: string;
  notes: string;
  createdAt: string;
}

interface RequestCursorModalProps {
  isOpen: boolean;
  onClose: () => void;
  requests: CursorDesignRequest[];
  onSubmitRequest: (req: CursorDesignRequest) => void;
}

export const RequestCursorModal: React.FC<RequestCursorModalProps> = ({
  isOpen,
  onClose,
  requests,
  onSubmitRequest,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CursorCategory>('anime');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('يرجى كتابة اسم التصميم أو الشخصية المطلوبة.');
      return;
    }

    onSubmitRequest({
      id: `req-${Date.now()}`,
      title: title.trim(),
      category,
      reference: reference.trim() || 'مخصص',
      notes: notes.trim(),
      createdAt: new Date().toLocaleDateString('ar-EG'),
    });

    setTitle('');
    setReference('');
    setNotes('');
    setErrorMsg('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-cursor-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-zinc-800 bg-[#111118] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 id="request-cursor-title" className="font-display text-lg font-bold text-white">
              طلب تصميم Cursor جديد
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              اطلب شخصية أنمي، سلاح، أو مؤشر لعبة غير موجود وسنضيفه في التحديثات القادمة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              اسم المؤشر أو الشخصية المطلوبة
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: سيف ليفاي أكرمان / مؤشر Madara Uchiha"
              className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">التصنيف</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CursorCategory)}
                className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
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
                الأنمي أو اللعبة (اختياري)
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="مثال: Attack on Titan / Valorant"
                className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              تفاصيل الألوان والحركة المطلوبة
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="صف الألوان المفضلة، أو ما إذا كنت تريده بصيغة .ani متحركة..."
              className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-purple-500 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-400" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              <span>إرسال الطلب</span>
            </button>
          </div>
        </form>

        {/* Submitted Requests History */}
        {requests.length > 0 && (
          <div className="mt-6 border-t border-zinc-800 pt-4">
            <h3 className="text-xs font-semibold text-zinc-300 mb-3">
              الطلبات المسجلة ({requests.length})
            </h3>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{r.title}</div>
                    <div className="text-zinc-400 mt-0.5">
                      {r.reference} · {r.createdAt}
                    </div>
                  </div>
                  <span className="text-sky-400 font-medium">قيد المراجعة</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
