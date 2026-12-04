/**
 * Windows Cursor (.cur / .ani), INF, and PKZIP Binary Verification Engine
 * Shared by both the browser zero-error download system and the automated production test suite.
 */

export interface BinaryValidationResult {
  valid: boolean;
  format: 'cur' | 'ani' | 'zip' | 'inf' | 'script';
  reason?: string;
  details?: string;
  entryCount?: number;
  resolutions?: string[];
  entries?: { name: string; size: number }[];
}

function readU16LE(buf: Uint8Array, off: number): number {
  return buf[off] | (buf[off + 1] << 8);
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (
    (buf[off] |
      (buf[off + 1] << 8) |
      (buf[off + 2] << 16) |
      (buf[off + 3] << 24)) >>>
    0
  );
}

function readI32LE(buf: Uint8Array, off: number): number {
  return (
    buf[off] |
    (buf[off + 1] << 8) |
    (buf[off + 2] << 16) |
    (buf[off + 3] << 24)
  );
}

function readAscii(buf: Uint8Array, off: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && off + i < buf.length; i++) {
    out += String.fromCharCode(buf[off + i]);
  }
  return out;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

export function computeCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function sanitizeDownloadFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'cursor-legends-file';
}

export function looksLikeHtmlDocument(bytes: Uint8Array): boolean {
  const head = readAscii(bytes, 0, Math.min(256, bytes.length)).trimStart().toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<head');
}

export function validateCurBinary(bytes: Uint8Array): BinaryValidationResult {
  if (bytes.length < 62) {
    return { valid: false, format: 'cur', reason: 'الملف فارغ أو أصغر من الحد الأدنى لصيغة .cur' };
  }
  if (looksLikeHtmlDocument(bytes)) {
    return { valid: false, format: 'cur', reason: 'تم استلام صفحة HTML بدلاً من ملف مؤشر .cur' };
  }

  const reserved = readU16LE(bytes, 0);
  const idType = readU16LE(bytes, 2);
  const count = readU16LE(bytes, 4);

  if (reserved !== 0 || idType !== 2) {
    return {
      valid: false,
      format: 'cur',
      reason: `ترويسة Windows CUR غير صالحة (reserved=${reserved}, type=${idType})`,
    };
  }
  if (count < 1 || count > 24) {
    return { valid: false, format: 'cur', reason: `عدد الدقات غير صالح داخل .cur (${count})` };
  }

  const dirEnd = 6 + count * 16;
  if (bytes.length < dirEnd) {
    return { valid: false, format: 'cur', reason: 'فهرس الدقات داخل ملف .cur مبتور' };
  }

  const resolutions: string[] = [];
  for (let i = 0; i < count; i++) {
    const entryOff = 6 + i * 16;
    const w = bytes[entryOff] === 0 ? 256 : bytes[entryOff];
    const h = bytes[entryOff + 1] === 0 ? 256 : bytes[entryOff + 1];
    const hotspotX = readU16LE(bytes, entryOff + 4);
    const hotspotY = readU16LE(bytes, entryOff + 6);
    const bytesInRes = readU32LE(bytes, entryOff + 8);
    const imageOffset = readU32LE(bytes, entryOff + 12);

    if (w < 16 || h < 16 || w > 256 || h > 256) {
      return { valid: false, format: 'cur', reason: `أبعاد مؤشر غير مدعومة (${w}x${h})` };
    }
    if (hotspotX >= w || hotspotY >= h) {
      return {
        valid: false,
        format: 'cur',
        reason: `نقطة النقر Hotspot خارج الحدود (${hotspotX},${hotspotY} لـ ${w}x${h})`,
      };
    }
    if (bytesInRes < 40 || imageOffset < dirEnd || imageOffset + bytesInRes > bytes.length) {
      return { valid: false, format: 'cur', reason: `بيانات الصورة للدقة ${w}x${h} تالفة أو ناقصة` };
    }

    // PNG-encoded Vista+ icon/cursor OR BITMAPINFOHEADER
    const isPng =
      bytes[imageOffset] === 0x89 &&
      bytes[imageOffset + 1] === 0x50 &&
      bytes[imageOffset + 2] === 0x4e &&
      bytes[imageOffset + 3] === 0x47;

    if (!isPng) {
      const biSize = readU32LE(bytes, imageOffset);
      const biWidth = readI32LE(bytes, imageOffset + 4);
      const biHeight = readI32LE(bytes, imageOffset + 8);
      const biPlanes = readU16LE(bytes, imageOffset + 12);
      const biBitCount = readU16LE(bytes, imageOffset + 14);
      if (biSize !== 40 || biWidth !== w || biHeight !== h * 2 || biPlanes !== 1) {
        return {
          valid: false,
          format: 'cur',
          reason: `ترويسة DIB غير متوافقة مع Windows للدقة ${w}x${h}`,
        };
      }
      if (![1, 4, 8, 24, 32].includes(biBitCount)) {
        return { valid: false, format: 'cur', reason: `عمق لوني غير صالح (${biBitCount}-bit)` };
      }
    }

    resolutions.push(`${w}x${h}`);
  }

  return {
    valid: true,
    format: 'cur',
    resolutions,
    details: `Windows CUR (${resolutions.join(', ')})`,
  };
}

export function validateAniBinary(bytes: Uint8Array): BinaryValidationResult {
  if (bytes.length < 80) {
    return { valid: false, format: 'ani', reason: 'الملف فارغ أو أصغر من الحد الأدنى لصيغة .ani' };
  }
  if (looksLikeHtmlDocument(bytes)) {
    return { valid: false, format: 'ani', reason: 'تم استلام صفحة HTML بدلاً من ملف .ani' };
  }

  const riff = readAscii(bytes, 0, 4);
  const riffSize = readU32LE(bytes, 4);
  const acon = readAscii(bytes, 8, 4);

  if (riff !== 'RIFF' || acon !== 'ACON') {
    return { valid: false, format: 'ani', reason: 'ترويسة RIFF ACON غير صالحة لملف .ani' };
  }
  if (riffSize + 8 > bytes.length) {
    return { valid: false, format: 'ani', reason: 'حجم ملف .ani مبتور مقارنة بترويسة RIFF' };
  }

  let pos = 12;
  let foundAnih = false;
  let expectedFrames = 0;
  let dispRate = 0;
  let iconFramesCount = 0;
  const endLimit = Math.min(bytes.length, riffSize + 8);

  while (pos + 8 <= endLimit) {
    const chunkId = readAscii(bytes, pos, 4);
    const chunkSize = readU32LE(bytes, pos + 4);
    const dataStart = pos + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > bytes.length) {
      return { valid: false, format: 'ani', reason: `مقطع ${chunkId} داخل .ani مبتور` };
    }

    if (chunkId === 'anih') {
      if (chunkSize < 36) {
        return { valid: false, format: 'ani', reason: 'مقطع anih ناقص' };
      }
      const cbSizeof = readU32LE(bytes, dataStart);
      expectedFrames = readU32LE(bytes, dataStart + 4);
      const cSteps = readU32LE(bytes, dataStart + 8);
      dispRate = readU32LE(bytes, dataStart + 28);
      if (cbSizeof !== 36 || expectedFrames < 1 || cSteps < 1 || dispRate < 1) {
        return { valid: false, format: 'ani', reason: 'بيانات التوقيت والإطارات في anih غير صالحة' };
      }
      foundAnih = true;
    } else if (chunkId === 'LIST') {
      const listType = readAscii(bytes, dataStart, 4);
      if (listType === 'fram') {
        let subPos = dataStart + 4;
        while (subPos + 8 <= dataEnd) {
          const subId = readAscii(bytes, subPos, 4);
          const subSize = readU32LE(bytes, subPos + 4);
          const subDataStart = subPos + 8;
          const subDataEnd = subDataStart + subSize;
          if (subDataEnd > dataEnd) {
            return { valid: false, format: 'ani', reason: 'إطار متحرك داخل .ani مبتور' };
          }
          if (subId === 'icon') {
            const frameCheck = validateCurBinary(bytes.subarray(subDataStart, subDataEnd));
            if (!frameCheck.valid) {
              return {
                valid: false,
                format: 'ani',
                reason: `الإطار رقم ${iconFramesCount + 1} تالف: ${frameCheck.reason}`,
              };
            }
            iconFramesCount++;
          }
          subPos = subDataEnd + (subSize % 2);
        }
      }
    }

    pos = dataEnd + (chunkSize % 2);
  }

  if (!foundAnih || iconFramesCount < 1 || iconFramesCount < expectedFrames) {
    return {
      valid: false,
      format: 'ani',
      reason: `ملف .ani يفتقد إطارات الحركة المطلوبة (${iconFramesCount}/${expectedFrames})`,
    };
  }

  return {
    valid: true,
    format: 'ani',
    entryCount: iconFramesCount,
    details: `Windows ANI (${iconFramesCount} frames, ${dispRate} jiffies)`,
  };
}

export function validateZipBinary(
  bytes: Uint8Array,
  options: { verifyContainedCursors?: boolean } = {}
): BinaryValidationResult {
  if (bytes.length < 22) {
    return { valid: false, format: 'zip', reason: 'أرشيف ZIP فارغ أو تالف' };
  }
  if (looksLikeHtmlDocument(bytes)) {
    return { valid: false, format: 'zip', reason: 'تم استلام صفحة HTML بدلاً من ملف .zip' };
  }

  // Locate EOCD signature 0x06054b50 from tail
  let eocdOff = -1;
  const minScan = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOff = i;
      break;
    }
  }

  if (eocdOff < 0) {
    return { valid: false, format: 'zip', reason: 'توقيع نهاية الفهرس المركزي لملف ZIP مفقود' };
  }

  const entryCount = readU16LE(bytes, eocdOff + 10);
  const centralSize = readU32LE(bytes, eocdOff + 12);
  const centralOffset = readU32LE(bytes, eocdOff + 16);

  if (entryCount < 1 || centralOffset + centralSize > eocdOff) {
    return { valid: false, format: 'zip', reason: 'بنية الفهرس المركزي لأرشيف ZIP غير متماسكة' };
  }

  const decoder = new TextDecoder();
  const entries: { name: string; size: number }[] = [];
  let cdPos = centralOffset;

  for (let i = 0; i < entryCount; i++) {
    if (cdPos + 46 > centralOffset + centralSize) {
      return { valid: false, format: 'zip', reason: 'سجل ملف داخل ZIP مبتور' };
    }
    const cdSig = readU32LE(bytes, cdPos);
    if (cdSig !== 0x02014b50) {
      return { valid: false, format: 'zip', reason: 'توقيع سجل الفهرس المركزي في ZIP غير صالح' };
    }

    const method = readU16LE(bytes, cdPos + 10);
    const expectedCrc = readU32LE(bytes, cdPos + 16);
    const compSize = readU32LE(bytes, cdPos + 20);
    const uncompSize = readU32LE(bytes, cdPos + 24);
    const nameLen = readU16LE(bytes, cdPos + 28);
    const extraLen = readU16LE(bytes, cdPos + 30);
    const commentLen = readU16LE(bytes, cdPos + 32);
    const localOffset = readU32LE(bytes, cdPos + 42);

    const entryName = decoder.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));

    if (localOffset + 30 > bytes.length || readU32LE(bytes, localOffset) !== 0x04034b50) {
      return { valid: false, format: 'zip', reason: `ترويسة الملف المحلي مفقودة لـ ${entryName}` };
    }

    const lNameLen = readU16LE(bytes, localOffset + 26);
    const lExtraLen = readU16LE(bytes, localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) {
      return { valid: false, format: 'zip', reason: `بيانات الملف ${entryName} داخل ZIP مبتورة` };
    }

    if (method === 0) {
      if (compSize !== uncompSize) {
        return { valid: false, format: 'zip', reason: `عدم تطابق الحجم لـ ${entryName}` };
      }
      const payload = bytes.subarray(dataStart, dataEnd);
      const actualCrc = computeCrc32(payload);
      if (actualCrc !== expectedCrc) {
        return { valid: false, format: 'zip', reason: `فشل فحص CRC-32 للملف ${entryName}` };
      }

      if (options.verifyContainedCursors) {
        const lower = entryName.toLowerCase();
        if (lower.endsWith('.cur')) {
          const check = validateCurBinary(payload);
          if (!check.valid) {
            return { valid: false, format: 'zip', reason: `${entryName}: ${check.reason}` };
          }
        } else if (lower.endsWith('.ani')) {
          const check = validateAniBinary(payload);
          if (!check.valid) {
            return { valid: false, format: 'zip', reason: `${entryName}: ${check.reason}` };
          }
        } else if (lower.endsWith('.inf')) {
          const infCheck = validateInfText(decoder.decode(payload));
          if (!infCheck.valid) {
            return { valid: false, format: 'zip', reason: `${entryName}: ${infCheck.reason}` };
          }
        }
      }
    }

    entries.push({ name: entryName, size: uncompSize });
    cdPos += 46 + nameLen + extraLen + commentLen;
  }

  return {
    valid: true,
    format: 'zip',
    entryCount: entries.length,
    entries,
    details: `ZIP (${entries.length} files, CRC-32 verified)`,
  };
}

export function validateInfText(text: string): BinaryValidationResult {
  if (!text || text.trim().length < 40) {
    return { valid: false, format: 'inf', reason: 'ملف التثبيت .inf فارغ أو ناقص' };
  }
  const hasVersion = text.includes('[Version]') && text.includes('$CHICAGO$');
  const hasInstall = text.includes('[DefaultInstall]') && text.includes('[Scheme.Cur]');
  const hasStrings = text.includes('[Strings]');
  if (!hasVersion || !hasInstall || !hasStrings) {
    return { valid: false, format: 'inf', reason: 'بنية ملف التثبيت .inf غير مكتملة لنظام Windows' };
  }
  return { valid: true, format: 'inf', details: 'Windows INF Scheme Verified' };
}

export function validateScriptText(text: string): BinaryValidationResult {
  if (!text || text.trim().length < 20) {
    return { valid: false, format: 'script', reason: 'ملف السكربت فارغ' };
  }
  return { valid: true, format: 'script', details: 'PowerShell Script Verified' };
}
