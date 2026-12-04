import type { CursorDesign } from '../data/cursors';
import {
  BinaryValidationResult,
  formatFileSize,
  sanitizeDownloadFilename,
  validateAniBinary,
  validateCurBinary,
  validateInfText,
  validateScriptText,
  validateZipBinary,
} from './cursorValidation';

export type DownloadFormat = 'cur' | 'ani' | 'zip' | 'inf' | 'ps1';
export type DownloadStatus = 'preparing' | 'downloading' | 'verifying' | 'success' | 'error';

export interface DownloadTaskState {
  id: string;
  key: string;
  filename: string;
  format: DownloadFormat;
  status: DownloadStatus;
  progress: number;
  bytes: number;
  formattedSize: string;
  verificationDetail?: string;
  downloadedBytes?: Uint8Array;
  mimeType?: string;
  zipEntries?: { name: string; size: number }[];
  cursorRef?: CursorDesign;
  isInstallerBundle?: boolean;
  isWhipPack?: boolean;
  errorMessage?: string;
  retryFn?: () => Promise<DownloadResult>;
  alternativeLabel?: string;
  alternativeFn?: () => Promise<DownloadResult>;
  dismissed: boolean;
}

export interface DownloadResult {
  ok: boolean;
  duplicateIgnored?: boolean;
  filename: string;
  bytes: number;
  formattedSize: string;
  error?: string;
}

type Listener = (task: DownloadTaskState | null) => void;
type OpenerListener = (task: DownloadTaskState | null) => void;

class ZeroErrorDownloadManager {
  private currentTask: DownloadTaskState | null = null;
  private inspectedTask: DownloadTaskState | null = null;
  private activeKeys = new Set<string>();
  private listeners = new Set<Listener>();
  private openerListeners = new Set<OpenerListener>();
  private autoHideTimer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.currentTask);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeOpener(listener: OpenerListener): () => void {
    this.openerListeners.add(listener);
    listener(this.inspectedTask);
    return () => {
      this.openerListeners.delete(listener);
    };
  }

  getTask(): DownloadTaskState | null {
    return this.currentTask;
  }

  openDownloadedPackage(task?: DownloadTaskState | null): void {
    const target = task ?? this.currentTask;
    if (!target || target.status !== 'success') return;
    this.inspectedTask = target;
    for (const l of this.openerListeners) {
      l(this.inspectedTask);
    }
  }

  closePackageOpener(): void {
    this.inspectedTask = null;
    for (const l of this.openerListeners) {
      l(null);
    }
  }

  dismiss(): void {
    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }
    if (this.currentTask) {
      this.currentTask = { ...this.currentTask, dismissed: true };
      this.emit();
    }
  }

  private emit(): void {
    for (const l of this.listeners) {
      l(this.currentTask);
    }
  }

  private scheduleAutoHide(): void {
    if (this.autoHideTimer) clearTimeout(this.autoHideTimer);
    this.autoHideTimer = setTimeout(() => {
      if (this.currentTask && this.currentTask.status === 'success') {
        this.currentTask = { ...this.currentTask, dismissed: true };
        this.emit();
      }
    }, 12000);
  }

  private updateTask(patch: Partial<DownloadTaskState>): void {
    if (!this.currentTask) return;
    this.currentTask = { ...this.currentTask, ...patch };
    this.emit();
  }

  isBusy(key: string): boolean {
    return this.activeKeys.has(key);
  }

  async runTask(opts: {
    key: string;
    filename: string;
    format: DownloadFormat;
    cursorRef?: CursorDesign;
    isInstallerBundle?: boolean;
    isWhipPack?: boolean;
    producer: (reportProgress: (pct: number, bytesSoFar?: number) => void) => Promise<{
      bytes: Uint8Array;
      mimeType: string;
      validation: BinaryValidationResult;
    }>;
    alternativeLabel?: string;
    alternativeFn?: () => Promise<DownloadResult>;
  }): Promise<DownloadResult> {
    const cleanFilename = sanitizeDownloadFilename(opts.filename);

    if (this.activeKeys.has(opts.key)) {
      return {
        ok: false,
        duplicateIgnored: true,
        filename: cleanFilename,
        bytes: 0,
        formattedSize: '0 B',
        error: 'التحميل قيد التنفيذ بالفعل',
      };
    }

    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }

    const taskId = `dl-${++this.seq}`;
    this.activeKeys.add(opts.key);
    this.currentTask = {
      id: taskId,
      key: opts.key,
      filename: cleanFilename,
      format: opts.format,
      status: 'preparing',
      progress: 8,
      bytes: 0,
      formattedSize: '...',
      cursorRef: opts.cursorRef,
      isInstallerBundle: opts.isInstallerBundle,
      isWhipPack: opts.isWhipPack,
      dismissed: false,
      retryFn: () => this.runTask(opts),
      alternativeLabel: opts.alternativeLabel,
      alternativeFn: opts.alternativeFn,
    };
    this.emit();

    try {
      const { bytes, mimeType, validation } = await opts.producer((pct, bytesSoFar) => {
        if (this.currentTask?.id !== taskId) return;
        this.updateTask({
          status: pct >= 88 ? 'verifying' : 'downloading',
          progress: Math.max(8, Math.min(96, Math.round(pct))),
          bytes: bytesSoFar ?? this.currentTask.bytes,
          formattedSize: bytesSoFar ? formatFileSize(bytesSoFar) : this.currentTask.formattedSize,
        });
      });

      if (this.currentTask?.id === taskId) {
        this.updateTask({
          status: 'verifying',
          progress: 96,
          bytes: bytes.length,
          formattedSize: formatFileSize(bytes.length),
        });
      }

      if (!bytes || bytes.length === 0) {
        throw new Error('الملف الناتج فارغ (0 بايت). تم إلغاء التحميل حمايةً لك.');
      }
      if (!validation.valid) {
        throw new Error(validation.reason || 'فشل التحقق من سلامة الملف وتوافقه مع Windows.');
      }

      const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
      if (blob.size !== bytes.length || blob.size === 0) {
        throw new Error('تعذر إنشاء حزمة البيانات داخل المتصفح.');
      }

      triggerAnchorBlobDownload(blob, cleanFilename);

      const formatted = formatFileSize(bytes.length);
      if (this.currentTask?.id === taskId) {
        this.updateTask({
          status: 'success',
          progress: 100,
          bytes: bytes.length,
          formattedSize: formatted,
          verificationDetail: validation.details,
          downloadedBytes: bytes,
          mimeType,
          zipEntries: validation.entries,
          errorMessage: undefined,
        });
        this.scheduleAutoHide();
      }

      return {
        ok: true,
        filename: cleanFilename,
        bytes: bytes.length,
        formattedSize: formatted,
      };
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'حدث خطأ غير متوقع أثناء تجهيز الملف للتحميل.';

      if (this.currentTask?.id === taskId) {
        this.updateTask({
          status: 'error',
          progress: 0,
          errorMessage: message,
        });
      }

      return {
        ok: false,
        filename: cleanFilename,
        bytes: 0,
        formattedSize: '0 B',
        error: message,
      };
    } finally {
      this.activeKeys.delete(opts.key);
    }
  }
}

export const downloadManager = new ZeroErrorDownloadManager();

export function supportsFileSavePicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function'
  );
}

export async function saveTaskToChosenFolder(
  task: DownloadTaskState
): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> {
  if (!task.downloadedBytes || task.downloadedBytes.length === 0) {
    return { ok: false, error: 'بيانات الملف غير متوفرة حالياً.' };
  }
  const pickerFn = (
    window as unknown as {
      showSaveFilePicker?: (options?: {
        suggestedName?: string;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{
        createWritable: () => Promise<{
          write: (data: BufferSource) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    }
  ).showSaveFilePicker;

  if (!pickerFn) {
    return { ok: false, error: 'المتصفح لا يدعم نافذة اختيار المجلد مباشرة.' };
  }

  try {
    const ext = `.${task.format}`;
    const handle = await pickerFn({
      suggestedName: task.filename,
      types: [
        {
          description: `CURSOR LEGENDS (${ext.toUpperCase()})`,
          accept: {
            [task.mimeType || 'application/octet-stream']: [ext],
          },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(new Uint8Array(task.downloadedBytes));
    await writable.close();
    return { ok: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true };
    }
    return {
      ok: false,
      error: 'تعذر الحفظ عبر نافذة المجلدات — يمكنك فتح الملف مباشرة من مجلد التنزيلات (Downloads).',
    };
  }
}

function triggerAnchorBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') {
    throw new Error('بيئة المتصفح غير متوفرة لبدء التحميل.');
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }
}

export function resolveStaticAssetUrl(relativePath: string): string {
  if (
    relativePath.startsWith('blob:') ||
    relativePath.startsWith('data:') ||
    relativePath.startsWith('http://') ||
    relativePath.startsWith('https://')
  ) {
    return relativePath;
  }
  const clean = relativePath.replace(/^\.?\//, '');
  if (typeof window !== 'undefined') {
    return new URL(clean, window.location.href).toString();
  }
  return relativePath;
}

export async function fetchStaticBinaryWithProgress(
  url: string,
  onProgress: (pct: number, bytesSoFar: number) => void
): Promise<Uint8Array> {
  const resolved = resolveStaticAssetUrl(url);
  const response = await fetch(resolved);

  if (!response.ok) {
    throw new Error(`الملف غير متوفر على الخادم (HTTP ${response.status}).`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error('استجاب الخادم بصفحة HTML بدلاً من ملف المؤشر المطلوب (404 Fallback).');
  }

  const totalHeader = response.headers.get('content-length');
  const totalBytes = totalHeader ? Number(totalHeader) : 0;

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length > 0) {
        chunks.push(value);
        received += value.length;
        const pct =
          totalBytes > 0
            ? 15 + Math.min(72, Math.round((received / totalBytes) * 72))
            : Math.min(82, 20 + Math.round(received / 2048));
        onProgress(pct, received);
      }
    }

    const out = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  const buffer = await response.arrayBuffer();
  const out = new Uint8Array(buffer);
  onProgress(85, out.length);
  return out;
}

export function validateByFormat(
  format: DownloadFormat,
  bytes: Uint8Array
): BinaryValidationResult {
  if (format === 'cur') return validateCurBinary(bytes);
  if (format === 'ani') return validateAniBinary(bytes);
  if (format === 'zip') return validateZipBinary(bytes, { verifyContainedCursors: true });
  const text = new TextDecoder().decode(bytes);
  if (format === 'inf') return validateInfText(text);
  return validateScriptText(text);
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}
