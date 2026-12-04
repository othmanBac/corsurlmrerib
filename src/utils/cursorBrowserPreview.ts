import {
  CursorDesign,
  CursorStateKind,
  CursorVisualStyleId,
  STATE_LABELS,
} from '../data/cursors';
import {
  CursorImageFrame,
  encodeAniFile,
  encodeCurFile,
  generateFullSchemeInfScript,
  generateWindowsInfScript,
} from './cursorBinary';
import { renderCursorFrame } from './cursorRasterizer';
import { buildZipArchive, ZipEntryInput } from './zipBuilder';
import {
  sanitizeDownloadFilename,
  validateAniBinary,
  validateCurBinary,
  validateInfText,
  validateScriptText,
  validateZipBinary,
} from './cursorValidation';
import {
  downloadManager,
  DownloadResult,
  fetchStaticBinaryWithProgress,
  yieldToMainThread,
} from './downloadManager';
import psInstallerRaw from '../../windows-installer/CursorForge-Installer.ps1?raw';
import csInstallerProgramRaw from '../../windows-installer/Program.cs?raw';
import csInstallerProjRaw from '../../windows-installer/CursorForgeInstaller.csproj?raw';
import csInstallerManifestRaw from '../../windows-installer/app.manifest?raw';
import csInstallerWxsRaw from '../../windows-installer/CursorLegends.wxs?raw';
import installerGuideRaw from '../../windows-installer/BUILD_WINDOWS_INSTALLER.md?raw';
import companionProgramRaw from '../../windows-companion/Program.cs?raw';
import companionProjRaw from '../../windows-companion/CursorForgeCompanion.csproj?raw';
import companionGuideRaw from '../../windows-companion/BUILD_COMPANION.md?raw';

const cssCursorCache = new Map<string, string>();
const CUR_SIZES = [32, 48, 64];
const ANI_SIZES = [32, 48];

export type { DownloadResult };

export interface SchemeStateAssignment {
  cursor: CursorDesign;
  styleId: CursorVisualStyleId;
}

export function getStateHotspot(
  cursor: CursorDesign,
  stateKind: CursorStateKind
): { x: number; y: number } {
  switch (stateKind) {
    case 'normal':
      return { x: cursor.hotspotX, y: cursor.hotspotY };
    case 'pointer':
      return { x: 18, y: 6 };
    case 'working':
    case 'help':
      return { x: 6, y: 5 };
    case 'alternate':
      return { x: 32, y: 5 };
    default:
      return { x: 32, y: 32 };
  }
}

/**
 * Generates a PNG Data URL for live browser CSS cursor preview at any size (24..96px)
 * and any of the 15 Windows cursor states or 9 visual styles.
 */
export function getLiveCssCursorValue(
  cursor: CursorDesign,
  stateKind: CursorStateKind = 'normal',
  cursorSizePx = 48,
  styleId: CursorVisualStyleId = 'original'
): string {
  const size = Math.max(24, Math.min(96, Math.round(cursorSizePx)));
  const cacheKey = `${cursor.id}:${stateKind}:${size}:${styleId}:${cursor.customDataUrl ? 'custom' : 'builtin'}`;
  const cached = cssCursorCache.get(cacheKey);
  if (cached) return cached;

  const scale = size / 64;
  const hs = getStateHotspot(cursor, stateKind);
  const hx = Math.max(0, Math.min(size - 1, Math.round(hs.x * scale)));
  const hy = Math.max(0, Math.min(size - 1, Math.round(hs.y * scale)));

  if (cursor.customDataUrl && stateKind === 'normal' && styleId === 'original') {
    const val = `url("${cursor.customDataUrl}") ${hx} ${hy}, auto`;
    cssCursorCache.set(cacheKey, val);
    return val;
  }

  if (typeof document === 'undefined') return 'auto';

  const rgba = renderCursorFrame(cursor, size, 0, 1, stateKind, styleId);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'auto';

  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), size, size), 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  const val = `url("${dataUrl}") ${hx} ${hy}, auto`;
  cssCursorCache.set(cacheKey, val);
  return val;
}

/**
 * Compiles a real multi-DPI Windows .cur or .ani binary for any cursor, state, and visual style.
 */
export function compileCursorStateBinary(
  cursor: CursorDesign,
  stateKind: CursorStateKind,
  ext: 'cur' | 'ani',
  styleId: CursorVisualStyleId = 'original'
): Uint8Array {
  const hs = getStateHotspot(cursor, stateKind);

  if (ext === 'ani') {
    const totalFrames = cursor.frameCount ?? 8;
    const jiffies = Math.max(2, Math.round(60 / (cursor.fps ?? 12)));
    const groups: CursorImageFrame[][] = [];
    for (let f = 0; f < totalFrames; f++) {
      groups.push(
        ANI_SIZES.map((sz) => {
          const scale = sz / 64;
          return {
            width: sz,
            height: sz,
            hotspotX: Math.max(0, Math.min(sz - 1, Math.round(hs.x * scale))),
            hotspotY: Math.max(0, Math.min(sz - 1, Math.round(hs.y * scale))),
            rgba: renderCursorFrame(cursor, sz, f, totalFrames, stateKind, styleId),
          };
        })
      );
    }
    return encodeAniFile(groups, jiffies);
  }

  const frames: CursorImageFrame[] = CUR_SIZES.map((sz) => {
    const scale = sz / 64;
    return {
      width: sz,
      height: sz,
      hotspotX: Math.max(0, Math.min(sz - 1, Math.round(hs.x * scale))),
      hotspotY: Math.max(0, Math.min(sz - 1, Math.round(hs.y * scale))),
      rgba: renderCursorFrame(cursor, sz, 0, 1, stateKind, styleId),
    };
  });
  return encodeCurFile(frames);
}

/**
 * Triggers a verified single-file download (.cur, .ani, or .inf) with progress,
 * binary validation, duplicate-click protection, and local fallback alternative on failure.
 */
export async function triggerCursorDownload(
  cursor: CursorDesign,
  ext: 'cur' | 'ani' | 'inf',
  stateKind: CursorStateKind = 'normal',
  styleId: CursorVisualStyleId = 'original'
): Promise<DownloadResult> {
  const styleSuffix = styleId !== 'original' ? `-${styleId}` : '';
  const stateSuffix = stateKind === 'normal' ? '' : `-${stateKind}`;

  if (ext === 'inf') {
    const targetExt = cursor.format === 'ani' ? 'ani' : 'cur';
    const targetFile = sanitizeDownloadFilename(`${cursor.slug}${styleSuffix}.${targetExt}`);
    const filename = sanitizeDownloadFilename(`${cursor.slug}${styleSuffix}-install.inf`);
    const script = generateWindowsInfScript(cursor.nameEn, targetFile);
    return downloadManager.runTask({
      key: `inf:${cursor.id}:${styleId}`,
      filename,
      format: 'inf',
      producer: async (report) => {
        report(55, script.length);
        const bytes = new TextEncoder().encode(script);
        return {
          bytes,
          mimeType: 'text/plain;charset=utf-8',
          validation: validateInfText(script),
        };
      },
    });
  }

  const filename = sanitizeDownloadFilename(`${cursor.slug}${styleSuffix}${stateSuffix}.${ext}`);
  const staticUrl =
    stateKind === 'normal' && styleId === 'original'
      ? ext === 'cur'
        ? cursor.customCurBlobUrl || cursor.curFile
        : cursor.aniFile
      : undefined;

  const compileLocalFallback = (): Promise<DownloadResult> =>
    downloadManager.runTask({
      key: `fallback:${cursor.id}:${ext}:${stateKind}:${styleId}`,
      filename,
      format: ext,
      producer: async (report) => {
        report(40);
        await yieldToMainThread();
        const bytes = compileCursorStateBinary(cursor, stateKind, ext, styleId);
        report(88, bytes.length);
        const validation = ext === 'ani' ? validateAniBinary(bytes) : validateCurBinary(bytes);
        return {
          bytes,
          mimeType: 'application/octet-stream',
          validation,
        };
      },
    });

  return downloadManager.runTask({
    key: `single:${cursor.id}:${ext}:${styleId}:${stateKind}`,
    filename,
    format: ext,
    cursorRef: cursor,
    isWhipPack: cursor.visual.silhouette === 'whip',
    alternativeLabel: staticUrl ? 'توليد وتحميل نسخة مضمونة محلياً' : undefined,
    alternativeFn: staticUrl ? compileLocalFallback : undefined,
    producer: async (report) => {
      if (staticUrl) {
        const bytes = await fetchStaticBinaryWithProgress(staticUrl, (pct, got) =>
          report(pct, got)
        );
        const validation = ext === 'ani' ? validateAniBinary(bytes) : validateCurBinary(bytes);
        return {
          bytes,
          mimeType: 'application/octet-stream',
          validation,
        };
      }

      report(35);
      await yieldToMainThread();
      const bytes = compileCursorStateBinary(cursor, stateKind, ext, styleId);
      report(88, bytes.length);
      const validation = ext === 'ani' ? validateAniBinary(bytes) : validateCurBinary(bytes);
      return {
        bytes,
        mimeType: 'application/octet-stream',
        validation,
      };
    },
  });
}

async function buildAll15SchemeEntriesAsync(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>,
  prefixFolder: string,
  onProgress?: (pct: number) => void
): Promise<ZipEntryInput[]> {
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [];
  const normalAssign = assignments.normal;
  const normalIsAni = normalAssign.cursor.format === 'ani';
  const cleanSlug = sanitizeDownloadFilename(schemeSlug);

  for (let i = 0; i < STATE_LABELS.length; i++) {
    const st = STATE_LABELS[i];
    const assign = assignments[st.id] ?? normalAssign;
    const ext: 'cur' | 'ani' =
      st.id === 'normal' ? (normalIsAni ? 'ani' : 'cur') : st.ext;
    const binary = compileCursorStateBinary(assign.cursor, st.id, ext, assign.styleId);
    const check = ext === 'ani' ? validateAniBinary(binary) : validateCurBinary(binary);
    if (!check.valid) {
      throw new Error(`فشل التحقق من حالة ${st.labelAr}: ${check.reason}`);
    }
    entries.push({
      name: `${prefixFolder}/${cleanSlug}-${st.id}.${ext}`,
      data: binary,
    });
    if (onProgress) {
      onProgress(15 + Math.round(((i + 1) / STATE_LABELS.length) * 65));
    }
    if (i % 3 === 2) {
      await yieldToMainThread();
    }
  }

  const infScript = generateFullSchemeInfScript(schemeTitleEn, cleanSlug, true, normalIsAni);
  const infCheck = validateInfText(infScript);
  if (!infCheck.valid) {
    throw new Error(infCheck.reason || 'ملف Install-Scheme.inf غير صالح');
  }
  entries.push({
    name: `${prefixFolder}/Install-Scheme.inf`,
    data: encoder.encode(infScript),
  });

  const isWhipPack =
    cleanSlug.includes('whip') || normalAssign.cursor.visual.silhouette === 'whip';
  entries.push({
    name: `${prefixFolder}/scheme-meta.json`,
    data: encoder.encode(
      JSON.stringify(
        {
          schemeSlug: cleanSlug,
          cursorName: schemeTitleEn,
          isWhipPack,
          fileCount: STATE_LABELS.length,
        },
        null,
        2
      )
    ),
  });

  return entries;
}

/**
 * Packages ALL 15 Windows cursor states + Install-Scheme.inf + README.txt into a verified .zip file.
 */
export async function downloadFullCursorPackZip(
  cursor: CursorDesign,
  styleId: CursorVisualStyleId = 'original'
): Promise<DownloadResult> {
  const folder = sanitizeDownloadFilename(
    `${cursor.slug}${styleId !== 'original' ? `-${styleId}` : ''}`
  );
  const zipFilename = `${folder}-15states-pack.zip`;

  return downloadManager.runTask({
    key: `pack-zip:${cursor.id}:${styleId}`,
    filename: zipFilename,
    format: 'zip',
    cursorRef: cursor,
    isWhipPack: cursor.visual.silhouette === 'whip',
    alternativeLabel: 'تحميل المؤشر الأساسي (.cur) مباشرة',
    alternativeFn: () => triggerCursorDownload(cursor, 'cur', 'normal', styleId),
    producer: async (report) => {
      const encoder = new TextEncoder();
      const assignments = {} as Record<CursorStateKind, SchemeStateAssignment>;
      for (const st of STATE_LABELS) {
        assignments[st.id] = { cursor, styleId };
      }

      const entries = await buildAll15SchemeEntriesAsync(
        cursor.slug,
        `${cursor.nameEn}${styleId !== 'original' ? ` (${styleId})` : ''}`,
        assignments,
        folder,
        (pct) => report(pct)
      );

      const readme = `CURSOR LEGENDS — ${cursor.nameEn} (${cursor.nameAr})
Free Download · Unlimited Use · No Registration Required
Style: ${styleId}
States included: All 15 Windows Cursor Roles (.cur & .ani)
Resolutions included: 32x32, 48x48, 64x64 (32-bit BGRA High-DPI)

Quick Install (Windows 10 & Windows 11):
1. Extract all files from this ZIP into a permanent folder (e.g. %LOCALAPPDATA%\\CursorLegends\\Cursors\\${folder}).
2. Right-click "Install-Scheme.inf" -> Click "Install" (in Windows 11: Show more options -> Install).
3. Press Win + R, type "main.cpl", open Pointers tab, select "${cursor.nameEn}" from Scheme dropdown, and click Apply.
`;
      entries.push({
        name: `${folder}/README-Windows.txt`,
        data: encoder.encode(readme),
      });

      if (cursor.format === 'both') {
        entries.push({
          name: `${folder}/${cursor.slug}-normal-animated.ani`,
          data: compileCursorStateBinary(cursor, 'normal', 'ani', styleId),
        });
      }

      report(86);
      await yieldToMainThread();
      const zipBytes = buildZipArchive(entries);
      report(92, zipBytes.length);

      return {
        bytes: zipBytes,
        mimeType: 'application/zip',
        validation: validateZipBinary(zipBytes, { verifyContainedCursors: true }),
      };
    },
  });
}

/**
 * Packages a custom Mix-and-Match 15-state Windows cursor scheme into a verified .zip.
 */
export async function downloadCustomSchemeZip(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>
): Promise<DownloadResult> {
  const cleanSlug = sanitizeDownloadFilename(schemeSlug);
  const zipFilename = `${cleanSlug}-15states-pack.zip`;

  return downloadManager.runTask({
    key: `scheme-zip:${cleanSlug}`,
    filename: zipFilename,
    format: 'zip',
    cursorRef: assignments.normal.cursor,
    isWhipPack: assignments.normal.cursor.visual.silhouette === 'whip',
    alternativeLabel: 'تحميل المؤشر الأساسي (.cur) مباشرة',
    alternativeFn: () =>
      triggerCursorDownload(assignments.normal.cursor, 'cur', 'normal', assignments.normal.styleId),
    producer: async (report) => {
      const encoder = new TextEncoder();
      const entries = await buildAll15SchemeEntriesAsync(
        cleanSlug,
        schemeTitleEn,
        assignments,
        cleanSlug,
        (pct) => report(pct)
      );

      const mapLines = STATE_LABELS.map((st) => {
        const a = assignments[st.id];
        return `- ${st.labelEn} (${st.registryKey}): ${a.cursor.nameEn} [Style: ${a.styleId}]`;
      }).join('\n');

      entries.push({
        name: `${cleanSlug}/README-Custom-Scheme.txt`,
        data: encoder.encode(
          `CURSOR LEGENDS — Custom 15-State Mix & Match Scheme (${schemeTitleEn})\n\nIncluded States:\n${mapLines}\n`
        ),
      });

      report(86);
      await yieldToMainThread();
      const zipBytes = buildZipArchive(entries);
      report(92, zipBytes.length);

      return {
        bytes: zipBytes,
        mimeType: 'application/zip',
        validation: validateZipBinary(zipBytes, { verifyContainedCursors: true }),
      };
    },
  });
}

/**
 * Packages multiple cursors into one verified downloadable .zip bundle.
 */
export async function downloadCollectionZip(
  bundleSlug: string,
  cursors: CursorDesign[]
): Promise<DownloadResult> {
  const cleanSlug = sanitizeDownloadFilename(bundleSlug);
  const zipFilename = `cursor-legends-${cleanSlug}.zip`;

  if (cursors.length === 0) {
    return downloadManager.runTask({
      key: `collection-empty:${cleanSlug}`,
      filename: zipFilename,
      format: 'zip',
      producer: async () => {
        throw new Error('لا توجد مؤشرات محددة داخل هذه المجموعة لتحميلها.');
      },
    });
  }

  return downloadManager.runTask({
    key: `collection-zip:${cleanSlug}:${cursors.length}`,
    filename: zipFilename,
    format: 'zip',
    cursorRef: cursors[0],
    alternativeLabel: 'تحميل أول مؤشر في المجموعة (.cur)',
    alternativeFn: () => triggerCursorDownload(cursors[0], 'cur', 'normal'),
    producer: async (report) => {
      const encoder = new TextEncoder();
      const entries: ZipEntryInput[] = [];

      for (let i = 0; i < cursors.length; i++) {
        const c = cursors[i];
        const ext: 'cur' | 'ani' = c.format === 'ani' ? 'ani' : 'cur';
        entries.push({
          name: `${cleanSlug}/${c.slug}/${c.slug}-normal.${ext}`,
          data: compileCursorStateBinary(c, 'normal', ext),
        });
        entries.push({
          name: `${cleanSlug}/${c.slug}/${c.slug}-pointer.cur`,
          data: compileCursorStateBinary(c, 'pointer', 'cur'),
        });
        entries.push({
          name: `${cleanSlug}/${c.slug}/${c.slug}-loading.ani`,
          data: compileCursorStateBinary(c, 'loading', 'ani'),
        });
        report(12 + Math.round(((i + 1) / cursors.length) * 68));
        if (i % 2 === 1) await yieldToMainThread();
      }

      entries.push({
        name: `${cleanSlug}/README.txt`,
        data: encoder.encode(
          `CURSOR LEGENDS Collection Bundle: ${cleanSlug}\nFree Download — Contains ${cursors.length} custom cursor packs (.cur & .ani) ready for Windows 10 & Windows 11.`
        ),
      });

      report(86);
      await yieldToMainThread();
      const zipBytes = buildZipArchive(entries);
      report(92, zipBytes.length);

      return {
        bytes: zipBytes,
        mimeType: 'application/zip',
        validation: validateZipBinary(zipBytes, { verifyContainedCursors: true }),
      };
    },
  });
}

/**
 * Packages ALL 15 states + Windows 10/11 Desktop Installer (PowerShell GUI + C# source + WiX MSI + Batch launcher).
 */
export async function downloadWindowsInstallerBundle(
  cursor: CursorDesign,
  styleId: CursorVisualStyleId = 'original'
): Promise<DownloadResult> {
  const assignments = {} as Record<CursorStateKind, SchemeStateAssignment>;
  for (const st of STATE_LABELS) {
    assignments[st.id] = { cursor, styleId };
  }
  const slug = styleId !== 'original' ? `${cursor.slug}-${styleId}` : cursor.slug;
  return downloadCustomSchemeInstallerBundle(slug, cursor.nameEn, assignments);
}

export async function downloadCustomSchemeInstallerBundle(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>
): Promise<DownloadResult> {
  const cleanSlug = sanitizeDownloadFilename(schemeSlug);
  const zipFilename = `${cleanSlug}-windows-installer.zip`;
  const isWhipPack =
    cleanSlug.includes('whip') || assignments.normal.cursor.visual.silhouette === 'whip';

  return downloadManager.runTask({
    key: `installer-zip:${cleanSlug}`,
    filename: zipFilename,
    format: 'zip',
    cursorRef: assignments.normal.cursor,
    isInstallerBundle: true,
    isWhipPack,
    alternativeLabel: 'تحميل حزمة الـ 15 حالة (.zip) بدون المثبت',
    alternativeFn: () => downloadCustomSchemeZip(cleanSlug, schemeTitleEn, assignments),
    producer: async (report) => {
      const encoder = new TextEncoder();
      const rootFolder = `${cleanSlug}-windows-installer`;

      const installBat = `@echo off
title CURSOR LEGENDS Free Windows Installer (${schemeTitleEn})
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1"
`;

      const bridgeBat = `@echo off
title CURSOR LEGENDS Desktop Bridge (127.0.0.1:47821)
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0CursorForge-Installer.ps1" -Bridge
`;

      const restoreBat = `@echo off
title CURSOR LEGENDS — Restore Default Windows Cursors
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1" -Restore
`;

      const uninstallBat = `@echo off
title CURSOR LEGENDS — Uninstall Custom Cursors
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1" -Uninstall
`;

      const cursorEntries = await buildAll15SchemeEntriesAsync(
        cleanSlug,
        schemeTitleEn,
        assignments,
        `${rootFolder}/Cursors`,
        (pct) => report(pct)
      );

      const entries: ZipEntryInput[] = [
        ...cursorEntries,
        {
          name: `${rootFolder}/CursorForge-Installer.ps1`,
          data: encoder.encode(psInstallerRaw),
        },
        {
          name: `${rootFolder}/1-Install-Cursors.bat`,
          data: encoder.encode(installBat),
        },
        {
          name: `${rootFolder}/2-Restore-Windows-Defaults.bat`,
          data: encoder.encode(restoreBat),
        },
        {
          name: `${rootFolder}/3-Uninstall-CursorLegends.bat`,
          data: encoder.encode(uninstallBat),
        },
        {
          name: `${rootFolder}/5-Start-Desktop-Bridge.bat`,
          data: encoder.encode(bridgeBat),
        },
        {
          name: `${rootFolder}/source-dotnet/CursorLegendsInstaller.csproj`,
          data: encoder.encode(csInstallerProjRaw),
        },
        {
          name: `${rootFolder}/source-dotnet/app.manifest`,
          data: encoder.encode(csInstallerManifestRaw),
        },
        {
          name: `${rootFolder}/source-dotnet/Program.cs`,
          data: encoder.encode(csInstallerProgramRaw),
        },
        {
          name: `${rootFolder}/source-dotnet/CursorLegends.wxs`,
          data: encoder.encode(csInstallerWxsRaw),
        },
        {
          name: `${rootFolder}/BUILD_WINDOWS_INSTALLER.md`,
          data: encoder.encode(installerGuideRaw),
        },
      ];

      if (isWhipPack) {
        const companionLaunchBat = `@echo off
title CURSOR LEGENDS — Leather Whip Desktop Companion
if exist "%~dp0CursorLegendsCompanion.exe" (
  start "" "%~dp0CursorLegendsCompanion.exe"
  exit /b
)
where dotnet >nul 2>nul
if %errorlevel%==0 (
  echo Building and launching CURSOR LEGENDS Companion...
  dotnet run --project "%~dp0CursorLegends-Companion\\CursorLegendsCompanion.csproj" -c Release
) else (
  echo To launch the 60 FPS Leather Whip desktop overlay, install .NET 8 SDK or place CursorLegendsCompanion.exe here.
  pause
)
`;
        entries.push(
          {
            name: `${rootFolder}/4-Start-Whip-Companion.bat`,
            data: encoder.encode(companionLaunchBat),
          },
          {
            name: `${rootFolder}/CursorLegends-Companion/CursorLegendsCompanion.csproj`,
            data: encoder.encode(companionProjRaw),
          },
          {
            name: `${rootFolder}/CursorLegends-Companion/Program.cs`,
            data: encoder.encode(companionProgramRaw),
          },
          {
            name: `${rootFolder}/CursorLegends-Companion/BUILD_COMPANION.md`,
            data: encoder.encode(companionGuideRaw),
          }
        );
      }

      report(88);
      await yieldToMainThread();
      const zipBytes = buildZipArchive(entries);
      report(93, zipBytes.length);

      return {
        bytes: zipBytes,
        mimeType: 'application/zip',
        validation: validateZipBinary(zipBytes, { verifyContainedCursors: true }),
      };
    },
  });
}

/**
 * Packages the optional Windows System-Wide Effects Companion source (.NET 8 WinForms layered click-through overlay).
 */
export async function downloadWindowsCompanionSourceZip(): Promise<DownloadResult> {
  return downloadManager.runTask({
    key: 'companion-source-zip',
    filename: 'CursorLegends-Companion-Windows-Source.zip',
    format: 'zip',
    producer: async (report) => {
      report(45);
      const encoder = new TextEncoder();
      const entries: ZipEntryInput[] = [
        {
          name: 'CursorLegends-Companion/CursorLegendsCompanion.csproj',
          data: encoder.encode(companionProjRaw),
        },
        {
          name: 'CursorLegends-Companion/Program.cs',
          data: encoder.encode(companionProgramRaw),
        },
        {
          name: 'CursorLegends-Companion/BUILD_COMPANION.md',
          data: encoder.encode(companionGuideRaw),
        },
      ];
      const zipBytes = buildZipArchive(entries);
      report(90, zipBytes.length);
      return {
        bytes: zipBytes,
        mimeType: 'application/zip',
        validation: validateZipBinary(zipBytes),
      };
    },
  });
}

/**
 * Downloads the verified PowerShell Whip Desktop Helper script (.ps1).
 */
export async function downloadWhipCompanionHelperScript(): Promise<DownloadResult> {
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
  return downloadManager.runTask({
    key: 'whip-helper-ps1',
    filename: 'CursorLegends-WhipHelper.ps1',
    format: 'ps1',
    producer: async (report) => {
      report(60, script.length);
      const bytes = new TextEncoder().encode(script);
      return {
        bytes,
        mimeType: 'text/plain;charset=utf-8',
        validation: validateScriptText(script),
      };
    },
  });
}
