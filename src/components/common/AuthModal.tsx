import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Eye,
  EyeOff,
  Info
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { LogoSymbol } from './Logo';
import { auth } from '../../firebase/config';
import { enrollUser } from '../../firebase/services';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal,
    loginWithEmail,
    signupWithEmail,
    loginWithGoogle,
    resetPassword,
    pendingAction,
    clearPendingAction
  } = useAuth();
  const { t, language } = useLanguage();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!authModalOpen) return null;

  const handleTabSwitch = (tab: 'login' | 'register' | 'forgot') => {
    setError(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
    openAuthModal(tab);
  };

  const executePending = async () => {
    try {
      if (pendingAction?.type === 'enroll' && pendingAction.courseId && auth.currentUser) {
        await enrollUser(auth.currentUser.uid, pendingAction.courseId).catch(err => {
          console.warn('Auto enrollment after auth error:', err);
        });
      }
      if (pendingAction?.onSuccess) {
        pendingAction.onSuccess();
      }
    } finally {
      clearPendingAction();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (authModalTab === 'login') {
        if (!email.trim() || !password) {
          throw new Error('Alamat email dan kata sandi wajib diisi.');
        }
        await loginWithEmail(email.trim(), password);
        await executePending();
      } else if (authModalTab === 'register') {
        if (!displayName.trim()) {
          throw new Error('Nama lengkap / Kunyah wajib diisi.');
        }
        if (!email.trim()) {
          throw new Error('Alamat email wajib diisi.');
        }
        if (!password || password.length < 6) {
          throw new Error('Kata sandi pendaftaran minimal 6 karakter.');
        }
        if (password !== confirmPassword) {
          throw new Error('Konfirmasi kata sandi tidak cocok. Harap pastikan kedua kolom kata sandi terisi sama.');
        }
        await signupWithEmail(email.trim(), password, displayName.trim());
        await executePending();
      } else if (authModalTab === 'forgot') {
        if (!email.trim()) {
          throw new Error('Masukkan alamat email yang terdaftar.');
        }
        await resetPassword(email.trim());
        setSuccessMsg(
          'Tautan pemulihan password telah dikirim ke email kamu. Silakan periksa kotak masuk (Inbox) atau folder Spam/Promosi, lalu ikuti petunjuk untuk membuat password baru khusus akun Dars with Osama.'
        );
        setLoading(false);
        return;
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      let message = 'Terjadi kesalahan saat memproses permintaan.';
      const code = err?.code || '';

      const rawMsg = err instanceof Error ? err.message : String(err || '');
      if (
        code.includes('token-service') ||
        rawMsg.includes('securetoken.googleapis.com') ||
        rawMsg.includes('token-service-api') ||
        rawMsg.includes('Fetching auth token failed')
      ) {
        message = 'Layanan Secure Token Service API di Google Cloud Project belum diaktifkan oleh pemilik proyek. Akses pembelajaran, silabus, artikel, dan kuis mode tamu tetap dapat digunakan dengan lancar.';
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        message = 'Email atau password akun tidak cocok. Harap periksa kembali atau gunakan tombol "Lupa password akun Dars with Osama?".';
      } else if (code === 'auth/email-already-in-use') {
        message = 'Email ini sudah terdaftar. Silakan beralih ke tab "Masuk" atau gunakan tautan "Lupa password akun Dars with Osama?" jika Anda lupa kata sandi.';
      } else if (code === 'auth/weak-password') {
        message = 'Password terlalu pendek. Gunakan minimal 6 karakter yang mudah Anda ingat.';
      } else if (code === 'auth/invalid-email') {
        message = 'Format alamat email tidak valid (contoh yang benar: nama@email.com).';
      } else if (code === 'auth/too-many-requests') {
        message = 'Terlalu banyak percobaan masuk yang gagal. Akses ditangguhkan sementara demi keamanan. Silakan tunggu beberapa saat atau pulihkan kata sandi.';
      } else if (code === 'auth/network-request-failed') {
        message = 'Gagal terhubung ke server. Periksa jaringan internet Anda lalu coba lagi.';
      } else if (code === 'auth/user-disabled') {
        message = 'Akun ini telah dinonaktifkan oleh administrator. Silakan hubungi pengelola Dars with Osama.';
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const success = await loginWithGoogle();
      if (success) {
        await executePending();
      }
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request' ||
        err?.message?.includes('popup-closed-by-user')
      ) {
        return;
      }
      if (err?.code === 'auth/popup-blocked') {
        setError('Jendela popup diblokir oleh browser. Silakan izinkan popup untuk situs ini atau gunakan pendaftaran Email & Kata Sandi.');
      } else if (err?.code === 'auth/unauthorized-domain') {
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'Netlify';
        setError(
          `Domain saat ini (${domain}) belum terdaftar di Authorized Domains Firebase.\n\n` +
          `Cara Mengatasi:\n` +
          `1. Buka Firebase Console > Authentication > Settings > Authorized Domains.\n` +
          `2. Klik "Add Domain" dan masukkan: ${domain}\n` +
          `3. Setelah disimpan, klik kembali tombol "Lanjutkan dengan Google".`
        );
      } else if (err?.code === 'auth/operation-not-allowed') {
        setError('Metode login Google belum diaktifkan di Firebase Console (Authentication > Sign-in method > Google).');
      } else {
        setError(err?.message || 'Gagal masuk dengan Google. Anda juga dapat menggunakan Email & Kata Sandi.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md my-auto bg-[#FFFDF7] neo:bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[6px_6px_0px_#292D2B] text-[#182C25] neo:text-[#292D2B] max-h-[92dvh] overflow-y-auto animate-modal-in">
        {/* Top Header Strip */}
        <div className="bg-[#013E37] neo:bg-[#123D32] text-white px-5 py-4 border-b border-[#123D32] neo:border-b-2 neo:border-[#292D2B] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LogoSymbol className="w-8 h-8" />
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-widest text-[#FFEFB3] neo:text-[#D6AD52]">
                Portal Tholabul Ilmi
              </span>
              <h2 className="text-base font-bold font-serif text-white leading-tight">
                {authModalTab === 'login' && 'Masuk ke Dars with Osama'}
                {authModalTab === 'register' && 'Buat Akun Dars with Osama'}
                {authModalTab === 'forgot' && 'Pemulihan Password'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Tutup jendela login"
            className="p-1.5 bg-white/10 neo:bg-[#243A56] text-white neo:text-[#FAF7F0] hover:bg-white/20 neo:hover:bg-[#D6AD52] neo:hover:text-[#292D2B] border border-white/20 neo:border-2 neo:border-[#D6AD52]/60 rounded-lg neo:rounded-md transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div data-aos="fade-up" className="p-5 sm:p-6">
          {/* Context Notice */}
          <p className="text-xs text-[#5C6358] neo:text-[#292D2B]/80 mb-4 leading-relaxed">
            {pendingAction ? (
              <span className="block p-3 bg-[#FFEFB3]/70 neo:bg-[#D6AD52]/20 border border-[#D6AD52]/70 neo:border-2 neo:border-[#292D2B] rounded-xl neo:rounded-md font-semibold neo:font-bold text-[#013E37] neo:text-[#292D2B]">
                {pendingAction.type === 'quiz' && 'Silakan masuk ke akun Dars with Osama untuk memulai evaluasi kuis dan menyimpan nilai Anda.'}
                {pendingAction.type === 'enroll' && 'Silakan masuk ke akun Dars with Osama untuk mulai belajar dan melacak kemajuan belajar.'}
                {pendingAction.type === 'session' && 'Silakan masuk ke akun Dars with Osama untuk mulai belajar dan memutar video syarah lengkap.'}
              </span>
            ) : (
              authModalTab === 'register'
                ? 'Daftar gratis untuk mengakses video syarah, naskah kajian, dan evaluasi kuis.'
                : authModalTab === 'forgot'
                ? 'Atur ulang password khusus akun Dars with Osama Anda.'
                : 'Akses penuh kelas syarah, evaluasi kuis, dan pencatatan progres belajar.'
            )}
          </p>

          {/* Tab Buttons (Login vs Register) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] rounded-xl neo:rounded-md mb-4">
            <button
              type="button"
              onClick={() => handleTabSwitch('login')}
              className={`py-2 text-xs sm:text-sm font-bold rounded-lg neo:rounded transition-all cursor-pointer min-h-[40px] ${
                authModalTab === 'login'
                  ? 'bg-[#013E37] neo:bg-[#123D32] text-white neo:text-[#D6AD52] border border-[#013E37] neo:border-[#292D2B] shadow-xs neo:shadow-none'
                  : 'text-[#5C6358] neo:text-[#292D2B]/70 hover:text-[#182C25] neo:hover:text-[#292D2B]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('register')}
              className={`py-2 text-xs sm:text-sm font-bold rounded-lg neo:rounded transition-all cursor-pointer min-h-[40px] ${
                authModalTab === 'register'
                  ? 'bg-[#013E37] neo:bg-[#123D32] text-white neo:text-[#D6AD52] border border-[#013E37] neo:border-[#292D2B] shadow-xs neo:shadow-none'
                  : 'text-[#5C6358] neo:text-[#292D2B]/70 hover:text-[#182C25] neo:hover:text-[#292D2B]'
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          {/* Alerts */}
          {error && (
            <div className="mb-4 p-3.5 bg-red-50 neo:bg-[#F04438]/15 border border-red-200 neo:border-2 neo:border-[#F04438] rounded-xl neo:rounded-md text-red-900 neo:text-[#292D2B] text-xs flex items-start gap-2.5 shadow-xs neo:shadow-[3px_3px_0px_#F04438] whitespace-pre-line">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F04438]" />
              <div className="flex-1 font-medium leading-relaxed">{error}</div>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3.5 bg-[#FFEFB3]/70 neo:bg-[#123D32] border border-[#D6AD52]/70 neo:border-2 neo:border-[#D6AD52] rounded-xl neo:rounded-md text-[#013E37] neo:text-[#FAF7F0] text-xs flex items-start gap-2.5 shadow-xs neo:shadow-[3px_3px_0px_#292D2B]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#013E37] neo:text-[#D6AD52]" />
              <span className="leading-relaxed font-medium">{successMsg}</span>
            </div>
          )}

          {/* Google Sign In Button */}
          {authModalTab !== 'forgot' && (
            <div className="mb-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 bg-[#FFFDF7] hover:bg-[#FAF7F0] neo:hover:bg-[#D6AD52]/20 text-[#182C25] neo:text-[#292D2B] rounded-lg neo:rounded-md font-bold text-xs sm:text-sm transition-all border border-[#E6DEC8] hover:border-[#D6AD52] neo:border-2 neo:border-[#292D2B] shadow-xs neo:shadow-[3px_3px_0px_#292D2B] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-50 cursor-pointer min-h-[42px]"
              >
                <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Lanjutkan dengan Google</span>
              </button>

              <div className="relative my-3.5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/20"></div>
                </div>
                <div className="relative flex justify-center text-[11px] uppercase font-bold tracking-wider">
                  <span className="bg-[#FFFDF7] neo:bg-[#FAF7F0] px-3 text-[#5C6358] neo:text-[#292D2B]/70">
                    atau dengan email
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Dedicated Educational Banner on Registration */}
          {authModalTab === 'register' && (
            <div className="mb-4 p-3 bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] rounded-xl neo:rounded-md text-[#182C25] neo:text-[#292D2B] text-xs flex items-start gap-2.5 shadow-xs neo:shadow-[3px_3px_0px_#292D2B]">
              <ShieldCheck className="w-4.5 h-4.5 text-[#013E37] neo:text-[#123D32] shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <strong className="block font-bold text-[#013E37] neo:text-[#123D32] text-xs">
                  Gunakan email milikmu dan buat password baru
                </strong>
                <p className="text-[11px] text-[#5C6358] neo:text-[#292D2B]">
                  Gunakan alamat email yang kamu miliki dan buat password baru khusus untuk akun Dars with Osama. Password ini tidak harus sama dengan password Gmail atau email kamu. <strong className="underline decoration-[#D6AD52]">Kami tidak meminta password email pribadimu</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Email & Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {authModalTab === 'register' && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#292D2B] mb-1.5">
                  Nama Lengkap / Kunyah
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6358] neo:text-[#292D2B]/60">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Abdullah bin Ahmad"
                    className="nb-input pl-10 pr-4 py-2.5 min-h-[44px]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#292D2B] mb-1.5">
                {authModalTab === 'login'
                  ? 'Email Terdaftar'
                  : authModalTab === 'forgot'
                  ? 'Alamat Email Terdaftar'
                  : 'Alamat Email'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6358] neo:text-[#292D2B]/60">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="nb-input pl-10 pr-4 py-2.5 min-h-[44px]"
                />
              </div>
              {authModalTab === 'register' ? (
                <p className="text-[11px] text-[#5C6358] neo:text-[#292D2B]/70 mt-1">
                  Gunakan email yang kamu miliki dan bisa kamu akses.
                </p>
              ) : authModalTab === 'forgot' ? (
                <p className="text-[11px] text-[#5C6358] neo:text-[#292D2B]/70 mt-1">
                  Pastikan kamu masih bisa mengakses kotak masuk (inbox) atau folder spam email ini.
                </p>
              ) : null}
            </div>

            {authModalTab !== 'forgot' && (
              <div className="space-y-3.5">
                {/* Primary Password Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#292D2B]">
                      Password Akun
                    </label>
                    {authModalTab === 'login' && (
                      <button
                        type="button"
                        onClick={() => handleTabSwitch('forgot')}
                        className="text-xs font-bold text-[#013E37] neo:text-[#123D32] hover:underline cursor-pointer"
                      >
                        Lupa password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6358] neo:text-[#292D2B]/60">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={authModalTab === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authModalTab === 'register'
                          ? 'Buat password baru (min. 6 karakter)'
                          : 'Masukkan password akun Dars with Osama'
                      }
                      minLength={6}
                      className="nb-input pl-10 pr-11 py-2.5 min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#5C6358] neo:text-[#292D2B]/60 hover:text-[#013E37] neo:hover:text-[#292D2B] transition cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5C6358] neo:text-[#292D2B]/70 mt-1 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 shrink-0 text-[#013E37] neo:text-[#123D32]" />
                    <span>
                      {authModalTab === 'register'
                        ? 'Bukan password Gmail atau password email kamu. Minimal 6 karakter.'
                        : 'Bukan password Gmail atau password email pribadimu.'}
                    </span>
                  </p>
                </div>

                {/* Confirm Password Field (Register Only) */}
                {authModalTab === 'register' && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#292D2B] mb-1.5">
                      Ulangi Password Akun
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6358] neo:text-[#292D2B]/60">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang password baru untuk akunmu"
                        minLength={6}
                        className="nb-input pl-10 pr-11 py-2.5 min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#5C6358] neo:text-[#292D2B]/60 hover:text-[#013E37] neo:hover:text-[#292D2B] transition cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full nb-btn nb-btn-primary neo:nb-btn-gold py-3 text-xs sm:text-sm mt-2 min-h-[46px]"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 neo:border-[#292D2B]/30 border-t-white neo:border-t-[#292D2B] rounded-full animate-spin" />
              ) : (
                <>
                  <span>
                    {authModalTab === 'login' && 'Masuk Sekarang'}
                    {authModalTab === 'register' && 'Daftar Akun Dars with Osama'}
                    {authModalTab === 'forgot' && 'Kirim Link Pemulihan Password'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Bottom switch links */}
          {authModalTab === 'forgot' ? (
            <div className="text-center mt-4">
              <button
                type="button"
                onClick={() => handleTabSwitch('login')}
                className="text-xs font-bold text-[#013E37] neo:text-[#123D32] hover:underline cursor-pointer min-h-[36px] inline-flex items-center"
              >
                ← Kembali ke halaman Masuk
              </button>
            </div>
          ) : authModalTab === 'login' ? (
            <div className="text-center mt-4 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/15">
              <p className="text-xs text-[#5C6358] neo:text-[#292D2B]/80">
                Belum memiliki akun?{' '}
                <button
                  type="button"
                  onClick={() => handleTabSwitch('register')}
                  className="font-bold text-[#013E37] neo:text-[#123D32] underline cursor-pointer ml-1"
                >
                  Daftar Akun Baru
                </button>
              </p>
            </div>
          ) : (
            <div className="text-center mt-4 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/15">
              <p className="text-xs text-[#5C6358] neo:text-[#292D2B]/80">
                Sudah memiliki akun?{' '}
                <button
                  type="button"
                  onClick={() => handleTabSwitch('login')}
                  className="font-bold text-[#013E37] neo:text-[#123D32] underline cursor-pointer ml-1"
                >
                  Masuk di Sini
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
