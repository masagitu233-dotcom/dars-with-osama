import React from 'react';
import {
  Home,
  BookOpen,
  FileText,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  HelpCircle,
  MessageSquare,
  UserCheck,
  Info,
  Library
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

interface AppSidebarProps {
  currentView: string;
  setCurrentView: (view: any) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  onOpenWelcomeModal?: () => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean) => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentView,
  setCurrentView,
  mobileOpen,
  setMobileOpen,
  onOpenWelcomeModal,
  isCollapsed = false
}) => {
  const { t } = useLanguage();
  const { user, isAdmin, openAuthModal } = useAuth();

  const isCoursesActive =
    currentView === 'courses' ||
    currentView === 'course-detail' ||
    currentView === 'session-view' ||
    currentView === 'quiz-view';

  const isBlogActive = currentView === 'blog' || currentView === 'blog-detail';
  const isLibraryActive =
    currentView === 'library' ||
    currentView === 'library-detail' ||
    currentView === 'library-read';
  const isStudentDashboardActive = currentView === 'student-dashboard';
  const isAdminDashboardActive = currentView === 'admin-dashboard';

  const navItems: Array<{
    id: string;
    href?: string;
    label: string;
    sublabel: string;
    icon: typeof Home;
    active: boolean;
  }> = [
    {
      id: 'home',
      href: '/',
      label: 'Beranda',
      sublabel: 'Ringkasan & Sorotan',
      icon: Home,
      active: currentView === 'home'
    },
    {
      id: 'blog',
      href: '/blog',
      label: 'Artikel & Catatan',
      sublabel: 'Kajian & Faedah Ilmiah',
      icon: FileText,
      active: isBlogActive
    },
    {
      id: 'library',
      href: '/library',
      label: 'Library Digital',
      sublabel: 'Koleksi Buku & Kitab',
      icon: Library,
      active: isLibraryActive
    },
    {
      id: 'public-qa',
      href: '/tanya-jawab',
      label: 'Tanya Jawab (Q&A)',
      sublabel: 'Arsip Jawaban Ilmiah',
      icon: HelpCircle,
      active: currentView === 'public-qa'
    },
    {
      id: 'courses',
      href: '/courses',
      label: 'Katalog Pembelajaran',
      sublabel: 'Kitab, Video & Kuis',
      icon: BookOpen,
      active: isCoursesActive
    },
    {
      id: 'instructor-profile',
      href: '/profil-pengajar',
      label: 'Profil Pengajar',
      sublabel: 'Biografi & Sanad Keilmuan',
      icon: UserCheck,
      active: currentView === 'instructor-profile'
    },
    {
      id: 'consultation',
      label: 'Ruang Konsultasi',
      sublabel: 'Tanya Ustaz & Privat',
      icon: MessageSquare,
      active: currentView === 'consultation'
    }
  ];

  const handleNavClick = (view: string) => {
    setCurrentView(view);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-x-0 top-[var(--app-header-height,54px)] bottom-0 z-30 bg-[#0B2E28]/45 neo:bg-black/60 backdrop-blur-xs lg:hidden animate-fade-in cursor-pointer"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Panel: Strictly full-width open or completely hidden */}
      <aside
        id="app-sidebar"
        data-testid="app-sidebar"
        data-desktop-open={!isCollapsed ? 'true' : 'false'}
        data-mobile-open={mobileOpen ? 'true' : 'false'}
        aria-label="Navigasi Utama Dars with Osama"
        className={`fixed top-[var(--app-header-height,54px)] lg:top-0 left-0 bottom-0 z-[35] lg:z-40 flex flex-col bg-[#FFFDF7] text-[#182C25] border-r border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-r-2 neo:border-[#171717] transition-[transform,opacity,visibility] duration-300 ease-in-out select-none w-[272px] sm:w-[300px] max-w-[85vw] lg:w-[232px] lg:max-w-none ${
          mobileOpen
            ? 'translate-x-0 opacity-100 visible pointer-events-auto shadow-xl neo:shadow-[8px_0px_0px_#171717]'
            : '-translate-x-full opacity-0 invisible pointer-events-none shadow-none'
        } ${
          isCollapsed
            ? 'lg:-translate-x-full lg:opacity-0 lg:invisible lg:pointer-events-none lg:shadow-none'
            : 'lg:translate-x-0 lg:opacity-100 lg:visible lg:pointer-events-auto lg:shadow-none'
        }`}
      >
        {/* Navigation Links Area */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5 bg-[#FFFDF7] neo:bg-[#FAF7F0]">
          {/* Primary Public & Learning Navigation */}
          <div className="space-y-1.5">
            <p className="px-2 text-[10px] font-semibold neo:font-extrabold uppercase tracking-[0.14em] text-[#5C6358] neo:text-[#123D32] mb-2">
              Menu Utama
            </p>

            {navItems.map((item) => {
              const Icon = item.icon;
              const sharedClassName = `w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-all duration-150 cursor-pointer group relative border neo:rounded-md neo:border-2 ${
                item.active
                  ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-[#D6AD52]/70 shadow-2xs neo:bg-[#D6AD52] neo:text-[#171717] neo:font-extrabold neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717]'
                  : 'bg-[#FFFDF7] hover:bg-[#FAF7F0] text-[#182C25] border-transparent hover:border-[#E6DEC8] neo:bg-white neo:hover:bg-[#EFE5D2] neo:text-[#171717] neo:border-[#171717]/35 neo:hover:border-[#171717]'
              }`;

              const innerContent = (
                <>
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors border ${
                      item.active
                        ? 'bg-[#013E37] text-[#FFEFB3] border-[#013E37] neo:bg-[#123D32] neo:text-[#D6AD52] neo:border-[1.5px] neo:border-[#171717]'
                        : 'bg-[#FAF7F0] text-[#013E37] border-[#E6DEC8] group-hover:border-[#D6AD52] neo:bg-[#EFE5D2] neo:text-[#123D32] neo:border-[1.5px] neo:border-[#171717]/25 neo:group-hover:border-[#171717]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="overflow-hidden flex-1">
                    <p className={`text-xs font-semibold neo:font-extrabold truncate leading-tight ${
                      item.active ? 'text-[#013E37] neo:text-[#171717]' : 'text-[#182C25] neo:text-[#171717]'
                    }`}>
                      {item.label}
                    </p>
                    <p
                      className={`text-[10px] truncate mt-0.5 font-medium neo:font-semibold ${
                        item.active
                          ? 'text-[#123D32] neo:text-[#171717]/80'
                          : 'text-[#5C6358] neo:text-[#626A66]'
                      }`}
                    >
                      {item.sublabel}
                    </p>
                  </div>

                  {/* Active Indicator Pill */}
                  {item.active && (
                    <span className="w-1.5 h-1.5 neo:w-2 neo:h-2 rounded-full bg-[#013E37] neo:bg-[#123D32] shrink-0" />
                  )}
                </>
              );

              if (item.href) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    data-testid={`nav-${item.id}`}
                    aria-current={item.active ? 'page' : undefined}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault();
                        handleNavClick(item.id);
                      }
                    }}
                    className={sharedClassName}
                  >
                    {innerContent}
                  </a>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  onClick={() => handleNavClick(item.id)}
                  className={sharedClassName}
                >
                  {innerContent}
                </button>
              );
            })}
          </div>

          {/* Student Dashboard & Admin Navigation */}
          <div className="space-y-1.5 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717]/15">
            <p className="px-2 text-[10px] font-semibold neo:font-extrabold uppercase tracking-[0.14em] text-[#5C6358] neo:text-[#123D32] mb-2">
              Ruang Siswa
            </p>

            <button
              type="button"
              data-testid="nav-student-dashboard"
              onClick={() => {
                if (user) {
                  handleNavClick('student-dashboard');
                } else {
                  openAuthModal('login');
                }
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-all duration-150 cursor-pointer group border neo:rounded-md neo:border-2 ${
                isStudentDashboardActive
                  ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-[#D6AD52]/70 shadow-2xs neo:bg-[#D6AD52] neo:text-[#171717] neo:font-extrabold neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717]'
                  : 'bg-[#FFFDF7] hover:bg-[#FAF7F0] text-[#182C25] border-transparent hover:border-[#E6DEC8] neo:bg-white neo:hover:bg-[#EFE5D2] neo:text-[#171717] neo:border-[#171717]/35'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                  isStudentDashboardActive
                    ? 'bg-[#013E37] text-[#FFEFB3] border-[#013E37] neo:bg-[#123D32] neo:text-[#D6AD52] neo:border-[1.5px] neo:border-[#171717]'
                    : 'bg-[#FAF7F0] text-[#013E37] border-[#E6DEC8] neo:bg-[#EFE5D2] neo:text-[#123D32] neo:border-[1.5px] neo:border-[#171717]/25'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
              </div>
              <div className="overflow-hidden flex-1">
                <p className="text-xs font-semibold neo:font-extrabold truncate leading-tight">
                  Dashboard Siswa
                </p>
                <p
                  className={`text-[10px] truncate mt-0.5 font-medium neo:font-semibold ${
                    isStudentDashboardActive
                      ? 'text-[#123D32] neo:text-[#171717]/80'
                      : 'text-[#5C6358] neo:text-[#626A66]'
                  }`}
                >
                  {user ? 'Progres, Nilai & Sertifikat' : 'Masuk untuk Melihat Progres'}
                </p>
              </div>
            </button>

            {isAdmin && (
              <button
                type="button"
                data-testid="nav-admin-dashboard"
                onClick={() => handleNavClick('admin-dashboard')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-all duration-150 cursor-pointer group border neo:rounded-md neo:border-2 ${
                  isAdminDashboardActive
                    ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-[#D6AD52]/70 shadow-2xs neo:bg-[#D6AD52] neo:text-[#171717] neo:font-extrabold neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717]'
                    : 'bg-[#FFFDF7] hover:bg-[#FAF7F0] text-[#013E37] border-transparent hover:border-[#E6DEC8] neo:bg-white neo:hover:bg-[#EFE5D2] neo:text-[#123D32] neo:border-[#171717]/35'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                    isAdminDashboardActive
                      ? 'bg-[#013E37] text-[#FFEFB3] border-[#013E37] neo:bg-[#123D32] neo:text-[#D6AD52] neo:border-[1.5px] neo:border-[#171717]'
                      : 'bg-[#FAF7F0] text-[#013E37] border-[#E6DEC8] neo:bg-[#EFE5D2] neo:text-[#123D32] neo:border-[1.5px] neo:border-[#171717]/25'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                </div>
                <div className="overflow-hidden flex-1">
                  <p className="text-xs font-semibold neo:font-extrabold truncate leading-tight">
                    Admin Panel
                  </p>
                  <p
                    className={`text-[10px] truncate mt-0.5 font-medium neo:font-semibold ${
                      isAdminDashboardActive
                        ? 'text-[#123D32] neo:text-[#171717]/80'
                        : 'text-[#5C6358] neo:text-[#626A66]'
                    }`}
                  >
                    Kelola Materi &amp; Artikel
                  </p>
                </div>
              </button>
            )}
          </div>

          {/* Callout Quote Card & Welcome Info */}
          <div className="mt-3 p-3.5 rounded-xl bg-[#FAF7F0] border border-[#E6DEC8] shadow-2xs neo:rounded-md neo:bg-[#E5EEE7] neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] space-y-1.5 text-[#182C25] neo:text-[#171717]">
            <div className="flex items-center justify-between text-[#013E37] neo:text-[#123D32] text-[10px] font-bold neo:font-extrabold uppercase tracking-wider">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#D6AD52] neo:text-[#123D32]" />
                <span>Majelis Ilmu</span>
              </span>
              {onOpenWelcomeModal && (
                <button
                  type="button"
                  onClick={onOpenWelcomeModal}
                  className="hover:underline flex items-center gap-0.5 cursor-pointer text-[#013E37] neo:text-[#123D32]"
                  title="Tentang Platform"
                >
                  <Info className="w-3 h-3" />
                  <span>Info</span>
                </button>
              )}
            </div>
            <p className="font-amiri text-base text-[#013E37] neo:text-[#123D32] leading-relaxed text-right" dir="rtl">
              مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا
            </p>
            <p className="text-[11px] text-[#5C6358] neo:text-[#626A66] leading-snug font-medium">
              Pelajari matan ilmiah, simak video syarah, dan uji pemahaman secara bertahap.
            </p>
          </div>
        </div>

        {/* Bottom Platform Identity Footer (duplicate collapse button removed) */}
        <div className="p-3 border-t border-[#E6DEC8] bg-[#FAF7F0] neo:border-t-2 neo:border-[#171717] neo:bg-[#EFE5D2] shrink-0">
          <div className="text-center py-1">
            <p className="text-[10px] font-medium neo:font-bold text-[#5C6358] neo:text-[#626A66]">
              Dars with Osama • Platform Ilmu Syar'i
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};
