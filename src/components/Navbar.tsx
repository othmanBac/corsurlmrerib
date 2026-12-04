import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onNavigateSection: (sectionId: string) => void;
  onOpenWhipArena: () => void;
  onOpenAddModal: () => void;
  onOpenRequestModal: () => void;
  hasActiveSiteCursor: boolean;
  onResetSiteCursor: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigateSection,
  onOpenWhipArena,
  onOpenAddModal,
  onOpenRequestModal,
  hasActiveSiteCursor,
  onResetSiteCursor,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    {
      id: 'whip-arena',
      label: 'WHIP ARENA',
      action: () => {
        setMobileOpen(false);
        onOpenWhipArena();
      },
    },
    { id: 'all-states-studio', label: 'الحالات الـ 15', action: () => handleNav('all-states-studio') },
    { id: 'anime-legendary', label: 'أنمي أسطوري', action: () => handleNav('anime-legendary') },
    { id: 'catalog', label: 'الكتالوج', action: () => handleNav('catalog') },
    { id: 'install-guide', label: 'التثبيت', action: () => handleNav('install-guide') },
  ];

  const handleNav = (id: string) => {
    setMobileOpen(false);
    onNavigateSection(id);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#07070A]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('hero')}
          className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-sm"
          dir="ltr"
        >
          CURSOR <span className="text-red-500">LEGENDS</span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className="whitespace-nowrap shrink-0 py-1 text-zinc-300 hover:text-white transition-colors duration-150 border-b border-transparent hover:border-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary CTA (+ reset active cursor if active) */}
        <div className="flex items-center gap-3 shrink-0">
          {hasActiveSiteCursor && (
            <button
              type="button"
              onClick={onResetSiteCursor}
              className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-medium text-zinc-300 border border-zinc-700 hover:border-purple-500 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              إلغاء المؤشر النشط
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddModal}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            إضافة مؤشر
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-md border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-zinc-800 bg-[#0B0B10] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className="block w-full text-right px-3 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800/60 rounded-md"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-zinc-800 flex flex-col gap-2">
            {hasActiveSiteCursor && (
              <button
                type="button"
                onClick={() => {
                  onResetSiteCursor();
                  setMobileOpen(false);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium text-zinc-200 border border-zinc-700 rounded-md"
              >
                إلغاء المؤشر النشط
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAddModal();
              }}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-500 rounded-md"
            >
              إضافة مؤشر جديد
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
