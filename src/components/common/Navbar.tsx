import React, { useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  ShieldAlert,
  User,
  LogOut,
  Globe,
  Menu,
  X,
  Sparkles,
  ChevronDown
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ProfileSettingsModal } from './ProfileSettingsModal';
import { Logo } from './Logo';

interface NavbarProps {
  currentView: string;
  setCurrentView: (view: string) => void;
  onSelectCategory?: (categoryId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, setCurrentView }) => {
  const { user, userProfile, isAdmin, openLogoutConfirmModal, openAuthModal, openProfileModal, firebaseConnected } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  const avatarURL = userProfile?.photoURL || user?.photoURL || '';

  React.useEffect(() => {
    setImgError(false);
  }, [avatarURL]);

  const navigate = (view: string) => {
    setCurrentView(view);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FFFDF7]/95 neo:bg-[#F7F6EF]/95 backdrop-blur-md border-b border-[#E6DEC8] neo:border-[#073B2E]/10 text-[#182C25] neo:text-[#073B2E] transition-colors">

      {/* Main Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo & Brand */}
          <div
            onClick={() => navigate('home')}
            className="flex items-center cursor-pointer group select-none transition-transform hover:scale-[1.01]"
          >
            <div className="hidden sm:block">
              <Logo variant="horizontal" size="sm" />
            </div>
            <div className="sm:hidden">
              <Logo variant="horizontal" size="sm" showTagline={false} />
            </div>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            <button
              onClick={() => navigate('home')}
              className={`relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                currentView === 'home'
                  ? 'bg-[#FFEFB3]/80 text-[#013E37] neo:bg-[#073B2E]/10 neo:text-[#073B2E] font-semibold shadow-xs ring-1 ring-[#D6AD52]/60 neo:ring-[#073B2E]/20'
                  : 'text-[#5C6358] hover:text-[#013E37] hover:bg-[#FAF7F0] neo:text-[#073B2E]/80 neo:hover:text-[#073B2E] neo:hover:bg-[#073B2E]/5 active:scale-95'
              }`}
            >
              {t('home')}
              {currentView === 'home' && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-[#013E37] neo:bg-[#C9A34E] rounded-full" />
              )}
            </button>

            <button
              onClick={() => navigate('courses')}
              className={`relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                currentView === 'courses' || currentView === 'course-detail' || currentView === 'session-view'
                  ? 'bg-[#FFEFB3]/80 text-[#013E37] neo:bg-[#073B2E]/10 neo:text-[#073B2E] font-semibold shadow-xs ring-1 ring-[#D6AD52]/60 neo:ring-[#073B2E]/20'
                  : 'text-[#5C6358] hover:text-[#013E37] hover:bg-[#FAF7F0] neo:text-[#073B2E]/80 neo:hover:text-[#073B2E] neo:hover:bg-[#073B2E]/5 active:scale-95'
              }`}
            >
              {t('courses')}
              {(currentView === 'courses' || currentView === 'course-detail' || currentView === 'session-view') && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-[#013E37] neo:bg-[#C9A34E] rounded-full" />
              )}
            </button>

            {user && (
              <button
                onClick={() => navigate('student-dashboard')}
                className={`relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                  currentView === 'student-dashboard'
                    ? 'bg-[#FFEFB3]/80 text-[#013E37] neo:bg-emerald-100/70 neo:text-emerald-900 font-semibold shadow-xs ring-1 ring-[#D6AD52]/60'
                    : 'text-[#5C6358] hover:text-[#013E37] hover:bg-[#FAF7F0] active:scale-95'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-[#013E37] neo:text-emerald-600" />
                <span>{t('myLearning')}</span>
                {currentView === 'student-dashboard' && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-[#013E37] neo:bg-emerald-500 rounded-full" />
                )}
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => navigate('admin-dashboard')}
                className={`relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                  currentView.startsWith('admin')
                    ? 'bg-[#FFEFB3]/80 text-[#013E37] border border-[#D6AD52]/60 neo:bg-amber-100 neo:text-amber-900 neo:border-amber-300 font-semibold shadow-xs'
                    : 'text-[#013E37] neo:text-amber-700 hover:bg-[#FAF7F0] neo:hover:bg-amber-50 active:scale-95'
                }`}
              >
                <ShieldAlert className="w-4 h-4 text-[#013E37] neo:text-amber-600" />
                <span>{t('adminPortal')}</span>
              </button>
            )}
          </nav>

          {/* Desktop Auth & Language Controls */}
          <div className="hidden md:flex items-center gap-3">
            {/* Language Switcher */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F0] hover:bg-[#FFEFB3]/60 border border-[#E6DEC8] text-[#182C25] transition text-xs font-semibold cursor-pointer active:scale-95"
              title="Ganti Bahasa / تغيير اللغة"
            >
              <Globe className="w-3.5 h-3.5 text-[#013E37] neo:text-amber-500" />
              <span className="font-arabic" style={{ fontFamily: "'Tajawal', 'Amiri', sans-serif" }}>
                {language === 'id' ? 'العربية (AR)' : 'Bahasa (ID)'}
              </span>
            </button>

            {user ? (
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#FAF7F0] hover:bg-[#FFEFB3]/60 border border-[#E6DEC8] text-[#182C25] transition-all duration-200 hover:border-[#D6AD52] cursor-pointer shadow-xs active:scale-95"
                >
                  {avatarURL && !imgError ? (
                    <img
                      src={avatarURL}
                      alt={userProfile?.displayName || 'Avatar'}
                      className="w-8 h-8 rounded-full object-cover border border-[#D6AD52] shadow-inner shrink-0"
                      onError={() => setImgError(true)}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#013E37] neo:bg-emerald-700 text-white flex items-center justify-center font-bold text-xs uppercase shadow-inner shrink-0">
                      {(userProfile?.displayName || user.email || 'P')[0]}
                    </div>
                  )}
                  <div className="text-left text-xs max-w-[120px] truncate">
                    <p className="font-semibold text-[#182C25] truncate">{userProfile?.displayName || user.email?.split('@')[0]}</p>
                    <p className="text-[10px] text-[#013E37] neo:text-emerald-600">{isAdmin ? 'Administrator' : 'Peserta'}</p>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-[#5C6358] transition-transform duration-200 ${userDropdownOpen ? 'rotate-180 text-[#013E37]' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-[#FFFDF7] border border-[#E6DEC8] rounded-2xl shadow-xl py-2 text-[#182C25] z-50 animate-modal-in">
                    <div className="px-4 py-2 border-b border-[#E6DEC8]">
                      <p className="text-xs text-[#5C6358]">Masuk sebagai</p>
                      <p className="text-sm font-semibold truncate text-[#182C25]">{user.email}</p>
                    </div>

                    <button
                      onClick={() => navigate('student-dashboard')}
                      className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#FAF7F0] flex items-center gap-2 text-[#182C25] transition-colors cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4 text-[#013E37] neo:text-emerald-600" />
                      <span>{t('myLearning')}</span>
                    </button>

                    {isAdmin && (
                      <button
                        onClick={() => navigate('admin-dashboard')}
                        className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#FAF7F0] flex items-center gap-2 text-[#013E37] neo:text-amber-700 transition-colors cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>{t('adminPortal')}</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        openProfileModal();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#FAF7F0] flex items-center gap-2 text-[#182C25] transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 text-[#013E37] neo:text-emerald-600" />
                      <span>Pengaturan Profil</span>
                    </button>

                    <div className="border-t border-[#E6DEC8] my-1"></div>

                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        openLogoutConfirmModal();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t('logout')}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuthModal('login')}
                  className="px-4 py-2 text-xs md:text-sm font-medium text-[#182C25] hover:bg-[#FAF7F0] rounded-xl transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
                >
                  {t('login')}
                </button>
                <button
                  onClick={() => openAuthModal('register')}
                  className="px-4 py-2 text-xs md:text-sm font-semibold bg-[#013E37] hover:bg-[#123D32] neo:bg-emerald-600 neo:hover:bg-emerald-500 text-white rounded-xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 cursor-pointer shadow-md"
                >
                  {t('register')}
                </button>
              </div>
            )}
          </div>

          {/* Mobile Language & Menu Buttons */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] hover:bg-[#FFEFB3]/60 border border-[#E6DEC8] text-[#182C25] transition-all active:scale-95 text-[11px] font-semibold"
              title="Ganti Bahasa / تغيير اللغة"
            >
              <Globe className="w-3.5 h-3.5 text-[#013E37] neo:text-amber-500" />
              <span>{language === 'id' ? 'AR' : 'ID'}</span>
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-[#5C6358] hover:text-[#013E37] hover:bg-[#FAF7F0] rounded-xl transition-all active:scale-95"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#FFFDF7] border-b border-[#E6DEC8] px-4 pt-3 pb-6 space-y-3 animate-fade-in shadow-xl">
          <nav className="space-y-1">
            <button
              onClick={() => navigate('home')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                currentView === 'home'
                  ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-l-2 border-[#013E37]'
                  : 'text-[#182C25] hover:bg-[#FAF7F0]'
              }`}
            >
              {t('home')}
            </button>
            <button
              onClick={() => navigate('courses')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                currentView === 'courses' || currentView === 'course-detail' || currentView === 'session-view'
                  ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-l-2 border-[#013E37]'
                  : 'text-[#182C25] hover:bg-[#FAF7F0]'
              }`}
            >
              {t('courses')}
            </button>
            {user && (
              <button
                onClick={() => navigate('student-dashboard')}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition flex items-center gap-2 ${
                  currentView === 'student-dashboard'
                    ? 'bg-[#FFEFB3]/70 text-[#013E37] font-semibold border-l-2 border-[#013E37]'
                    : 'text-[#182C25] hover:bg-[#FAF7F0]'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-[#013E37]" />
                <span>{t('myLearning')}</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => navigate('admin-dashboard')}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#013E37] hover:bg-[#FAF7F0] flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>{t('adminPortal')}</span>
              </button>
            )}
          </nav>


          <div className="border-t border-[#E6DEC8] pt-3">
            {user ? (
              <div className="space-y-2">
                <div className="px-3 py-2 bg-[#FAF7F0] rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {avatarURL && !imgError ? (
                      <img
                        src={avatarURL}
                        alt={userProfile?.displayName || 'Avatar'}
                        className="w-8 h-8 rounded-full object-cover border border-[#D6AD52] shrink-0"
                        onError={() => setImgError(true)}
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#013E37] text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                        {(userProfile?.displayName || user.email || 'P')[0]}
                      </div>
                    )}
                    <div className="truncate">
                      <p className="text-xs font-semibold text-[#182C25] truncate">{userProfile?.displayName || user.email?.split('@')[0]}</p>
                      <p className="text-[10px] text-[#5C6358] truncate">{user.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openProfileModal();
                    }}
                    className="p-2 text-[#013E37] hover:bg-[#FFEFB3]/60 rounded-lg transition cursor-pointer shrink-0"
                    title="Pengaturan Profil"
                  >
                    <User className="w-4 h-4" />
                  </button>
                </div>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openProfileModal();
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[#013E37] hover:bg-[#FAF7F0] rounded-xl flex items-center gap-2 transition font-medium cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#013E37]" />
                  <span>Pengaturan Profil & Foto</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openLogoutConfirmModal();
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('logout')}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { openAuthModal('login'); setMobileMenuOpen(false); }}
                  className="py-2.5 text-center text-xs font-semibold text-[#182C25] bg-[#FAF7F0] hover:bg-[#FFEFB3]/60 rounded-xl transition active:scale-95 cursor-pointer"
                >
                  {t('login')}
                </button>
                <button
                  onClick={() => { openAuthModal('register'); setMobileMenuOpen(false); }}
                  className="py-2.5 text-center text-xs font-semibold text-white bg-[#013E37] hover:bg-[#123D32] rounded-xl transition active:scale-95 shadow cursor-pointer"
                >
                  {t('register')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
