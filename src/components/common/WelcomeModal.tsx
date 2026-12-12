import React from 'react';
import { ArrowRight, X, Sparkles, BookOpen } from 'lucide-react';
import { LogoSymbol } from './Logo';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin?: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ isOpen, onClose, onLogin }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#0B2E28]/60 neo:bg-black/80 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in overflow-y-auto font-sans">
      <div className="relative w-full max-w-2xl bg-[#FFFDF7] neo:bg-[#FAF7F0] border border-[#E6DEC8] neo:border-3 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[8px_8px_0px_#292D2B] overflow-hidden my-auto transition-all">
        
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#013E37] neo:bg-[#123D32] text-white border-b border-[#123D32] neo:border-b-2 neo:border-[#292D2B]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg neo:rounded-md bg-white/10 neo:bg-[#243A56] flex items-center justify-center border border-[#D6AD52]/60 neo:border-2 neo:border-[#D6AD52] shrink-0">
              <LogoSymbol className="w-5 h-5 text-white neo:text-[#D6AD52]" />
            </div>
            <div>
              <span className="text-[11px] font-serif-brand tracking-widest text-[#FFEFB3] neo:text-[#D6AD52] uppercase font-bold neo:font-extrabold block">
                Dars with Osama
              </span>
              <h3 className="text-sm font-bold neo:font-extrabold text-white font-sans">
                Sambutan &amp; Perkenalan Platform
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg neo:rounded-md border border-white/25 neo:border-2 neo:border-[#D6AD52] text-white neo:text-[#FAF7F0] hover:bg-white/20 neo:hover:bg-[#D6AD52] neo:hover:text-[#292D2B] transition cursor-pointer"
            title="Tutup Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Branding Hero Banner */}
        <div className="relative w-full p-7 sm:p-9 bg-gradient-to-br from-[#013E37] to-[#123D32] neo:bg-none neo:bg-[#243A56] text-white neo:text-[#FAF7F0] flex flex-col items-center justify-center text-center overflow-hidden border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#292D2B] space-y-4">
          {/* Top Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-lg neo:rounded-md bg-[#FFEFB3]/15 neo:bg-[#D6AD52] border border-[#D6AD52]/50 neo:border-2 neo:border-[#292D2B] text-[#FFEFB3] neo:text-[#292D2B] text-xs font-bold neo:font-extrabold shadow-xs neo:shadow-[2px_2px_0px_#292D2B]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Selamat Datang Penuntut Ilmu</span>
          </div>

          {/* Large Dars with Osama Logo Emblem */}
          <div className="relative z-10 p-3.5 rounded-2xl neo:rounded-lg bg-white/10 neo:bg-[#123D32] border border-[#D6AD52]/50 neo:border-2 neo:border-[#D6AD52] shadow-sm neo:shadow-[4px_4px_0px_#292D2B]">
            <LogoSymbol className="w-16 h-16 sm:w-20 sm:h-20 text-white neo:text-[#D6AD52]" />
          </div>

          {/* Branding Title & Subtitle */}
          <div className="relative z-10 space-y-1 max-w-md">
            <p className="text-2xl sm:text-3xl font-bold neo:font-extrabold font-serif-brand text-white neo:text-[#FAF7F0] tracking-tight">
              DARS WITH OSAMA
            </p>
            <p className="text-xs sm:text-sm text-[#FFEFB3] neo:text-[#D6AD52] font-sans font-semibold neo:font-bold">
              Portal Pembelajaran Kitab Turats &amp; Keilmuan Islam Interaktif
            </p>
          </div>
        </div>

        {/* Content Body: Arabic Verse & Warm Welcome Text */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <h2 className="text-lg sm:text-2xl font-bold neo:font-extrabold font-serif-brand text-[#013E37] neo:text-[#123D32] dir-rtl">
              أهلاً وسهلاً — Selamat Datang di Dars with Osama
            </h2>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg neo:rounded-md bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] text-[#013E37] neo:text-[#123D32] text-xs font-bold neo:font-extrabold">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Platform Kajian &amp; Pembelajaran Kitab Turats</span>
            </div>
          </div>

          {/* Quranic Verse Callout */}
          <div className="p-4 sm:p-5 rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] text-center space-y-2 shadow-xs neo:shadow-[4px_4px_0px_#292D2B]">
            <p className="text-xl sm:text-2xl font-arabic font-bold text-[#013E37] neo:text-[#123D32] leading-loose">
              وَقُلْ رَبِّ زِدْنِي عِلْمًا
            </p>
            <p className="text-xs sm:text-sm text-[#182C25] neo:text-[#292D2B] italic font-medium">
              &quot;Dan katakanlah: Ya Tuhanku, tambahkanlah kepadaku ilmu pengetahuan.&quot;
            </p>
            <p className="text-[11px] font-bold neo:font-extrabold text-[#B38936] neo:text-[#D6AD52]">
              (QS. Taha: 114)
            </p>
          </div>

          {/* Welcome Message Paragraphs */}
          <div className="text-xs sm:text-sm text-[#182C25] neo:text-[#292D2B] leading-relaxed space-y-3 font-sans font-medium">
            <p>
              Selamat datang di <strong>Dars with Osama</strong>, platform pembelajaran Islam interaktif yang dirancang untuk memudahkan santri, penuntut ilmu, dan masyarakat umum dalam mempelajari kitab-kitab turats, matan ilmiah, serta materi keislaman secara sistematis.
            </p>
            <p>
              Di platform ini, Anda dapat menyimak rekaman video kajian, membaca naskah materi, mengunduh file PDF, mengikuti kuis evaluasi, serta mengajukan pertanyaan langsung di <strong>Ruang Konsultasi</strong> bersama Ustadz Osama.
            </p>
          </div>

          {/* Footer Action Buttons */}
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/20">
            <button
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 nb-btn nb-btn-secondary text-xs"
            >
              Jelajahi sebagai Tamu
            </button>
            {onLogin && (
              <button
                onClick={onLogin}
                className="w-full sm:w-auto px-5 py-2.5 nb-btn nb-btn-gold text-xs"
              >
                Masuk / Login Akun
              </button>
            )}
            <button
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-2.5 nb-btn nb-btn-primary text-xs"
            >
              <span>Mulai Belajar</span>
              <ArrowRight className="w-4 h-4 text-white neo:text-[#D6AD52]" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
