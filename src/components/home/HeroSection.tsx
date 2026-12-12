import React, { useState } from 'react';
import { Search, BookOpen, Video, FileText, ArrowRight, Compass, GraduationCap } from 'lucide-react';
import { Category } from '../../types';

interface HeroSectionProps {
  categories: Category[];
  onSearch: (query: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onExplore: () => void;
  onNavigate?: (view: string) => void;
  onOpenAuthModal?: (tab: 'login' | 'register') => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onSearch,
  onExplore,
  onNavigate
}) => {
  const [searchInput, setSearchInput] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim().replace(/\s+/g, ' ');
    if (clean) {
      onSearch(clean);
    }
  };

  return (
    <div className="relative overflow-x-clip py-5 sm:py-7 px-3 sm:px-6 transition-colors">
      {/* Welcome Area Main Container: Warm Cream-Ivory #FFFDF7 under Elegant Minimalist, Green #013E37 under Neo-Brutalist */}
      <div
        className="relative max-w-[1160px] mx-auto px-5 sm:px-8 md:px-10 py-6 sm:py-8 lg:py-9 bg-[#FFFDF7] border border-[#E6DEC8] rounded-2xl shadow-[0_4px_24px_-4px_rgba(1,62,55,0.07)] neo:bg-[#013E37] neo:border-2 neo:border-[#171717] neo:rounded-xl neo:shadow-[5px_5px_0px_#171717] text-center space-y-5 sm:space-y-6"
      >
        {/* Main Title & Subtitle Header */}
        <div data-aos="fade-up" className="space-y-2">
          <h1 className="dars-hero-title font-bold font-serif text-[#013E37] neo:text-[#FFF3D5] tracking-tight">
            <span className="font-amiri text-[#013E37] neo:text-[#FFF3D5] block sm:inline sm:mr-2.5 text-2xl sm:text-3xl leading-[1.6]" dir="rtl">
              أهلاً وسهلاً
            </span>
            <span className="block sm:inline">— Selamat Datang di Dars with Osama</span>
          </h1>

          <p className="text-[11px] sm:text-xs font-semibold neo:font-extrabold text-[#5C6358] neo:text-[#FFF3D5]/90 uppercase tracking-[0.18em]">
            Belajar, Memahami, Bertumbuh.
          </p>
        </div>

        {/* Hadith Verse Box */}
        <div
          data-aos="fade-up"
          data-aos-delay="50"
          className="max-w-3xl mx-auto bg-[#FAF7F0] border border-[#E6DEC8] border-l-4 border-l-[#D6AD52] rounded-xl px-5 py-3.5 sm:px-6 sm:py-4 neo:bg-[#FFEFB3] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[3px_3px_0px_#171717]"
        >
          <p
            dir="rtl"
            className="font-amiri text-base sm:text-lg md:text-[20px] text-[#013E37] neo:text-[#013E37] font-bold leading-[1.9] break-words"
          >
            مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ
          </p>
          <p className="text-[11px] sm:text-xs text-[#5C6358] neo:text-[#013E37] mt-1 font-medium neo:font-bold leading-snug">
            “Barangsiapa menempuh suatu jalan untuk menuntut ilmu, maka Allah akan mudahkan baginya jalan menuju Surga.” (HR. Muslim)
          </p>
        </div>

        {/* Primary CTA & Search Bar */}
        <div data-aos="fade-up" data-aos-delay="100" className="max-w-2xl mx-auto space-y-3.5">
          <form
            onSubmit={handleSearchSubmit}
            className="relative flex items-center bg-[#FAF7F0] border border-[#D9CEB4] focus-within:border-[#013E37] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#013E37]/10 rounded-xl shadow-2xs neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[3px_3px_0px_#171717] neo:focus-within:ring-0 transition-all"
          >
            <div className="pl-3.5 flex items-center pointer-events-none">
              <Search className="w-4 h-4 text-[#5C6358] neo:text-[#013E37]" />
            </div>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari judul matan, kitab, kursus, atau artikel ilmiah..."
              className="w-full pl-2.5 pr-24 sm:pr-28 py-2.5 bg-transparent text-[#182C25] neo:text-[#171717] placeholder-[#5C6358] neo:placeholder-[#525855] text-xs sm:text-sm font-medium neo:font-semibold focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Cari"
              className="absolute right-1.5 top-1.5 bottom-1.5 px-3.5 sm:px-4 bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] font-semibold text-xs rounded-lg transition-all flex items-center gap-1 cursor-pointer neo:bg-[#FFEFB3] neo:hover:bg-[#FFE58A] neo:text-[#013E37] neo:font-extrabold neo:text-[11px] neo:sm:text-xs neo:uppercase neo:tracking-wider neo:rounded neo:border-2 neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717] neo:active:translate-x-[1px] neo:active:translate-y-[1px]"
            >
              <span>Cari</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#FFEFB3] neo:text-[#013E37]" />
            </button>
          </form>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href="/courses"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onExplore();
                }
              }}
              className="px-4 py-2 bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] font-semibold text-xs rounded-lg border border-[#013E37] shadow-xs neo:bg-[#FFEFB3] neo:hover:bg-[#FFE58A] neo:text-[#013E37] neo:font-extrabold neo:border-2 neo:border-[#171717] neo:shadow-[2.5px_2.5px_0px_#171717] transition-all inline-flex items-center gap-1.5 cursor-pointer neo:active:translate-x-[1px] neo:active:translate-y-[1px]"
            >
              <Compass className="w-3.5 h-3.5 text-[#D6AD52] neo:text-[#013E37]" />
              <span>Jelajahi Katalog Kitab</span>
            </a>
            {onNavigate && (
              <a
                href="/profil-pengajar"
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('instructor-profile');
                  }
                }}
                className="px-4 py-2 bg-[#FFFDF7] hover:bg-[#FFEFB3]/45 text-[#013E37] font-semibold text-xs rounded-lg border border-[#E6DEC8] hover:border-[#D6AD52] shadow-2xs neo:bg-[#FAF7F0] neo:hover:bg-white neo:text-[#013E37] neo:font-bold neo:border-2 neo:border-[#171717] neo:shadow-[2.5px_2.5px_0px_#171717] transition-all inline-flex items-center gap-1.5 cursor-pointer neo:active:translate-x-[1px] neo:active:translate-y-[1px]"
              >
                <GraduationCap className="w-3.5 h-3.5 text-[#013E37] neo:text-[#013E37]" />
                <span>Profil Pengajar</span>
              </a>
            )}
          </div>
        </div>

        {/* 3 Pillars Feature Shortcuts (Video, Naskah PDF, Evaluasi Kuis) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-4xl mx-auto pt-1">
          <button
            type="button"
            data-aos="fade-up"
            data-aos-delay="50"
            onClick={onExplore}
            className="p-3.5 bg-[#FAF7F0] hover:bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] hover:border-[#D6AD52] rounded-xl text-left flex items-start gap-3 shadow-2xs hover:shadow-md neo:p-3 neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[2.5px_2.5px_0px_#171717] neo:hover:-translate-x-0.5 neo:hover:-translate-y-0.5 neo:hover:shadow-[4px_4px_0px_#171717] transition-all cursor-pointer group"
          >
            <div className="p-2 bg-[#FFEFB3]/70 text-[#013E37] border border-[#D6AD52]/50 rounded-lg neo:bg-[#013E37] neo:text-[#FFF3D5] neo:border-2 neo:border-[#171717] neo:rounded-md shrink-0">
              <Video className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-[13px] font-bold text-[#182C25] group-hover:text-[#013E37] neo:text-[#171717] neo:font-serif neo:group-hover:text-[#013E37] leading-snug">
                Video Pembelajaran
              </h4>
              <p className="text-[11px] text-[#5C6358] neo:text-[#525855] mt-0.5 leading-snug">
                Penjelasan audio visual terstruktur per sesi halaqah kitab
              </p>
            </div>
          </button>

          <button
            type="button"
            data-aos="fade-up"
            data-aos-delay="100"
            onClick={onExplore}
            className="p-3.5 bg-[#FAF7F0] hover:bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] hover:border-[#D6AD52] rounded-xl text-left flex items-start gap-3 shadow-2xs hover:shadow-md neo:p-3 neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[2.5px_2.5px_0px_#171717] neo:hover:-translate-x-0.5 neo:hover:-translate-y-0.5 neo:hover:shadow-[4px_4px_0px_#171717] transition-all cursor-pointer group"
          >
            <div className="p-2 bg-[#FFEFB3]/70 text-[#013E37] border border-[#D6AD52]/50 rounded-lg neo:bg-[#FFEFB3] neo:text-[#013E37] neo:border-2 neo:border-[#171717] neo:rounded-md shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-[13px] font-bold text-[#182C25] group-hover:text-[#013E37] neo:text-[#171717] neo:font-serif neo:group-hover:text-[#013E37] leading-snug">
                Naskah Asli PDF
              </h4>
              <p className="text-[11px] text-[#5C6358] neo:text-[#525855] mt-0.5 leading-snug">
                Unduh dan simak buku panduan serta matan Arab lengkap
              </p>
            </div>
          </button>

          <button
            type="button"
            data-aos="fade-up"
            data-aos-delay="150"
            onClick={onExplore}
            className="p-3.5 bg-[#FAF7F0] hover:bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] hover:border-[#D6AD52] rounded-xl text-left flex items-start gap-3 shadow-2xs hover:shadow-md neo:p-3 neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[2.5px_2.5px_0px_#171717] neo:hover:-translate-x-0.5 neo:hover:-translate-y-0.5 neo:hover:shadow-[4px_4px_0px_#171717] transition-all cursor-pointer group"
          >
            <div className="p-2 bg-[#FFEFB3]/70 text-[#013E37] border border-[#D6AD52]/50 rounded-lg neo:bg-[#013E37] neo:text-[#FFF3D5] neo:border-2 neo:border-[#171717] neo:rounded-md shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-[13px] font-bold text-[#182C25] group-hover:text-[#013E37] neo:text-[#171717] neo:font-serif neo:group-hover:text-[#013E37] leading-snug">
                Evaluasi Kuis
              </h4>
              <p className="text-[11px] text-[#5C6358] neo:text-[#525855] mt-0.5 leading-snug">
                Uji pemahaman materi dengan koreksi otomatis & sertifikat
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
