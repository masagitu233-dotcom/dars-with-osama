import React, { useEffect, useRef } from 'react';
import {
  User as UserIcon,
  Settings,
  LogOut
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { LogoSymbol } from './Logo';

interface AppHeaderProps {
  currentView: string;
  setCurrentView: (view: any) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean) => void;
  searchQuery?: string;
  setSearchQuery?: (query: string) => void;
  onOpenWelcomeModal?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentView,
  setCurrentView,
  mobileOpen,
  setMobileOpen,
  isCollapsed = false,
  setIsCollapsed
}) => {
  const { t } = useLanguage();
  const {
    user,
    userProfile,
    openAuthModal,
    openLogoutConfirmModal,
    openProfileModal
  } = useAuth();

  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === 'undefined') return;

    const syncHeight = () => {
      const height = el.getBoundingClientRect().height;
      if (height > 0) {
        document.documentElement.style.setProperty('--app-header-height', `${Math.round(height)}px`);
      }
    };

    syncHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [currentView, user]);

  return (
    <header
      ref={headerRef}
      data-testid="app-header"
      className="sticky top-0 z-40 lg:z-30 w-full bg-[#FFFDF7]/95 backdrop-blur-sm border-b border-[#E6DEC8] neo:bg-white neo:backdrop-blur-none neo:border-b-2 neo:border-[#171717] transition-colors duration-200"
    >
      <div className="max-w-[1360px] mx-auto px-3 md:px-5 lg:px-6 h-13 md:h-14 flex items-center justify-between gap-2 md:gap-3">
        
        {/* Left: Interactive Logo as the sole Sidebar Toggle & Dars Online Direct Link */}
        <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0 shrink">
          {/* Mobile & Tablet (< lg): Logo acts as the sole interactive sidebar toggle button */}
          <button
            type="button"
            data-testid="sidebar-toggle-mobile"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
            aria-label={mobileOpen ? "Tutup sidebar" : "Buka sidebar"}
            title={mobileOpen ? "Tutup sidebar" : "Buka sidebar"}
            className="lg:hidden flex items-center gap-2 py-1 px-1.5 -ml-0.5 md:-ml-1 rounded-lg border border-transparent hover:border-[#E6DEC8] hover:bg-[#FAF7F0] neo:rounded-md neo:border-2 neo:border-transparent neo:hover:border-[#171717] neo:hover:bg-[#EFE5D2] neo:active:translate-x-[1px] neo:active:translate-y-[1px] transition cursor-pointer group text-left min-w-0"
          >
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg border border-[#D6AD52]/50 bg-[#013E37] shadow-xs neo:rounded-md neo:border-[1.5px] neo:md:border-2 neo:border-[#171717] neo:shadow-[1.5px_1.5px_0px_#171717] neo:md:shadow-[2px_2px_0px_#171717] neo:bg-[#123D32] flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
              <LogoSymbol className="w-6 h-6 md:w-7 md:h-7" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-serif-brand font-bold neo:font-extrabold text-xs md:text-sm tracking-tight leading-none text-[#182C25] neo:text-[#171717] whitespace-nowrap truncate">
                Dars <span className="font-normal italic text-[#B88928] neo:text-[#D6AD52]">with</span> Osama
              </span>
              <span className="text-[7px] md:text-[8px] font-sans font-semibold neo:font-extrabold tracking-[0.11em] md:tracking-[0.15em] leading-none uppercase text-[#5C6358] neo:text-[#237A70] mt-0.5 whitespace-nowrap">
                {mobileOpen ? 'TUTUP SIDEBAR' : 'BUKA SIDEBAR'}
              </span>
            </div>
          </button>

          {/* Desktop (>= lg): Header Logo is the sole interactive sidebar toggle button */}
          {setIsCollapsed && (
            <button
              type="button"
              data-testid="sidebar-toggle-desktop"
              onClick={() => setIsCollapsed(!isCollapsed)}
              aria-expanded={!isCollapsed}
              aria-controls="app-sidebar"
              aria-label={isCollapsed ? "Buka sidebar" : "Tutup sidebar"}
              title={isCollapsed ? "Buka sidebar" : "Tutup sidebar"}
              className="hidden lg:flex items-center gap-2 px-1.5 py-1 rounded-lg border border-transparent hover:border-[#E6DEC8] hover:bg-[#FAF7F0] neo:rounded-md neo:border-2 neo:border-transparent neo:hover:border-[#171717]/40 neo:hover:bg-[#EFE5D2] transition cursor-pointer group text-left"
            >
              <div className="w-7 h-7 rounded-lg border border-[#D6AD52]/50 bg-[#013E37] shadow-xs neo:rounded-md neo:border-2 neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717] neo:bg-[#123D32] flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                <LogoSymbol className="w-6 h-6" />
              </div>
              <div className="flex flex-col">
                <span className="font-serif-brand font-bold neo:font-extrabold text-xs tracking-tight leading-none text-[#182C25] neo:text-[#171717]">
                  Dars <span className="font-normal italic text-[#B88928] neo:text-[#D6AD52]">with</span> Osama
                </span>
                <span className="text-[7.5px] font-sans font-semibold neo:font-extrabold tracking-[0.14em] uppercase text-[#5C6358] neo:text-[#237A70] mt-0.5">
                  {isCollapsed ? 'BUKA SIDEBAR' : 'TUTUP SIDEBAR'}
                </span>
              </div>
            </button>
          )}

          {/* Dars Online Direct Button */}
          <button
            type="button"
            onClick={() => setCurrentView('courses')}
            title="Katalog Pembelajaran Dars Online"
            className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#FFEFB3]/75 hover:bg-[#FFEFB3] text-[#013E37] border border-[#D6AD52]/60 text-[11px] font-semibold tracking-wide shadow-2xs neo:px-2.5 neo:py-1 neo:rounded-md neo:bg-[#123D32] neo:hover:bg-[#195344] neo:text-[#FAF7F0] neo:border-[1.5px] neo:md:border-2 neo:border-[#171717] neo:text-[10px] neo:md:text-[11px] neo:uppercase neo:tracking-wider neo:font-extrabold neo:shadow-[1.5px_1.5px_0px_#171717] neo:md:shadow-[2px_2px_0px_#171717] shrink-0 cursor-pointer neo:active:translate-x-[1px] neo:active:translate-y-[1px] neo:active:shadow-none transition"
          >
            Dars Online
          </button>
        </div>

        {/* Right Controls: User Auth / Profile */}
        <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
          
          {/* User Profile or Login CTA */}
          {user ? (
            <div className="flex items-center gap-1.5 pl-2 border-l border-[#E6DEC8] neo:border-l-[1.5px] neo:md:border-l-2 neo:border-[#171717]/20">
              <button
                type="button"
                onClick={openProfileModal}
                title="Pengaturan Profil & Akun"
                className="flex items-center gap-1.5 py-1 px-2 rounded-lg border border-[#E6DEC8] bg-[#FFFDF7] hover:bg-[#FAF7F0] hover:border-[#D6AD52] transition cursor-pointer shadow-2xs neo:rounded-md neo:border-[1.5px] neo:md:border-2 neo:border-[#171717] neo:bg-white neo:hover:bg-[#EFE5D2] neo:shadow-[1.5px_1.5px_0px_#171717] neo:md:shadow-[2px_2px_0px_#171717]"
              >
                <div className="w-5 h-5 md:w-5.5 md:h-5.5 rounded-md bg-[#013E37] text-[#FFEFB3] flex items-center justify-center font-bold text-[10px] md:text-[11px] uppercase border border-[#D6AD52]/40 neo:rounded-sm neo:bg-[#D6AD52] neo:text-[#171717] neo:font-extrabold neo:border-[#171717] overflow-hidden shrink-0">
                  {userProfile?.photoURL || user.photoURL ? (
                    <img
                      src={userProfile?.photoURL || user.photoURL || ''}
                      alt={userProfile?.displayName || 'User'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (userProfile?.displayName || user.displayName || user.email || 'U')[0]
                  )}
                </div>
                <span className="text-[11px] font-semibold neo:font-extrabold text-[#182C25] neo:text-[#171717] max-w-[110px] truncate hidden md:block">
                  {userProfile?.displayName || user.displayName || user.email?.split('@')[0]}
                </span>
                <Settings className="w-3.5 h-3.5 text-[#5C6358] neo:text-[#626A66] hidden sm:block" />
              </button>

              <button
                type="button"
                onClick={openLogoutConfirmModal}
                className="flex items-center justify-center w-8 h-8 md:w-8.5 md:h-8.5 text-[#5C6358] hover:text-red-600 hover:bg-red-50 rounded-lg border border-[#E6DEC8] hover:border-red-200 bg-[#FFFDF7] neo:text-white neo:hover:bg-[#B83D3D] neo:rounded-md neo:border-[1.5px] neo:md:border-2 neo:border-[#171717] neo:bg-[#D9534F] neo:shadow-[1.5px_1.5px_0px_#171717] neo:md:shadow-[2px_2px_0px_#171717] transition cursor-pointer"
                title="Keluar"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-1.5 bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] rounded-lg text-[11px] md:text-xs font-semibold transition border border-[#013E37] shadow-xs neo:rounded-md neo:bg-[#123D32] neo:hover:bg-[#0E2F26] neo:font-extrabold neo:border-[1.5px] neo:md:border-2 neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717] neo:active:translate-x-[1px] neo:active:translate-y-[1px] neo:active:shadow-none cursor-pointer shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#FFEFB3] neo:text-[#D6AD52]" />
              <span className="whitespace-nowrap">Masuk Akun</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
};
