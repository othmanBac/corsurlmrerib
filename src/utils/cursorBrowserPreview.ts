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
const SIZES = [32, 48, 64];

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
        SIZES.map((sz) => {
          const scale = sz / 64;
          return {
            width: sz,
            height: sz,
            hotspotX: Math.round(hs.x * scale),
            hotspotY: Math.round(hs.y * scale),
            rgba: renderCursorFrame(cursor, sz, f, totalFrames, stateKind, styleId),
          };
        })
      );
    }
    return encodeAniFile(groups, jiffies);
  }

  const frames: CursorImageFrame[] = SIZES.map((sz) => {
    const scale = sz / 64;
    return {
      width: sz,
      height: sz,
      hotspotX: Math.round(hs.x * scale),
      hotspotY: Math.round(hs.y * scale),
      rgba: renderCursorFrame(cursor, sz, 0, 1, stateKind, styleId),
    };
  });
  return encodeCurFile(frames);
}

/**
 * Triggers a real single-file download (.cur, .ani, or .inf) for a cursor state.
 */
export function triggerCursorDownload(
  cursor: CursorDesign,
  ext: 'cur' | 'ani' | 'inf',
  stateKind: CursorStateKind = 'normal',
  styleId: CursorVisualStyleId = 'original'
): void {
  if (ext === 'inf') {
    const targetFile =
      cursor.format === 'ani' ? `${cursor.slug}.ani` : `${cursor.slug}.cur`;
    const script = generateWindowsInfScript(cursor.nameEn, targetFile);
    downloadBlob(
      new Blob([script], { type: 'text/plain;charset=utf-8' }),
      `${cursor.slug}-install.inf`
    );
    return;
  }

  if (stateKind === 'normal' && styleId === 'original') {
    if (ext === 'cur' && cursor.customCurBlobUrl) {
      downloadUrl(cursor.customCurBlobUrl, `${cursor.slug}.cur`);
      return;
    }
    if (ext === 'cur' && cursor.curFile) {
      downloadUrl(cursor.curFile, `${cursor.slug}.cur`);
      return;
    }
    if (ext === 'ani' && cursor.aniFile) {
      downloadUrl(cursor.aniFile, `${cursor.slug}.ani`);
      return;
    }
  }

  const bytes = compileCursorStateBinary(cursor, stateKind, ext, styleId);
  const styleSuffix = styleId !== 'original' ? `-${styleId}` : '';
  const stateSuffix = stateKind === 'normal' ? '' : `-${stateKind}`;
  downloadBlob(
    new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }),
    `${cursor.slug}${styleSuffix}${stateSuffix}.${ext}`
  );
}

function buildAll15SchemeEntries(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>,
  prefixFolder: string
): ZipEntryInput[] {
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [];
  const normalAssign = assignments.normal;
  const normalIsAni = normalAssign.cursor.format === 'ani';

  for (const st of STATE_LABELS) {
    const assign = assignments[st.id] ?? normalAssign;
    const ext: 'cur' | 'ani' =
      st.id === 'normal' ? (normalIsAni ? 'ani' : 'cur') : st.ext;
    entries.push({
      name: `${prefixFolder}/${schemeSlug}-${st.id}.${ext}`,
      data: compileCursorStateBinary(assign.cursor, st.id, ext, assign.styleId),
    });
  }

  const infScript = generateFullSchemeInfScript(schemeTitleEn, schemeSlug, true, normalIsAni);
  entries.push({
    name: `${prefixFolder}/Install-Scheme.inf`,
    data: encoder.encode(infScript),
  });

  return entries;
}

/**
 * Packages ALL 15 Windows cursor states + Install-Scheme.inf + README.txt into a real .zip file.
 */
export function downloadFullCursorPackZip(
  cursor: CursorDesign,
  styleId: CursorVisualStyleId = 'original'
): void {
  const encoder = new TextEncoder();
  const assignments = {} as Record<CursorStateKind, SchemeStateAssignment>;
  for (const st of STATE_LABELS) {
    assignments[st.id] = { cursor, styleId };
  }

  const folder = `${cursor.slug}${styleId !== 'original' ? `-${styleId}` : ''}`;
  const entries = buildAll15SchemeEntries(
    cursor.slug,
    `${cursor.nameEn}${styleId !== 'original' ? ` (${styleId})` : ''}`,
    assignments,
    folder
  );

  const readme = `CURSOR LEGENDS — ${cursor.nameEn} (${cursor.nameAr})
Style: ${styleId}
States included: All 15 Windows Cursor Roles (.cur & .ani)
Resolutions included: 32x32, 48x48, 64x64 (32-bit BGRA High-DPI)

Quick Install (Windows 10 & Windows 11):
1. Extract all files into a permanent folder (e.g. %LOCALAPPDATA%\\CursorLegends\\Cursors\\${folder}).
2. Right-click "Install-Scheme.inf" -> Click "Install" (in Win 11: Show more options -> Install).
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

  const zipBytes = buildZipArchive(entries);
  downloadBlob(
    new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
    `${folder}-15states-pack.zip`
  );
}

/**
 * Packages a custom Mix-and-Match 15-state Windows cursor scheme into a downloadable .zip.
 */
export function downloadCustomSchemeZip(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>
): void {
  const encoder = new TextEncoder();
  const entries = buildAll15SchemeEntries(schemeSlug, schemeTitleEn, assignments, schemeSlug);

  const mapLines = STATE_LABELS.map((st) => {
    const a = assignments[st.id];
    return `- ${st.labelEn} (${st.registryKey}): ${a.cursor.nameEn} [Style: ${a.styleId}]`;
  }).join('\n');

  entries.push({
    name: `${schemeSlug}/README-Custom-Scheme.txt`,
    data: encoder.encode(
      `CURSOR LEGENDS — Custom 15-State Mix & Match Scheme (${schemeTitleEn})\n\nIncluded States:\n${mapLines}\n`
    ),
  });

  const zipBytes = buildZipArchive(entries);
  downloadBlob(
    new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
    `${schemeSlug}-15states-pack.zip`
  );
}

/**
 * Packages multiple cursors into one downloadable .zip bundle.
 */
export function downloadCollectionZip(bundleSlug: string, cursors: CursorDesign[]): void {
  if (cursors.length === 0) return;
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [];

  for (const c of cursors) {
    const ext: 'cur' | 'ani' = c.format === 'ani' ? 'ani' : 'cur';
    entries.push({
      name: `${bundleSlug}/${c.slug}/${c.slug}-normal.${ext}`,
      data: compileCursorStateBinary(c, 'normal', ext),
    });
    entries.push({
      name: `${bundleSlug}/${c.slug}/${c.slug}-pointer.cur`,
      data: compileCursorStateBinary(c, 'pointer', 'cur'),
    });
    entries.push({
      name: `${bundleSlug}/${c.slug}/${c.slug}-loading.ani`,
      data: compileCursorStateBinary(c, 'loading', 'ani'),
    });
  }

  entries.push({
    name: `${bundleSlug}/README.txt`,
    data: encoder.encode(
      `CURSOR LEGENDS Collection Bundle: ${bundleSlug}\nContains ${cursors.length} custom cursor packs (.cur & .ani) ready for Windows 10 & Windows 11.`
    ),
  });

  const zipBytes = buildZipArchive(entries);
  downloadBlob(
    new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
    `cursor-legends-${bundleSlug}.zip`
  );
}

/**
 * Packages ALL 15 states + Windows 10/11 Desktop Installer (PowerShell + C# source + WiX MSI + Batch launcher).
 */
export function downloadWindowsInstallerBundle(
  cursor: CursorDesign,
  styleId: CursorVisualStyleId = 'original'
): void {
  const assignments = {} as Record<CursorStateKind, SchemeStateAssignment>;
  for (const st of STATE_LABELS) {
    assignments[st.id] = { cursor, styleId };
  }
  downloadCustomSchemeInstallerBundle(cursor.slug, cursor.nameEn, assignments);
}

export function downloadCustomSchemeInstallerBundle(
  schemeSlug: string,
  schemeTitleEn: string,
  assignments: Record<CursorStateKind, SchemeStateAssignment>
): void {
  const encoder = new TextEncoder();
  const rootFolder = `${schemeSlug}-windows-installer`;

  const installBat = `@echo off
title CURSOR LEGENDS Windows Installer (${schemeTitleEn})
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1"
pause
`;

  const restoreBat = `@echo off
title CURSOR LEGENDS — Restore Default Windows Cursors
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1" -Restore
pause
`;

  const uninstallBat = `@echo off
title CURSOR LEGENDS — Uninstall Custom Cursors
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CursorForge-Installer.ps1" -Uninstall
pause
`;

  const cursorEntries = buildAll15SchemeEntries(
    schemeSlug,
    schemeTitleEn,
    assignments,
    `${rootFolder}/Cursors`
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

  const zipBytes = buildZipArchive(entries);
  downloadBlob(
    new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
    `${schemeSlug}-windows-installer.zip`
  );
}

/**
 * Packages the optional Windows System-Wide Effects Companion source (.NET 8 WinForms layered click-through overlay).
 */
export function downloadWindowsCompanionSourceZip(): void {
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
  downloadBlob(
    new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
    'CursorLegends-Companion-Windows-Source.zip'
  );
}

function downloadUrl(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  downloadUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
