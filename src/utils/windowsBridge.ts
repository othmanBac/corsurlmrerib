import {
  CursorDesign,
  CursorStateKind,
  CursorVisualStyleId,
  STATE_LABELS,
} from '../data/cursors';
import {
  compileCursorStateBinary,
  downloadCustomSchemeInstallerBundle,
  downloadWindowsInstallerBundle,
  SchemeStateAssignment,
} from './cursorBrowserPreview';
import { sanitizeDownloadFilename } from './cursorValidation';
import { DownloadResult } from './downloadManager';

export const WINDOWS_BRIDGE_BASE_URL = 'http://127.0.0.1:47821';

export interface WindowsBridgeHealth {
  reachable: boolean;
  app?: string;
  version?: string;
  osVersion?: string;
  protocolRegistered?: boolean;
  activeScheme?: string;
  activeArrowPath?: string;
  activeVerified?: boolean;
  installedCount?: number;
}

export interface InstalledWindowsPack {
  slug: string;
  name: string;
  fileCount: number;
  hasWhip: boolean;
  isActive: boolean;
  folder: string;
}

export interface BridgeActivationResponse {
  ok: boolean;
  verified: boolean;
  bridgeAvailable: boolean;
  activeScheme?: string;
  activeArrowPath?: string;
  roleCount?: number;
  companionStarted?: boolean;
  osVersion?: string;
  error?: string;
  fixHint?: string;
}

export type ActivationPhase =
  | 'probing'
  | 'activating-bridge'
  | 'verified-active'
  | 'needs-installer'
  | 'failed';

export interface WindowsActivationModalState {
  isOpen: boolean;
  cursor: CursorDesign | null;
  styleId: CursorVisualStyleId;
  customSchemeTitleEn?: string;
  customSchemeSlug?: string;
  customAssignments?: Record<CursorStateKind, SchemeStateAssignment>;
  phase: ActivationPhase;
  bridgeHealth: WindowsBridgeHealth | null;
  installedPacks: InstalledWindowsPack[];
  alreadyInstalledLocally: boolean;
  downloadedInstaller?: DownloadResult | null;
  activationResult?: BridgeActivationResponse | null;
  errorMessage?: string;
  fixHint?: string;
}

type ModalListener = (state: WindowsActivationModalState) => void;

const modalListeners = new Set<ModalListener>();

let modalState: WindowsActivationModalState = {
  isOpen: false,
  cursor: null,
  styleId: 'original',
  phase: 'probing',
  bridgeHealth: null,
  installedPacks: [],
  alreadyInstalledLocally: false,
  downloadedInstaller: null,
  activationResult: null,
};

function notifyModalListeners() {
  for (const fn of modalListeners) {
    fn({ ...modalState });
  }
}

export function subscribeWindowsActivationModal(listener: ModalListener): () => void {
  modalListeners.add(listener);
  listener({ ...modalState });
  return () => modalListeners.delete(listener);
}

export function closeWindowsActivationModal() {
  modalState = { ...modalState, isOpen: false };
  notifyModalListeners();
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 1400
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function probeWindowsBridge(): Promise<{
  health: WindowsBridgeHealth;
  packs: InstalledWindowsPack[];
}> {
  try {
    const healthRes = await fetchWithTimeout(`${WINDOWS_BRIDGE_BASE_URL}/health`, {
      method: 'GET',
      mode: 'cors',
    });
    if (!healthRes.ok) {
      return { health: { reachable: false }, packs: [] };
    }
    const hJson = (await healthRes.json()) as Record<string, unknown>;
    let packs: InstalledWindowsPack[] = [];
    try {
      const packsRes = await fetchWithTimeout(`${WINDOWS_BRIDGE_BASE_URL}/installed-packs`, {
        method: 'GET',
        mode: 'cors',
      });
      if (packsRes.ok) {
        const pJson = (await packsRes.json()) as { packs?: InstalledWindowsPack[] };
        if (Array.isArray(pJson.packs)) packs = pJson.packs;
      }
    } catch {
      // ignore pack list failure if health passed
    }

    return {
      health: {
        reachable: true,
        app: String(hJson.app ?? 'CURSOR LEGENDS Windows Desktop App'),
        version: String(hJson.version ?? '1.5.0'),
        osVersion: String(hJson.osVersion ?? 'Windows 10/11'),
        protocolRegistered: Boolean(hJson.protocolRegistered),
        activeScheme: String(hJson.activeScheme ?? ''),
        activeArrowPath: String(hJson.activeArrowPath ?? ''),
        activeVerified: Boolean(hJson.activeVerified),
        installedCount: Number(hJson.installedCount ?? packs.length),
      },
      packs,
    };
  } catch {
    return { health: { reachable: false }, packs: [] };
  }
}

export function buildCursorLegendsProtocolUri(slug: string, nameEn: string): string {
  const cleanSlug = sanitizeDownloadFilename(slug);
  return `cursorlegends://activate?slug=${encodeURIComponent(cleanSlug)}&name=${encodeURIComponent(nameEn)}`;
}

export async function verifyWindowsActivationViaBridge(
  expectedSlug?: string
): Promise<BridgeActivationResponse> {
  try {
    const res = await fetchWithTimeout(
      `${WINDOWS_BRIDGE_BASE_URL}/verify`,
      {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: expectedSlug ?? '' }),
      },
      2500
    );
    const data = (await res.json()) as Record<string, unknown>;
    return {
      ok: Boolean(data.ok),
      verified: Boolean(data.verified),
      bridgeAvailable: true,
      activeScheme: String(data.activeScheme ?? ''),
      activeArrowPath: String(data.activeArrowPath ?? ''),
      osVersion: String(data.osVersion ?? ''),
      error: data.error ? String(data.error) : undefined,
      fixHint: data.fixHint ? String(data.fixHint) : undefined,
    };
  } catch {
    return {
      ok: false,
      verified: false,
      bridgeAvailable: false,
      error:
        'تطبيق سطح المكتب غير مشغّل حالياً على المنفذ 127.0.0.1:47821 للتحقق المباشر من سجل Windows.',
      fixHint:
        'شغّل 1-Install-Cursors.bat من المجلد المستخرج (أو 5-Start-Desktop-Bridge.bat) ثم اضغط "تحقق من التفعيل على Windows".',
    };
  }
}

export async function restoreWindowsDefaultViaBridge(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      `${WINDOWS_BRIDGE_BASE_URL}/restore`,
      {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
      15000
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(data.ok), error: data.error };
  } catch {
    return {
      ok: false,
      error:
        'تطبيق سطح المكتب غير متصل. يمكنك الاستعادة مباشرة بتشغيل 2-Restore-Windows-Defaults.bat أو عبر main.cpl.',
    };
  }
}

export async function activatePackViaBridge(options: {
  slug: string;
  cursorName: string;
  cursor: CursorDesign;
  styleId: CursorVisualStyleId;
  assignments?: Record<CursorStateKind, SchemeStateAssignment>;
  alreadyInstalledLocally: boolean;
  activateWhipCompanion: boolean;
}): Promise<BridgeActivationResponse> {
  const cleanSlug = sanitizeDownloadFilename(options.slug);
  const files: { filename: string; base64: string }[] = [];

  if (!options.alreadyInstalledLocally) {
    const normalAssign = options.assignments?.normal ?? {
      cursor: options.cursor,
      styleId: options.styleId,
    };
    const normalIsAni = normalAssign.cursor.format === 'ani';
    for (const st of STATE_LABELS) {
      const assign = options.assignments?.[st.id] ?? normalAssign;
      const ext: 'cur' | 'ani' =
        st.id === 'normal' ? (normalIsAni ? 'ani' : 'cur') : st.ext;
      const bin = compileCursorStateBinary(assign.cursor, st.id, ext, assign.styleId);
      files.push({
        filename: `${cleanSlug}-${st.id}.${ext}`,
        base64: uint8ToBase64(bin),
      });
    }
  }

  try {
    // Allow generous time for user confirmation in the native Windows Yes/No dialog
    const res = await fetchWithTimeout(
      `${WINDOWS_BRIDGE_BASE_URL}/activate`,
      {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: cleanSlug,
          cursorName: options.cursorName,
          isWhipPack:
            cleanSlug.includes('whip') || options.cursor.visual.silhouette === 'whip',
          activateWhipCompanion: options.activateWhipCompanion,
          files,
        }),
      },
      45000
    );

    const data = (await res.json()) as Record<string, unknown>;
    return {
      ok: Boolean(data.ok),
      verified: Boolean(data.verified),
      bridgeAvailable: true,
      activeScheme: data.activeScheme ? String(data.activeScheme) : undefined,
      activeArrowPath: data.activeArrowPath ? String(data.activeArrowPath) : undefined,
      roleCount: typeof data.roleCount === 'number' ? data.roleCount : undefined,
      companionStarted: Boolean(data.companionStarted),
      osVersion: data.osVersion ? String(data.osVersion) : undefined,
      error: data.error ? String(data.error) : undefined,
      fixHint: data.fixHint ? String(data.fixHint) : undefined,
    };
  } catch {
    return {
      ok: false,
      verified: false,
      bridgeAvailable: false,
      error: 'تعذر إكمال الاتصال بتطبيق Windows أثناء التفعيل.',
      fixHint: 'قم بتحميل المثبت وشغّل 1-Install-Cursors.bat لإكمال التفعيل والتحقق.',
    };
  }
}

/**
 * Primary "USE THIS CURSOR" entrypoint:
 * 1. Probes local Windows Desktop App (127.0.0.1:47821) and installed packs.
 * 2. If connected: transfers pack (only if not yet installed locally), asks explicit Windows permission,
 *    applies scheme to Windows Registry & API, and ONLY shows "CURSOR ACTIVATED SUCCESSFULLY" after verification.
 * 3. If not connected: immediately downloads the real Windows Installer Package (.zip) and guides
 *    DOWNLOAD -> OPEN -> INSTALL -> VERIFY -> ACTIVE ON WINDOWS without any fake JS confirmation.
 */
export async function startUseThisCursorFlow(params: {
  cursor: CursorDesign;
  styleId?: CursorVisualStyleId;
  customSchemeSlug?: string;
  customSchemeTitleEn?: string;
  customAssignments?: Record<CursorStateKind, SchemeStateAssignment>;
  onDownloadComplete?: (cursor: CursorDesign, filename: string) => void;
}) {
  const styleId = params.styleId ?? 'original';
  const targetSlug = sanitizeDownloadFilename(
    params.customSchemeSlug ??
      `${params.cursor.slug}${styleId !== 'original' ? `-${styleId}` : ''}`
  );
  const targetNameEn = params.customSchemeTitleEn ?? params.cursor.nameEn;

  modalState = {
    isOpen: true,
    cursor: params.cursor,
    styleId,
    customSchemeSlug: targetSlug,
    customSchemeTitleEn: targetNameEn,
    customAssignments: params.customAssignments,
    phase: 'probing',
    bridgeHealth: null,
    installedPacks: [],
    alreadyInstalledLocally: false,
    downloadedInstaller: null,
    activationResult: null,
    errorMessage: undefined,
    fixHint: undefined,
  };
  notifyModalListeners();

  const { health, packs } = await probeWindowsBridge();
  const isInstalled = packs.some((p) => p.slug === targetSlug);

  if (health.reachable) {
    modalState = {
      ...modalState,
      phase: 'activating-bridge',
      bridgeHealth: health,
      installedPacks: packs,
      alreadyInstalledLocally: isInstalled,
    };
    notifyModalListeners();

    const activateRes = await activatePackViaBridge({
      slug: targetSlug,
      cursorName: targetNameEn,
      cursor: params.cursor,
      styleId,
      assignments: params.customAssignments,
      alreadyInstalledLocally: isInstalled,
      activateWhipCompanion:
        targetSlug.includes('whip') || params.cursor.visual.silhouette === 'whip',
    });

    if (activateRes.ok && activateRes.verified) {
      modalState = {
        ...modalState,
        phase: 'verified-active',
        activationResult: activateRes,
        alreadyInstalledLocally: true,
      };
    } else {
      modalState = {
        ...modalState,
        phase: 'failed',
        activationResult: activateRes,
        errorMessage: activateRes.error || 'فشل التحقق من تفعيل المؤشر على Windows.',
        fixHint:
          activateRes.fixHint ||
          'أعد المحاولة واضغط Yes في نافذة إذن Windows أو افتح إعدادات الماوس (main.cpl).',
      };
    }
    notifyModalListeners();
    return;
  }

  // Native Desktop Bridge not yet running -> immediately download the real verified Windows Installer Bundle
  modalState = {
    ...modalState,
    phase: 'needs-installer',
    bridgeHealth: health,
    installedPacks: packs,
    alreadyInstalledLocally: false,
  };
  notifyModalListeners();

  const dl = params.customAssignments
    ? await downloadCustomSchemeInstallerBundle(targetSlug, targetNameEn, params.customAssignments)
    : await downloadWindowsInstallerBundle(params.cursor, styleId);

  if (dl.ok) {
    params.onDownloadComplete?.(params.cursor, dl.filename);
  }

  modalState = {
    ...modalState,
    downloadedInstaller: dl,
  };
  notifyModalListeners();
}

export async function recheckActivationInModal() {
  const current = modalState;
  if (!current.cursor) return;

  const targetSlug = sanitizeDownloadFilename(
    current.customSchemeSlug ??
      `${current.cursor.slug}${current.styleId !== 'original' ? `-${current.styleId}` : ''}`
  );
  const targetNameEn = current.customSchemeTitleEn ?? current.cursor.nameEn;

  modalState = { ...modalState, phase: 'probing', errorMessage: undefined, fixHint: undefined };
  notifyModalListeners();

  const { health, packs } = await probeWindowsBridge();
  if (!health.reachable) {
    modalState = {
      ...modalState,
      phase: 'needs-installer',
      bridgeHealth: health,
      errorMessage:
        'تطبيق CURSOR LEGENDS على Windows غير متصل بعد. شغّل 1-Install-Cursors.bat أو 5-Start-Desktop-Bridge.bat من الحزمة المحمّلة أولاً.',
      fixHint:
        'افتح مجلد Downloads ← فك ضغط ملف الـ ZIP ← شغّل 1-Install-Cursors.bat واضغط INSTALL CURSOR، أو شغّل 5-Start-Desktop-Bridge.bat ثم أعد المحاولة.',
    };
    notifyModalListeners();
    return;
  }

  // Verify whether Windows already has this exact cursor active (e.g. user ran 1-Install-Cursors.bat)
  const verifyRes = await verifyWindowsActivationViaBridge(targetSlug);
  if (verifyRes.ok && verifyRes.verified) {
    modalState = {
      ...modalState,
      phase: 'verified-active',
      bridgeHealth: health,
      installedPacks: packs,
      alreadyInstalledLocally: true,
      activationResult: verifyRes,
    };
    notifyModalListeners();
    return;
  }

  // Bridge is now online, activate & verify cleanly with user permission
  const isInstalled = packs.some((p) => p.slug === targetSlug);
  modalState = {
    ...modalState,
    phase: 'activating-bridge',
    bridgeHealth: health,
    installedPacks: packs,
    alreadyInstalledLocally: isInstalled,
  };
  notifyModalListeners();

  const activateRes = await activatePackViaBridge({
    slug: targetSlug,
    cursorName: targetNameEn,
    cursor: current.cursor,
    styleId: current.styleId,
    assignments: current.customAssignments,
    alreadyInstalledLocally: isInstalled,
    activateWhipCompanion:
      targetSlug.includes('whip') || current.cursor.visual.silhouette === 'whip',
  });

  if (activateRes.ok && activateRes.verified) {
    modalState = {
      ...modalState,
      phase: 'verified-active',
      activationResult: activateRes,
      alreadyInstalledLocally: true,
    };
  } else {
    modalState = {
      ...modalState,
      phase: 'failed',
      activationResult: activateRes,
      errorMessage: activateRes.error || 'تعذر التحقق من تفعيل المؤشر على Windows.',
      fixHint: activateRes.fixHint,
    };
  }
  notifyModalListeners();
}
