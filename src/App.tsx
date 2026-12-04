import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import {
  BUILTIN_CURSORS,
  CursorDesign,
  CursorStateKind,
  CursorVisualStyleId,
} from './data/cursors';
import { AddCursorModal } from './components/AddCursorModal';
import { AllStatesStudioSection } from './components/AllStatesStudioSection';
import { AnimeLegendarySection } from './components/AnimeLegendarySection';
import { CatalogGrid } from './components/CatalogGrid';
import { CursorDetailView } from './components/CursorDetailView';
import { DiscoveryShelves } from './components/DiscoveryShelves';
import { DownloadedPackageModal } from './components/DownloadedPackageModal';
import { DownloadStatusToast } from './components/DownloadStatusToast';
import { UseCursorModal } from './components/UseCursorModal';
import { HeroSection } from './components/HeroSection';
import { LegendarySpotlightSection } from './components/LegendarySpotlightSection';
import { Navbar } from './components/Navbar';
import { RequestCursorModal, CursorDesignRequest } from './components/RequestCursorModal';
import { SiteCursorDock } from './components/SiteCursorDock';
import {
  BrowserEffectMode,
  CursorVfxConfig,
  EffectIntensityPreset,
  SiteEffectsOverlay,
  VFX_PRESETS,
} from './components/SiteEffectsOverlay';
import { SiteWhipOverlay } from './components/SiteWhipOverlay';
import { WhipArenaPage, WhipSettings } from './components/WhipArenaPage';
import { WindowsInstallGuide } from './components/WindowsInstallGuide';
import { CursorImageFrame, encodeCurFile } from './utils/cursorBinary';
import {
  downloadFullCursorPackZip,
  downloadWindowsInstallerBundle,
  getLiveCssCursorValue,
  SchemeStateAssignment,
  triggerCursorDownload,
} from './utils/cursorBrowserPreview';

const CUSTOM_CURSORS_KEY = 'cursorforge_custom_cursors_v2';
const FAVORITES_KEY = 'cursorforge_favorites_v2';
const RATINGS_KEY = 'cursorforge_ratings_v2';
const DOWNLOAD_DELTAS_KEY = 'cursorforge_downloads_v2';
const REQUESTS_KEY = 'cursorforge_requests_v2';
const VFX_CONFIG_KEY = 'cursorlegends_vfx_config_v1';

const DEFAULT_VFX_CONFIG: CursorVfxConfig = {
  ...VFX_PRESETS.high,
  soundEnabled: false,
  cursorSize: 48,
};

type StoredCustomCursor = Omit<CursorDesign, 'customCurBlobUrl'>;

async function hydrateStoredCursor(item: StoredCustomCursor): Promise<CursorDesign> {
  if (!item.customDataUrl) return item;
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject();
      img.src = item.customDataUrl!;
    });
    const sizes = [32, 48, 64];
    const frames: CursorImageFrame[] = sizes.map((sz) => {
      const c = document.createElement('canvas');
      c.width = sz;
      c.height = sz;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, sz, sz);
      const scale = sz / 64;
      return {
        width: sz,
        height: sz,
        hotspotX: Math.round(item.hotspotX * scale),
        hotspotY: Math.round(item.hotspotY * scale),
        rgba: ctx.getImageData(0, 0, sz, sz).data,
      };
    });
    const bytes = encodeCurFile(frames);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
    return { ...item, customCurBlobUrl: URL.createObjectURL(blob) };
  } catch {
    return item;
  }
}

export default function App() {
  const [customCursors, setCustomCursors] = useState<CursorDesign[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      return raw
        ? new Set(JSON.parse(raw) as string[])
        : new Set(['long-leather-whip', 'gojo-infinity-void']);
    } catch {
      return new Set(['long-leather-whip']);
    }
  });
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(RATINGS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [downloadDeltas, setDownloadDeltas] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(DOWNLOAD_DELTAS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [designRequests, setDesignRequests] = useState<CursorDesignRequest[]>(() => {
    try {
      const raw = localStorage.getItem(REQUESTS_KEY);
      return raw ? (JSON.parse(raw) as CursorDesignRequest[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedCursorSlug, setSelectedCursorSlug] = useState<string | null>(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#cursor/')) {
      return window.location.hash.replace('#cursor/', '');
    }
    return null;
  });
  const [isWhipArenaOpen, setIsWhipArenaOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.hash === '#whip-arena';
    }
    return false;
  });

  const [whipSettings, setWhipSettings] = useState<WhipSettings>({
    nodeCount: 28,
    segmentLength: 11,
    stiffness: 0.35,
    powerMultiplier: 1.15,
    vfxIntensity: 1.0,
    soundProfile: 'classic',
    showPath: false,
    whipMode: true,
    vfxTheme: 'classic',
  });
  const [browserEffectMode, setBrowserEffectMode] = useState<BrowserEffectMode>('none');
  const [vfxConfig, setVfxConfig] = useState<CursorVfxConfig>(() => {
    try {
      const raw = localStorage.getItem(VFX_CONFIG_KEY);
      if (raw) {
        return { ...DEFAULT_VFX_CONFIG, ...(JSON.parse(raw) as Partial<CursorVfxConfig>) };
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_VFX_CONFIG;
  });

  const [activeSiteCursorId, setActiveSiteCursorId] = useState<string | null>(null);
  const [activeSiteStyle, setActiveSiteStyle] = useState<CursorVisualStyleId>('original');
  const [activeSchemeAssignments, setActiveSchemeAssignments] = useState<
    Record<CursorStateKind, SchemeStateAssignment> | null
  >(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const siteOverlayActive = browserEffectMode === 'whip';

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_CURSORS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredCustomCursor[];
      Promise.all(parsed.map(hydrateStoredCursor)).then(setCustomCursors);
    } catch {
      // Ignore storage read errors
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#whip-arena') {
        setIsWhipArenaOpen(true);
        setSelectedCursorSlug(null);
      } else if (window.location.hash.startsWith('#cursor/')) {
        setIsWhipArenaOpen(false);
        setSelectedCursorSlug(window.location.hash.replace('#cursor/', ''));
      } else {
        setIsWhipArenaOpen(false);
        setSelectedCursorSlug(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3800);
  };

  const allCursors = useMemo(() => {
    return [...customCursors, ...BUILTIN_CURSORS].map((c) => {
      const deltaDownloads = downloadDeltas[c.id] ?? 0;
      const uRate = userRatings[c.id];
      const ratingCount = c.ratingCount + (uRate ? 1 : 0);
      const rating = uRate
        ? (c.rating * c.ratingCount + uRate) / ratingCount
        : c.rating;
      return {
        ...c,
        downloadsCount: c.downloadsCount + deltaDownloads,
        ratingCount,
        rating,
      };
    });
  }, [customCursors, downloadDeltas, userRatings]);

  const whipCursor = useMemo(
    () => allCursors.find((c) => c.id === 'long-leather-whip') ?? allCursors[0],
    [allCursors]
  );

  const weeklyLegendary = useMemo(
    () => allCursors.find((c) => c.id === 'sung-jin-woo-shadow-monarch') ?? allCursors[1],
    [allCursors]
  );

  const featuredCursors = useMemo(
    () => allCursors.filter((c) => c.featured),
    [allCursors]
  );

  const selectedCursor = useMemo(
    () =>
      selectedCursorSlug
        ? allCursors.find((c) => c.slug === selectedCursorSlug || c.id === selectedCursorSlug) ??
          null
        : null,
    [allCursors, selectedCursorSlug]
  );

  const activeSiteCursor = useMemo(
    () => allCursors.find((c) => c.id === activeSiteCursorId) ?? null,
    [allCursors, activeSiteCursorId]
  );

  useEffect(() => {
    const styleId = 'cursorforge-live-cursor';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

    if (!activeSiteCursor && !activeSchemeAssignments) {
      styleEl?.remove();
      document.body.style.cursor = '';
      return;
    }

    const resolveStateCss = (stateKind: CursorStateKind): string => {
      if (activeSchemeAssignments?.[stateKind]) {
        const a = activeSchemeAssignments[stateKind];
        return getLiveCssCursorValue(a.cursor, stateKind, vfxConfig.cursorSize, a.styleId);
      }
      return getLiveCssCursorValue(
        activeSiteCursor!,
        stateKind,
        vfxConfig.cursorSize,
        activeSiteStyle
      );
    };

    const normalCss = resolveStateCss('normal');
    const pointerCss = resolveStateCss('pointer');
    const textCss = resolveStateCss('text');
    const helpCss = resolveStateCss('help');
    const unavailableCss = resolveStateCss('unavailable');
    const moveCss = resolveStateCss('move');
    const workingCss = resolveStateCss('working');
    const loadingCss = resolveStateCss('loading');
    const precisionCss = resolveStateCss('precision');

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = `
      html, body { cursor: ${normalCss}; }
      a, button, [role="button"], select, summary, label[for] { cursor: ${pointerCss}; }
      input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"] { cursor: ${textCss}; }
      [disabled], [aria-disabled="true"] { cursor: ${unavailableCss}; }
      [title] { cursor: ${helpCss}; }
      [draggable="true"] { cursor: ${moveCss}; }
      [aria-busy="true"] { cursor: ${loadingCss}; }
      [data-cursor-role="working"] { cursor: ${workingCss}; }
      [data-cursor-role="precision"] { cursor: ${precisionCss}; }
    `;

    return () => {
      document.getElementById(styleId)?.remove();
      document.body.style.cursor = '';
    };
  }, [activeSiteCursor, activeSiteStyle, activeSchemeAssignments, vfxConfig.cursorSize]);

  const handleUpdateVfxConfig = (partial: Partial<CursorVfxConfig>) => {
    setVfxConfig((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(VFX_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const handleSelectVfxPreset = (preset: EffectIntensityPreset) => {
    handleUpdateVfxConfig(VFX_PRESETS[preset]);
  };

  const inferRecommendedEffect = (cursor: CursorDesign): BrowserEffectMode => {
    const hay = `${cursor.slug} ${cursor.nameEn} ${cursor.category} ${cursor.franchise ?? ''} ${cursor.animeLegendaryCharacter ?? ''} ${cursor.visual.motif}`.toLowerCase();
    if (cursor.visual.silhouette === 'whip') return 'whip';
    if (cursor.visual.motif === 'infinity-rings' || hay.includes('galaxy') || hay.includes('cosmos') || hay.includes('nebula') || hay.includes('astral') || hay.includes('infinity')) {
      return 'galaxy';
    }
    if (hay.includes('dragon') || hay.includes('draconic') || hay.includes('wyrm')) {
      return 'dragon';
    }
    if (
      cursor.visual.silhouette === 'katana' ||
      cursor.visual.silhouette === 'broadsword' ||
      hay.includes('sword') ||
      hay.includes('katana') ||
      hay.includes('blade') ||
      hay.includes('excalibur')
    ) {
      return 'sword';
    }
    if (cursor.visual.motif === 'flame' || hay.includes('fire') || hay.includes('flame') || hay.includes('phoenix') || hay.includes('sukuna') || hay.includes('naruto') || hay.includes('tanjiro') || hay.includes('inferno')) {
      return 'fire';
    }
    if (cursor.visual.motif === 'lightning' || hay.includes('lightning') || hay.includes('sasuke') || hay.includes('thunder') || hay.includes('electric') || hay.includes('volt')) {
      return 'lightning';
    }
    if (hay.includes('ice') || hay.includes('frost') || hay.includes('crystal') || hay.includes('diamond')) {
      return 'ice';
    }
    if (cursor.visual.motif === 'shadow-mist' || cursor.visual.motif === 'blood-drip' || hay.includes('shadow') || hay.includes('horror') || hay.includes('jin-woo') || hay.includes('dark') || hay.includes('death') || hay.includes('reaper')) {
      return 'shadow';
    }
    if (cursor.visual.motif === 'neon-glow' || cursor.visual.motif === 'holo' || hay.includes('neon') || hay.includes('cyber') || hay.includes('holo') || hay.includes('synth') || hay.includes('laser')) {
      return 'neon';
    }
    if (cursor.category === 'anime') {
      return 'anime';
    }
    return 'aura';
  };

  const activateSiteCursor = (
    cursor: CursorDesign,
    styleId: CursorVisualStyleId = 'original'
  ) => {
    if (activeSiteCursorId === cursor.id && activeSiteStyle === styleId && !activeSchemeAssignments) {
      setActiveSiteCursorId(null);
      setActiveSiteStyle('original');
      setActiveSchemeAssignments(null);
      setBrowserEffectMode('none');
      showToast('تمت استعادة مؤشر المتصفح الأصلي.');
      return;
    }
    setActiveSchemeAssignments(null);
    setActiveSiteCursorId(cursor.id);
    setActiveSiteStyle(styleId);
    const rec = inferRecommendedEffect(cursor);
    setBrowserEffectMode(rec);
    showToast(`تم تفعيل مؤشر "${cursor.nameAr}" لجميع الحالات داخل المتصفح.`);
  };

  const applyFullCustomScheme = (
    labelAr: string,
    assignments: Record<CursorStateKind, SchemeStateAssignment>,
    primaryStyle: CursorVisualStyleId
  ) => {
    setActiveSchemeAssignments(assignments);
    setActiveSiteCursorId(assignments.normal.cursor.id);
    setActiveSiteStyle(primaryStyle);
    const rec = inferRecommendedEffect(assignments.normal.cursor);
    setBrowserEffectMode(rec);
    showToast(`تم تفعيل تشكيلة الـ 15 حالة الكاملة: "${labelAr}".`);
  };

  const resetSiteCursorAndEffects = () => {
    setActiveSiteCursorId(null);
    setActiveSiteStyle('original');
    setActiveSchemeAssignments(null);
    setBrowserEffectMode('none');
    showToast('تمت استعادة مؤشر المتصفح الأصلي.');
  };

  const openDetail = (cursor: CursorDesign) => {
    setIsWhipArenaOpen(false);
    setSelectedCursorSlug(cursor.slug);
    window.location.hash = `cursor/${cursor.slug}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWhipArena = () => {
    setSelectedCursorSlug(null);
    setIsWhipArenaOpen(true);
    window.location.hash = 'whip-arena';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeSubpage = () => {
    setSelectedCursorSlug(null);
    setIsWhipArenaOpen(false);
    if (window.location.hash.startsWith('#cursor/') || window.location.hash === '#whip-arena') {
      history.pushState(null, '', window.location.pathname + window.location.search);
    }
  };

  const navigateSection = (sectionId: string) => {
    if (selectedCursor || isWhipArenaOpen) {
      closeSubpage();
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleToggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleRateCursor = (id: string, stars: number) => {
    setUserRatings((prev) => {
      const next = { ...prev, [id]: stars };
      try {
        localStorage.setItem(RATINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    showToast(`تم تسجيل تقييمك (${stars} من 5 نجوم).`);
  };

  const handleDownloadComplete = (cursor: CursorDesign, _filenameLabel: string) => {
    setDownloadDeltas((prev) => {
      const next = { ...prev, [cursor.id]: (prev[cursor.id] ?? 0) + 1 };
      try {
        localStorage.setItem(DOWNLOAD_DELTAS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleAddCursor = (newCursor: CursorDesign) => {
    const updated = [newCursor, ...customCursors];
    setCustomCursors(updated);
    try {
      const serializable: StoredCustomCursor[] = updated.map(
        ({ customCurBlobUrl: _b, ...rest }) => rest
      );
      localStorage.setItem(CUSTOM_CURSORS_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore
    }
    showToast(`تمت إضافة "${newCursor.nameAr}" وتوليد ملف .cur بنجاح.`);
  };

  const handleSubmitDesignRequest = (req: CursorDesignRequest) => {
    const next = [req, ...designRequests];
    setDesignRequests(next);
    try {
      localStorage.setItem(REQUESTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    showToast(`تم استلام طلب تصميم "${req.title}" بنجاح.`);
  };

  const relatedCursors = useMemo(() => {
    if (!selectedCursor) return [];
    return allCursors
      .filter((c) => c.category === selectedCursor.category && c.id !== selectedCursor.id)
      .slice(0, 3);
  }, [allCursors, selectedCursor]);

  return (
    <div className="min-h-screen flex flex-col bg-[#07070A] text-zinc-100">
      <Navbar
        onNavigateSection={navigateSection}
        onOpenWhipArena={openWhipArena}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onOpenRequestModal={() => setIsRequestModalOpen(true)}
        hasActiveSiteCursor={Boolean(activeSiteCursorId || browserEffectMode !== 'none')}
        onResetSiteCursor={resetSiteCursorAndEffects}
      />

      <main className="flex-1">
        {isWhipArenaOpen ? (
          <WhipArenaPage
            settings={whipSettings}
            onUpdateSettings={(partial) =>
              setWhipSettings((prev) => ({ ...prev, ...partial }))
            }
            siteOverlayActive={siteOverlayActive}
            onToggleSiteOverlay={() => {
              const next = siteOverlayActive ? 'none' : 'whip';
              setBrowserEffectMode(next);
              showToast(
                next === 'whip'
                  ? 'تم تفعيل طبقة السوط الفيزيائي التفاعلي على كامل الموقع.'
                  : 'تم إيقاف طبقة السوط الفيزيائي.'
              );
            }}
            onDownloadWhipCur={async () => {
              const res = await triggerCursorDownload(whipCursor, 'cur', 'normal');
              if (res.ok) handleDownloadComplete(whipCursor, res.filename);
            }}
            onDownloadWhipAni={async () => {
              const res = await triggerCursorDownload(whipCursor, 'ani', 'normal');
              if (res.ok) handleDownloadComplete(whipCursor, res.filename);
            }}
            onDownloadWhipZip={async () => {
              const res = await downloadFullCursorPackZip(whipCursor);
              if (res.ok) handleDownloadComplete(whipCursor, res.filename);
            }}
            onDownloadWhipInstaller={async () => {
              const res = await downloadWindowsInstallerBundle(whipCursor);
              if (res.ok) handleDownloadComplete(whipCursor, res.filename);
            }}
            onBack={closeSubpage}
          />
        ) : selectedCursor ? (
          <CursorDetailView
            cursor={selectedCursor}
            relatedCursors={relatedCursors}
            isFavorite={favorites.has(selectedCursor.id)}
            userRating={userRatings[selectedCursor.id] ?? null}
            onToggleFavorite={handleToggleFavorite}
            onRateCursor={handleRateCursor}
            onBack={closeSubpage}
            onSelectCursor={openDetail}
            onToggleSiteCursor={activateSiteCursor}
            activeSiteCursorId={activeSiteCursorId}
            onGoToInstallGuide={() => navigateSection('install-guide')}
            onOpenWhipArena={openWhipArena}
            onDownloadComplete={handleDownloadComplete}
          />
        ) : (
          <>
            <HeroSection
              whipCursor={whipCursor}
              featuredCursors={featuredCursors}
              totalPacksCount={allCursors.length}
              onExploreCatalog={() => navigateSection('catalog')}
              onOpenWhipArena={openWhipArena}
              onViewCursorDetails={openDetail}
              onToggleSiteCursor={activateSiteCursor}
              activeSiteCursorId={activeSiteCursorId}
            />

            <LegendarySpotlightSection
              whipCursor={whipCursor}
              weeklyLegendary={weeklyLegendary}
              onOpenDetail={openDetail}
              onOpenWhipArena={openWhipArena}
              onDownloadNotify={showToast}
            />

            <AllStatesStudioSection
              cursors={allCursors}
              onApplyFullScheme={applyFullCustomScheme}
              onResetScheme={resetSiteCursorAndEffects}
              hasActiveScheme={Boolean(activeSiteCursorId || activeSchemeAssignments)}
              onDownloadNotify={showToast}
            />

            <AnimeLegendarySection
              cursors={allCursors}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onSelectCursor={openDetail}
              onDownloadNotify={showToast}
            />

            <DiscoveryShelves
              cursors={allCursors}
              favorites={favorites}
              onSelectCursor={openDetail}
              onToggleFavorite={handleToggleFavorite}
              onDownloadNotify={showToast}
            />

            <CatalogGrid
              cursors={allCursors}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onSelectCursor={openDetail}
              onDownloadComplete={handleDownloadComplete}
              onBundleNotify={showToast}
            />

            <WindowsInstallGuide
              defaultInstallerCursor={whipCursor}
              availableCursors={featuredCursors.length > 0 ? featuredCursors : allCursors.slice(0, 12)}
              onNotify={showToast}
            />
          </>
        )}
      </main>

      <footer className="bg-[#07070A] py-10 border-t border-zinc-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-sm text-zinc-200" dir="ltr">
              CURSOR <span className="text-red-500">LEGENDS</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>مكتبة مؤشرات Windows الاحترافية (.cur · .ani · .zip)</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={openWhipArena}
              className="text-red-400 hover:text-red-300 transition-colors"
            >
              WHIP ARENA
            </button>
            <button
              type="button"
              onClick={() => navigateSection('anime-legendary')}
              className="hover:text-zinc-200 transition-colors"
            >
              Anime Legendary
            </button>
            <button
              type="button"
              onClick={() => navigateSection('catalog')}
              className="hover:text-zinc-200 transition-colors"
            >
              الكتالوج
            </button>
            <button
              type="button"
              onClick={() => navigateSection('install-guide')}
              className="hover:text-zinc-200 transition-colors"
            >
              التثبيت على Windows
            </button>
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              className="hover:text-zinc-200 transition-colors"
            >
              طلب تصميم
            </button>
          </div>
        </div>
      </footer>

      {/* Non-blocking Safe Site-Wide Interactive VFX & Whip Overlays (disabled inside WHIP ARENA) */}
      <SiteEffectsOverlay
        mode={isWhipArenaOpen ? 'none' : browserEffectMode}
        config={vfxConfig}
        accentHex={activeSiteCursor?.visual.auraHex ?? activeSiteCursor?.visual.accentHex}
        secondaryHex={activeSiteCursor?.visual.secondaryHex}
      />
      <SiteWhipOverlay
        active={siteOverlayActive && !isWhipArenaOpen}
        settings={{
          ...whipSettings,
          vfxIntensity: Math.max(0.25, vfxConfig.glowIntensity),
          powerMultiplier: whipSettings.powerMultiplier * (0.65 + vfxConfig.animationSpeed * 0.35),
        }}
      />

      <SiteCursorDock
        activeCursor={activeSiteCursor}
        quickCursors={featuredCursors.length > 0 ? featuredCursors : allCursors.slice(0, 12)}
        effectMode={browserEffectMode}
        vfxConfig={vfxConfig}
        onSelectCursor={(c) => setActiveSiteCursorId(c.id)}
        onSelectEffect={(eff) => setBrowserEffectMode(eff)}
        onSelectPreset={handleSelectVfxPreset}
        onUpdateVfxConfig={handleUpdateVfxConfig}
        onResetAll={resetSiteCursorAndEffects}
        onDownloadZip={async (c) => {
          const res = await downloadFullCursorPackZip(c);
          if (res.ok) handleDownloadComplete(c, res.filename);
        }}
      />

      <AddCursorModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddCursor={handleAddCursor}
      />

      <RequestCursorModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        requests={designRequests}
        onSubmitRequest={handleSubmitDesignRequest}
      />

      <DownloadStatusToast />

      <DownloadedPackageModal
        onTryCursorInSite={(c) => activateSiteCursor(c, 'original')}
        onChangeCursor={() => navigateSection('catalog')}
      />

      <UseCursorModal
        onTryCursorInSite={(c) => activateSiteCursor(c, 'original')}
        onChangeCursor={() => navigateSection('catalog')}
        onNotify={showToast}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#111118] px-4 py-3 text-xs font-medium text-white shadow-2xl"
        >
          <Check className="h-4 w-4 text-red-500 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
