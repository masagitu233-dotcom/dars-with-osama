import React, { useState, useMemo, useEffect } from 'react';
import { Search, Filter, BookOpen } from 'lucide-react';
import { Course, Category, Enrollment } from '../../types';
import { CourseCard } from './CourseCard';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { ServiceDisruptionBanner } from '../common/ServiceDisruptionBanner';
import { MobileCarousel } from '../common/MobileCarousel';
import { getAosDelay, refreshHardGlobalAOS } from '../../utils/aosManager';

interface CourseCatalogProps {
  courses: Course[];
  categories: Category[];
  enrollments: Record<string, Enrollment>;
  selectedCategoryId?: string;
  searchQuery?: string;
  onSelectCourse: (course: Course) => void;
  onClearFilters?: () => void;
  loadError?: { category: string; summary: string; code: string } | null;
  onRetry?: () => void;
  isRetrying?: boolean;
  lastAttemptTimestamp?: number;
}

export const CourseCatalog: React.FC<CourseCatalogProps> = ({
  courses,
  categories,
  enrollments,
  selectedCategoryId: initialCat = 'all',
  searchQuery: initialSearch = '',
  onSelectCourse,
  loadError = null,
  onRetry,
  isRetrying = false,
  lastAttemptTimestamp = 0
}) => {
  const { t } = useLanguage();
  const { isAdmin } = useAuth();
  const [activeCategory, setActiveCategory] = useState<string>(initialCat);
  const [activeLevel, setActiveLevel] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>(initialSearch);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      if (activeCategory !== 'all' && course.categoryId !== activeCategory) {
        return false;
      }
      if (activeLevel !== 'all' && course.level !== activeLevel) {
        return false;
      }
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesTitle = course.title.toLowerCase().includes(query);
        const matchesTitleAr = course.titleAr?.toLowerCase().includes(query) || false;
        const matchesInstructor = course.instructor.toLowerCase().includes(query);
        const matchesDesc = course.description.toLowerCase().includes(query);
        if (!matchesTitle && !matchesTitleAr && !matchesInstructor && !matchesDesc) {
          return false;
        }
      }
      return true;
    });
  }, [courses, activeCategory, activeLevel, searchTerm]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach(c => map.set(c.id, c));
    return map;
  }, [categories]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshHardGlobalAOS();
    }, 50);
    return () => clearTimeout(timer);
  }, [filteredCourses]);

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Catalog Header */}
      <div
        data-aos="fade-up"
        className="bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] border-l-4 border-l-[#0F3D3A] rounded-2xl p-5 sm:p-7 shadow-[0_2px_12px_-2px_rgba(1,62,55,0.06)] neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:rounded-lg neo:p-4 neo:sm:p-6 neo:shadow-[4px_4px_0px_#171717] space-y-2.5"
      >
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#0F3D3A]/10 border border-[#0F3D3A]/20 text-[#0F3D3A] text-[11px] font-semibold uppercase tracking-wider neo:rounded neo:bg-[#4CA7A1] neo:border-2 neo:border-[#171717] neo:text-[#001722] neo:font-extrabold">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Katalog Materi & Kurikulum Resmi</span>
        </div>
        <h1 className="dars-page-title font-bold text-[#013E37] neo:text-white font-serif">
          Daftar Kursus & Syarah Matan
        </h1>
        <p className="text-[#5C6358] neo:text-[#FAF7F0]/90 text-xs sm:text-[13px] max-w-2xl leading-relaxed">
          Pilih kurikulum yang ingin Anda pelajari. Seluruh video dan naskah materi terbuka untuk umum tanpa wajib login. Mendaftar akun diperlukan jika ingin menyimpan riwayat progres dan mengerjakan kuis evaluasi.
        </p>
      </div>

      {/* SERVICE DISRUPTION BANNER WHEN DATA IS RETAINED IN MEMORY */}
      {isAdmin && loadError && courses.length > 0 && (
        <ServiceDisruptionBanner
          category={loadError.category}
          code={loadError.code}
          onRetry={onRetry}
          isRetrying={isRetrying}
          lastAttemptTimestamp={lastAttemptTimestamp}
          mode="banner"
          hasExistingData={true}
        />
      )}

      {/* Filter and Search Bar */}
      <div data-aos="fade-up" data-aos-delay="50" className="nb-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C6358] neo:text-[#123D32]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari judul matan, topik bahasan, atau pensyarah..."
              className="nb-input pl-9 pr-3.5 py-2 text-xs sm:text-sm"
            />
          </div>

          {/* Level Filter Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-4 h-4 text-[#5C6358] neo:text-[#123D32] hidden sm:inline" />
            <select
              value={activeLevel}
              onChange={(e) => setActiveLevel(e.target.value)}
              className="nb-input w-full sm:w-auto px-3 py-2.5 text-xs md:text-sm font-semibold neo:font-bold cursor-pointer"
            >
              <option value="all">Semua Tingkatan (Pemula s/d Mahir)</option>
              <option value="beginner">Tingkat Pemula (Mubtadi')</option>
              <option value="intermediate">Tingkat Menengah (Mutawassith)</option>
              <option value="advanced">Tingkat Mahir (Mutaqaddim)</option>
            </select>
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 no-scrollbar">
          <button
            onClick={() => setActiveCategory('all')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer neo:rounded-md neo:font-extrabold neo:border-2 ${
              activeCategory === 'all'
                ? 'bg-[#0F3D3A] text-white border-[#0F3D3A] shadow-xs neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717]'
                : 'bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] hover:bg-[#FFEFB3]/60 hover:border-[#D6AD52] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-[#171717] neo:hover:bg-white'
            }`}
          >
            Semua Bidang ({courses.length})
          </button>
          {categories.map((cat) => {
            const count = courses.filter(c => c.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer flex items-center gap-1.5 neo:rounded-md neo:font-extrabold neo:border-2 ${
                  activeCategory === cat.id
                    ? 'bg-[#0F3D3A] text-white border-[#0F3D3A] shadow-xs neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717]'
                    : 'bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] hover:bg-[#FFEFB3]/60 hover:border-[#D6AD52] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-[#171717] neo:hover:bg-white'
                }`}
              >
                <span>{cat.name}</span>
                <span className="text-[10px] opacity-85">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Course Grid & Mobile Carousel */}
      {filteredCourses.length > 0 ? (
        <div>
          <MobileCarousel
            desktopGridClass="sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-4"
            ariaLabel="Katalog Pembelajaran"
          >
            {filteredCourses.map((course, idx) => (
              <CourseCard
                key={course.id}
                course={course}
                category={categoryMap.get(course.categoryId)}
                enrollment={enrollments[course.id] || null}
                onSelect={onSelectCourse}
                aosDelay={getAosDelay(idx, 4)}
              />
            ))}
          </MobileCarousel>
        </div>
      ) : loadError && courses.length === 0 && isAdmin ? (
        <ServiceDisruptionBanner
          category={loadError.category}
          code={loadError.code}
          onRetry={onRetry}
          isRetrying={isRetrying}
          lastAttemptTimestamp={lastAttemptTimestamp}
          mode="full"
          hasExistingData={false}
        />
      ) : (
        <div data-aos="fade-up" className="text-center py-12 nb-card p-6 space-y-3">
          <BookOpen className="w-12 h-12 text-[#0F3D3A] neo:text-[#123D32] mx-auto" />
          <h3 className="text-lg font-bold font-serif text-[#182C25] neo:text-[#171717]">
            Tidak ada kursus yang cocok
          </h3>
          <p className="text-sm text-[#5C6358] neo:text-[#525855] max-w-md mx-auto">
            Coba ubah kata kunci pencarian atau bersihkan filter untuk melihat seluruh materi kursus yang tersedia.
          </p>
          <button
            onClick={() => {
              setActiveCategory('all');
              setActiveLevel('all');
              setSearchTerm('');
            }}
            className="nb-btn nb-btn-gold px-5 py-2.5 text-xs"
          >
            Reset Semua Filter
          </button>
        </div>
      )}
    </div>
  );
};
