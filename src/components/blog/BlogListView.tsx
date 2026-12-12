import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Clock,
  Calendar,
  ChevronRight,
  Sparkles,
  Share2,
  ArrowLeft,
  Layers
} from 'lucide-react';
import { BlogPost } from '../../types';
import { autoWrapArabicText } from '../../utils/arabicFontHelper';
import { ServiceDisruptionBanner } from '../common/ServiceDisruptionBanner';
import { ReadingFontControls, useReadingFontSize } from '../common/ReadingFontControls';
import { FeatureShareModal } from '../common/FeatureShareModal';
import { ARTIKEL_ILMIAH_SHARE_CONFIG } from '../../utils/featureShareHelper';
import { ResilientGoogleDriveImage } from '../common/ResilientGoogleDriveImage';
import { getInstructorProfile } from '../../firebase/services';
import { resolveDisplayImageUrl } from '../../utils/googleDriveHelper';
import { MobileCarousel } from '../common/MobileCarousel';
import { useAuth } from '../../context/AuthContext';
import {
  resolveLastReadArticle,
  groupArticlesByGenre,
  findArticlesByGenre
} from '../../utils/articleHistoryHelper';
import { getAosDelay, refreshHardGlobalAOS } from '../../utils/aosManager';

interface BlogListViewProps {
  posts: BlogPost[];
  loading?: boolean;
  onSelectArticle: (post: BlogPost) => void;
  selectedGenre?: string | null;
  onSelectGenre?: (genre: string | null) => void;
  onBackToCatalog?: () => void;
  loadError?: { category: string; summary: string; code: string } | null;
  onRetry?: () => void;
  isRetrying?: boolean;
  lastAttemptTimestamp?: number;
}

const DEFAULT_COVER_IMAGE =
  'https://images.unsplash.com/photo-1532012197267-da84d127e765?q=80&w=1200&auto=format&fit=crop';

export const BlogListView: React.FC<BlogListViewProps> = ({
  posts,
  loading = false,
  onSelectArticle,
  selectedGenre: externalSelectedGenre,
  onSelectGenre: externalOnSelectGenre,
  onBackToCatalog: externalOnBackToCatalog,
  loadError = null,
  onRetry,
  isRetrying = false,
  lastAttemptTimestamp = 0
}) => {
  const { isAdmin } = useAuth();

  // Desktop filtering state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileSearchQuery, setMobileSearchQuery] = useState<string>('');
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const fontControl = useReadingFontSize();

  // Internal genre state fallback when not controlled externally
  const [internalSelectedGenre, setInternalSelectedGenre] = useState<string | null>(null);
  const activeGenre =
    externalSelectedGenre !== undefined ? externalSelectedGenre : internalSelectedGenre;

  const handleSelectGenre = (genre: string | null) => {
    if (externalOnSelectGenre) {
      externalOnSelectGenre(genre);
    } else {
      setInternalSelectedGenre(genre);
    }
  };

  const handleBackToCatalog = () => {
    if (externalOnBackToCatalog) {
      externalOnBackToCatalog();
    } else {
      setInternalSelectedGenre(null);
    }
  };

  const [instructorPhoto, setInstructorPhoto] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('dars_instructor_profile_v1');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.photoUrl) return parsed.photoUrl;
        }
      } catch {}
    }
    return '';
  });
  const [featuredPhotoError, setFeaturedPhotoError] = useState(false);

  React.useEffect(() => {
    let mounted = true;
    getInstructorProfile()
      .then((profile) => {
        if (mounted && profile?.photoUrl) {
          setInstructorPhoto(profile.photoUrl);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Desktop Categories
  const categories = useMemo(() => {
    return Array.from(new Set(posts.map((p) => p.category).filter(Boolean)));
  }, [posts]);

  // Desktop Filtered Posts
  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      const matchesCategory = selectedCategory === 'all' || post.category === selectedCategory;
      const searchLower = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !searchLower ||
        post.title.toLowerCase().includes(searchLower) ||
        (post.titleAr && post.titleAr.includes(searchLower)) ||
        post.excerpt.toLowerCase().includes(searchLower) ||
        post.tags.some((t) => t.toLowerCase().includes(searchLower));
      return matchesCategory && matchesSearch;
    });
  }, [posts, selectedCategory, searchQuery]);

  // Desktop Featured post
  const featuredPost = useMemo(() => {
    return posts.find((p) => p.isFeatured) || posts[0];
  }, [posts]);

  const regularPosts = useMemo(() => {
    return filteredPosts.filter((p) => p.id !== featuredPost?.id);
  }, [filteredPosts, featuredPost]);

  // Mobile: Last Read Article (Actual user reading history from localStorage)
  const lastReadArticle = useMemo(() => {
    return resolveLastReadArticle(posts);
  }, [posts]);

  // Mobile: Grouped Genres
  const genreGroups = useMemo(() => {
    return groupArticlesByGenre(posts);
  }, [posts]);

  // Mobile: Detail Genre articles
  const currentGenreArticles = useMemo(() => {
    if (!activeGenre) return [];
    return findArticlesByGenre(posts, activeGenre);
  }, [posts, activeGenre]);

  // Mobile: Search Filtered Articles
  const mobileSearchResults = useMemo(() => {
    const q = mobileSearchQuery.toLowerCase().trim();
    if (!q) return [];
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.titleAr && p.titleAr.includes(q)) ||
        p.excerpt.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [posts, mobileSearchQuery]);

  useEffect(() => {
    refreshHardGlobalAOS();
  }, [filteredPosts.length, activeGenre, loading, selectedCategory, searchQuery]);

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 font-sans">
      {/* =========================================================================
          MOBILE VIEW (md:hidden) — REDESAIN HALAMAN ARTIKEL KHUSUS MOBILE
          1. Artikel Terakhir Dibaca di alur normal (bukan sticky/fixed).
          2. Katalog Genre dalam frame terpisah (3 kolom, maksimal 3 card per baris).
          3. Tampilan Detail Genre (3 kolom, menampilkan seluruh artikel genre).
          4. Navigasi kembali yang responsif dan mempertahankan posisi scroll.
          5. Setiap card hanya menampilkan thumbnail dan judul (tanpa deskripsi/tanggal).
         ========================================================================= */}
      <div className="block md:hidden space-y-5 pb-16">
        {/* MOBILE TOP BAR / HEADER */}
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-lg bg-[#6C151E]/10 text-[#6C151E] border border-[#6C151E]/25 neo:rounded-md neo:bg-[#123D32] neo:text-white neo:border-[#171717] shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-bold font-serif text-[#182C25] neo:text-[#171717] leading-tight truncate">
                Artikel & Catatan Ilmu
              </h1>
              <p className="text-[10px] text-[#5C6358] neo:text-[#525855] font-medium">
                Dars with Osama
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="mobile-share-blog-page-btn"
              onClick={() => setShareModalOpen(true)}
              className="p-2 rounded-lg border border-[#E6DEC8] bg-[#FAF7F0] text-[#6C151E] shadow-2xs neo:rounded-md neo:border-2 neo:border-[#171717] neo:bg-[#D6AD52] neo:text-[#171923] neo:shadow-[2px_2px_0px_#171717] active:scale-95 transition cursor-pointer"
              title="Bagikan tautan Artikel"
              aria-label="Bagikan Halaman Artikel"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* MOBILE SEARCH BAR */}
        <div className="relative flex items-center bg-white border border-[#D9CEB4] focus-within:border-[#013E37] rounded-xl shadow-2xs neo:border-2 neo:border-[#171717] neo:rounded-lg neo:shadow-[3px_3px_0px_#171717]">
          <Search className="w-4 h-4 absolute left-3 text-[#5C6358] neo:text-[#123D32]" />
          <input
            type="text"
            value={mobileSearchQuery}
            onChange={(e) => setMobileSearchQuery(e.target.value)}
            placeholder="Cari artikel atau topik..."
            className="w-full pl-9 pr-3 py-2 text-xs font-medium neo:font-semibold text-[#182C25] neo:text-[#171717] placeholder:text-[#5C6358] neo:placeholder:text-[#525855] focus:outline-none bg-transparent"
          />
          {mobileSearchQuery && (
            <button
              type="button"
              onClick={() => setMobileSearchQuery('')}
              className="pr-3 text-[11px] font-semibold neo:font-bold text-[#5C6358] neo:text-[#525855] hover:text-[#6C151E] neo:hover:text-[#171717]"
            >
              Batal
            </button>
          )}
        </div>

        {/* SERVICE DISRUPTION BANNER WHEN DATA HAS ISSUES */}
        {isAdmin && loadError && posts.length > 0 && (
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

        {/* LOADING STATE */}
        {loading ? (
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-[#171717]/20 p-3 bg-[#FFFDF7]/60 space-y-2 animate-pulse">
              <div className="h-3 bg-[#171717]/10 rounded w-1/3" />
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="aspect-[4/3] bg-[#171717]/10 rounded-md" />
                    <div className="h-2.5 bg-[#171717]/10 rounded w-full" />
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border-2 border-[#171717]/20 p-3 bg-[#FFFDF7]/60 space-y-2 animate-pulse">
              <div className="h-3 bg-[#171717]/10 rounded w-1/4" />
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="aspect-[4/3] bg-[#171717]/10 rounded-md" />
                    <div className="h-2.5 bg-[#171717]/10 rounded w-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : mobileSearchQuery.trim() ? (
          /* =========================================================================
             MOBILE SEARCH RESULTS VIEW (3 Kolom)
             ========================================================================= */
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#182C25] neo:text-[#171717]">
              <span>Hasil Pencarian: "{mobileSearchQuery}"</span>
              <span className="text-[11px] text-[#5C6358] neo:text-[#525855]">
                {mobileSearchResults.length} artikel
              </span>
            </div>

            {mobileSearchResults.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#D9CEB4] bg-[#FFFDF7]/90 neo:border-2 neo:border-[#171717]/30 neo:bg-white/50 space-y-2">
                <BookOpen className="w-8 h-8 text-[#6C151E] neo:text-[#123D32] mx-auto opacity-70" />
                <p className="text-xs font-bold text-[#182C25] neo:text-[#171717]">
                  Tidak ada artikel yang cocok.
                </p>
                <button
                  type="button"
                  onClick={() => setMobileSearchQuery('')}
                  className="px-3 py-1 rounded-lg neo:rounded bg-[#013E37] neo:bg-[#123D32] text-white text-[11px] font-bold cursor-pointer"
                >
                  Lihat Semua Genre
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {mobileSearchResults.map((article) => (
                  <div
                    key={article.id}
                    onClick={() => onSelectArticle(article)}
                    className="group cursor-pointer flex flex-col active:scale-[0.97] transition-transform"
                  >
                    <div className="aspect-[4/3] w-full rounded-lg neo:rounded-md overflow-hidden bg-[#FAF7F0] neo:bg-[#123D32]/10 border border-[#E6DEC8] neo:border-[#171717]/20 relative shadow-xs">
                      <ResilientGoogleDriveImage
                        src={article.coverImageUrl || DEFAULT_COVER_IMAGE}
                        fallbackSrc={DEFAULT_COVER_IMAGE}
                        alt={article.title}
                        aspectRatioClass="aspect-[4/3]"
                        imageClassName="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                      />
                    </div>
                    <h4
                      className="text-[11px] font-bold font-serif line-clamp-2 leading-tight mt-1.5 text-[#182C25] neo:text-[#171717] group-hover:text-[#6C151E] neo:group-hover:text-[#123D32] transition"
                      dangerouslySetInnerHTML={{ __html: autoWrapArabicText(article.title) }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeGenre ? (
          /* =========================================================================
             4 & 5. HALAMAN DETAIL GENRE KHUSUS MOBILE
             - Tampilkan judul genre di bagian atas dengan tombol kembali.
             - Tampilkan SELURUH artikel yang termasuk dalam genre tersebut (grid 3 kolom).
             - Setiap card hanya menampilkan thumbnail dan judul.
             - Tombol kembali dan Back browser berfungsi menuju katalog genre.
             ========================================================================= */
          <div className="space-y-4">
            {/* Header Detail Genre dengan Tombol Kembali */}
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]">
              <button
                type="button"
                onClick={handleBackToCatalog}
                className="p-2 rounded-lg neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717] bg-[#FFFDF7] text-[#013E37] neo:text-[#171717] shadow-xs neo:shadow-[2px_2px_0px_#171717] hover:bg-[#FAF7F0] neo:hover:bg-[#FAF7F0] active:scale-95 transition cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Kembali ke Katalog Genre"
                title="Kembali ke Katalog Genre"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6358] neo:text-[#525855]">
                  Genre Artikel
                </div>
                <h2 className="text-base font-bold font-serif text-[#182C25] neo:text-[#171717] truncate">
                  {activeGenre}
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded-md neo:rounded text-[10px] font-extrabold bg-[#6C151E]/10 text-[#6C151E] border-[#6C151E]/25 neo:bg-[#D6AD52] neo:text-[#171923] border neo:border-[#171717] shrink-0">
                {currentGenreArticles.length} Artikel
              </span>
            </div>

            {/* Grid 3 Kolom untuk Seluruh Artikel dalam Genre Ini */}
            {currentGenreArticles.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#D9CEB4] bg-[#FFFDF7]/90 neo:border-2 neo:border-[#171717]/30 neo:bg-white/50 space-y-2">
                <p className="text-xs text-[#5C6358] neo:text-[#525855]">
                  Belum ada artikel pada genre ini.
                </p>
                <button
                  type="button"
                  onClick={handleBackToCatalog}
                  className="px-3 py-1 rounded-lg neo:rounded bg-[#013E37] neo:bg-[#123D32] text-white text-xs font-bold cursor-pointer"
                >
                  Kembali ke Katalog
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {currentGenreArticles.map((article) => (
                  <div
                    key={article.id}
                    onClick={() => onSelectArticle(article)}
                    className="group cursor-pointer flex flex-col active:scale-[0.97] transition-transform"
                  >
                    <div className="aspect-[4/3] w-full rounded-lg neo:rounded-md overflow-hidden bg-[#FAF7F0] neo:bg-[#123D32]/10 border border-[#E6DEC8] neo:border-[#171717]/20 relative shadow-xs">
                      <ResilientGoogleDriveImage
                        src={article.coverImageUrl || DEFAULT_COVER_IMAGE}
                        fallbackSrc={DEFAULT_COVER_IMAGE}
                        alt={article.title}
                        aspectRatioClass="aspect-[4/3]"
                        imageClassName="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                      />
                    </div>
                    <h4
                      className="text-[11px] font-bold font-serif line-clamp-2 leading-tight mt-1.5 text-[#182C25] neo:text-[#171717] group-hover:text-[#6C151E] neo:group-hover:text-[#123D32] transition"
                      dangerouslySetInnerHTML={{ __html: autoWrapArabicText(article.title) }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* =========================================================================
             2 & 3. KATALOG UTAMA MOBILE
             1. Bagian Artikel Terakhir Dibaca (alur normal, 1 card, thumbnail + judul).
             2. Katalog Genre Artikel (frame terpisah, 3 kolom, maks 3 card per baris).
             ========================================================================= */
          <div className="space-y-4">
            {/* BAGIAN 1: ARTIKEL TERAKHIR DIBACA (ALUR NORMAL, BUKAN STICKY/FIXED) */}
            {lastReadArticle && (
              <div
                data-aos="fade-up"
                className="rounded-xl border border-[#013E37] bg-[#013E37] text-[#FFFDF7] p-3.5 shadow-sm neo:border-2 neo:border-[#171717] neo:bg-[#123D32] neo:text-[#FAF7F0] neo:p-3 neo:shadow-[3px_3px_0px_#171717] space-y-2"
              >
                <div className="flex items-center gap-1.5 text-[10px] font-semibold neo:font-extrabold uppercase tracking-wider text-[#FFEFB3] neo:text-[#D6AD52]">
                  <Clock className="w-3 h-3 text-[#FFEFB3] neo:text-[#D6AD52]" />
                  <span>Artikel Terakhir Dibaca</span>
                </div>
                <div
                  onClick={() => onSelectArticle(lastReadArticle)}
                  className="flex items-center gap-3 cursor-pointer group active:scale-[0.98] transition-transform bg-white/10 p-2 rounded-lg border border-white/15"
                >
                  <div className="w-20 h-14 shrink-0 rounded overflow-hidden bg-black/20 border border-white/20 relative">
                    <ResilientGoogleDriveImage
                      src={lastReadArticle.coverImageUrl || DEFAULT_COVER_IMAGE}
                      fallbackSrc={DEFAULT_COVER_IMAGE}
                      alt={lastReadArticle.title}
                      aspectRatioClass="w-full h-full"
                      imageClassName="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                    />
                  </div>
                  <div className="flex-1 min-w-0 pr-1">
                    <h3
                      className="text-xs font-bold font-serif line-clamp-2 leading-snug text-white group-hover:text-[#FFEFB3] neo:group-hover:text-[#D6AD52] transition"
                      dangerouslySetInnerHTML={{ __html: autoWrapArabicText(lastReadArticle.title) }}
                    />
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/60 group-hover:text-white shrink-0" />
                </div>
              </div>
            )}

            {/* BAGIAN 2: KATALOG GENRE ARTIKEL */}
            {genreGroups.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#D9CEB4] bg-[#FFFDF7]/90 neo:border-2 neo:border-[#171717]/30 neo:bg-white/50 space-y-2">
                <BookOpen className="w-8 h-8 text-[#6C151E] neo:text-[#123D32] mx-auto opacity-70" />
                <p className="text-xs font-bold text-[#182C25] neo:text-[#171717]">
                  Belum ada artikel yang tersedia.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {genreGroups.map((genre, gIdx) => (
                  <div
                    key={genre.name}
                    data-aos="fade-up"
                    data-aos-delay={getAosDelay(gIdx, 2)}
                    className="rounded-xl border border-[#E6DEC8] bg-[#FFFDF7] p-3.5 shadow-xs neo:border-2 neo:border-[#171717] neo:bg-white neo:p-3 neo:shadow-[3px_3px_0px_#171717] space-y-2.5"
                  >
                    {/* Header Frame Genre */}
                    <div
                      onClick={() => handleSelectGenre(genre.name)}
                      className="flex items-center justify-between cursor-pointer group pb-2 border-b border-[#E6DEC8] neo:border-[#171717]/10 active:opacity-75"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2 h-2 rounded-full bg-[#6C151E] neo:bg-[#D6AD52] shrink-0" />
                        <h3 className="font-serif font-bold text-xs sm:text-sm text-[#182C25] neo:text-[#171717] group-hover:text-[#6C151E] neo:group-hover:text-[#123D32] transition truncate">
                          {genre.name}
                        </h3>
                        <span className="text-[10px] font-semibold neo:font-bold text-[#5C6358] neo:text-[#525855] shrink-0">
                          ({genre.articles.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-semibold neo:font-extrabold text-[#6C151E] neo:text-[#123D32] group-hover:underline shrink-0">
                        <span>Lihat Semua</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    {/* Susunan Tiga Kolom dalam Satu Baris */}
                    <div className="grid grid-cols-3 gap-2">
                      {genre.articles.slice(0, 3).map((article) => (
                        <div
                          key={article.id}
                          onClick={() => onSelectArticle(article)}
                          className="group cursor-pointer flex flex-col active:scale-[0.97] transition-transform"
                        >
                          <div className="aspect-[4/3] w-full rounded-md overflow-hidden bg-[#FAF7F0] border border-[#E6DEC8] neo:bg-[#123D32]/10 neo:border-[#171717]/20 relative shadow-2xs">
                            <ResilientGoogleDriveImage
                              src={article.coverImageUrl || DEFAULT_COVER_IMAGE}
                              fallbackSrc={DEFAULT_COVER_IMAGE}
                              alt={article.title}
                              aspectRatioClass="aspect-[4/3]"
                              imageClassName="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                            />
                          </div>
                          <h4
                            className="text-[11px] font-bold font-serif line-clamp-2 leading-tight mt-1.5 text-[#182C25] group-hover:text-[#6C151E] neo:text-[#171717] neo:group-hover:text-[#123D32] transition"
                            dangerouslySetInnerHTML={{ __html: autoWrapArabicText(article.title) }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* =========================================================================
          DESKTOP VIEW (hidden md:block) — TETAP PERSIS SEPERTI SEKARANG
          - Hero banner dengan search & share button
          - Tombol filter kategori
          - Artikel Unggulan Utama
          - Daftar Artikel Terbaru (Grid desktop dengan MobileCarousel container)
         ========================================================================= */}
      <div className="hidden md:block space-y-6 sm:space-y-7">
        {/* HERO BANNER SECTION */}
        <div
          data-aos="fade-up"
          className="relative overflow-hidden rounded-2xl bg-[#FFFDF7] text-[#182C25] p-6 sm:p-7 border border-[#E6DEC8] border-l-4 border-l-[#6C151E] shadow-[0_2px_12px_-2px_rgba(1,62,55,0.06)] neo:rounded-lg neo:bg-[#123D32] neo:text-[#FAF7F0] neo:p-5 neo:sm:p-6 neo:border-2 neo:border-[#171717] neo:shadow-[5px_5px_0px_#171717]"
        >
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#6C151E]/8 border border-[#6C151E]/25 text-[#6C151E] text-[11px] font-semibold uppercase tracking-wider neo:rounded neo:bg-[#4CA7A1] neo:border-2 neo:border-[#171717] neo:text-[#001722] neo:font-extrabold">
              <Sparkles className="w-3 h-3 text-[#6C151E] neo:text-[#001722]" />
              <span>Blog & Catatan Ilmu</span>
            </div>
            <h1 className="dars-page-title font-bold font-serif tracking-tight text-[#013E37] neo:text-white">
              Naskah, Faedah Kajian, & Artikel Dars with Osama
            </h1>
            <p className="text-[#5C6358] neo:text-[#FAF7F0]/90 text-xs sm:text-[13px] leading-relaxed">
              Temukan artikel ilmiah, rangkuman tazkiyatun nufs, panduan tadabbur Al-Qur'an, serta catatan keilmuan Islam untuk membina pembaca setia.
            </p>

            {/* SEARCH BAR & SHARE BUTTON */}
            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex items-center flex-1 max-w-lg bg-[#FAF7F0] border border-[#D9CEB4] focus-within:border-[#013E37] focus-within:bg-white rounded-xl shadow-2xs neo:bg-white neo:border-2 neo:border-[#171717] neo:rounded-md neo:shadow-[3px_3px_0px_#171717]">
                <Search className="w-4 h-4 absolute left-3 text-[#5C6358] neo:text-[#123D32]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari artikel, topik, atau kata kunci..."
                  className="w-full pl-9 pr-3.5 py-2 bg-transparent text-xs sm:text-[13px] font-medium neo:font-semibold text-[#182C25] neo:text-[#171717] placeholder:text-[#5C6358] neo:placeholder:text-[#525855] focus:outline-none"
                />
              </div>

              <button
                type="button"
                data-testid="share-blog-page-btn"
                onClick={() => setShareModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#013E37] bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] shadow-xs neo:px-3.5 neo:font-extrabold neo:uppercase neo:tracking-wider neo:rounded-md neo:border-2 neo:border-[#171717] neo:bg-[#D6AD52] neo:hover:bg-[#E5BE65] neo:text-[#171923] neo:shadow-[3px_3px_0px_#171717] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                title="Bagikan tautan halaman utama Artikel Ilmiah"
              >
                <Share2 className="w-3.5 h-3.5 text-[#FFEFB3] neo:text-[#171923]" />
                <span>Bagikan Artikel Ilmiah</span>
              </button>
            </div>
          </div>
        </div>

        {/* CATEGORY FILTER BUTTONS */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer neo:rounded-md neo:font-extrabold neo:border-2 ${
              selectedCategory === 'all'
                ? 'bg-[#6C151E] text-[#FFFDF7] border-[#6C151E] shadow-xs neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717]'
                : 'bg-[#FFFDF7] text-[#182C25] border-[#E6DEC8] hover:bg-[#FAF7F0] hover:border-[#6C151E]/40 neo:bg-white neo:text-[#171717] neo:border-[#171717] neo:hover:bg-[#FAF7F0]'
            }`}
          >
            Semua Artikel ({posts.length})
          </button>

          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer neo:rounded-md neo:font-extrabold neo:border-2 ${
                selectedCategory === cat
                  ? 'bg-[#6C151E] text-[#FFFDF7] border-[#6C151E] shadow-xs neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717]'
                  : 'bg-[#FFFDF7] text-[#182C25] border-[#E6DEC8] hover:bg-[#FAF7F0] hover:border-[#6C151E]/40 neo:bg-white neo:text-[#171717] neo:border-[#171717] neo:hover:bg-[#FAF7F0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* FEATURED ARTICLE (IF AVAILABLE) */}
        {featuredPost && selectedCategory === 'all' && !searchQuery && (
          <div data-aos="fade-up" className="space-y-2.5">
            <h2 className="text-xs font-bold neo:font-extrabold text-[#6C151E] neo:text-[#123D32] uppercase tracking-widest flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#6C151E] neo:text-[#123D32]" />
              <span>Artikel Unggulan Utama</span>
            </h2>

            <div
              onClick={() => onSelectArticle(featuredPost)}
              className="article-card nb-card-interactive overflow-hidden group cursor-pointer grid grid-cols-1 lg:grid-cols-12"
            >
              <div className="lg:col-span-6 aspect-video lg:aspect-auto lg:max-h-[300px] relative overflow-hidden bg-[#4A0E14] border-b border-[#F5DABF]/20 lg:border-b-0 lg:border-r neo:border-b-2 neo:lg:border-b-0 neo:lg:border-r-2 neo:border-[#171717]">
                <ResilientGoogleDriveImage
                  src={featuredPost.coverImageUrl || DEFAULT_COVER_IMAGE}
                  fallbackSrc={DEFAULT_COVER_IMAGE}
                  alt={featuredPost.title}
                  aspectRatioClass="w-full h-full aspect-video lg:aspect-auto"
                  imageClassName="w-full h-full object-cover group-hover:scale-103 transition duration-300"
                />
                <span className="absolute top-3 left-3 px-2.5 py-0.5 bg-[#F5DABF] text-[#6C151E] font-bold text-[11px] uppercase tracking-wider rounded-md border border-[#E0B98E] shadow-sm neo:bg-[#4CA7A1] neo:text-[#001722] neo:font-extrabold neo:rounded neo:border-2 neo:border-[#171717] neo:shadow-[2px_2px_0px_#171717] flex items-center gap-1.5 z-10">
                  <Sparkles className="w-3 h-3" /> Artikel Unggulan
                </span>
              </div>

              <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between space-y-3.5 bg-[#6C151E] text-[#FFF5E9]">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-xs text-[#F5DABF] font-medium neo:font-bold">
                    <span className="px-2.5 py-0.5 rounded bg-[#F5DABF] text-[#6C151E] border border-[#E0B98E] neo:border-[#171717] font-semibold neo:font-extrabold text-[10px] uppercase">
                      {featuredPost.category}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#F5DABF]" />
                      {featuredPost.readingTimeMinutes} min baca
                    </span>
                  </div>

                  <h3
                    className="text-lg sm:text-xl font-bold font-serif text-white group-hover:text-[#F5DABF] leading-snug transition"
                    dangerouslySetInnerHTML={{ __html: autoWrapArabicText(featuredPost.title) }}
                  />

                  {featuredPost.titleAr && (
                    <p
                      className="font-amiri text-base sm:text-lg text-[#F5DABF] font-bold leading-[1.9]"
                      dir="rtl"
                    >
                      {featuredPost.titleAr}
                    </p>
                  )}

                  <p
                    style={fontControl.style}
                    className="reading-scalable-text text-[#FFF5E9]/90 line-clamp-3 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: autoWrapArabicText(featuredPost.excerpt) }}
                  />
                </div>

                <div className="pt-4 border-t border-[#F5DABF]/20 neo:border-t-2 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[#FAF7F0] text-[#6C151E] font-bold text-xs flex items-center justify-center border border-[#E0B98E] neo:rounded-md neo:border-2 neo:border-[#171717] overflow-hidden shrink-0">
                      {(featuredPost.authorPhoto || instructorPhoto) && !featuredPhotoError ? (
                        <img
                          src={resolveDisplayImageUrl(featuredPost.authorPhoto || instructorPhoto)}
                          alt={featuredPost.authorName}
                          onError={() => setFeaturedPhotoError(true)}
                          className="w-full h-full object-cover object-top sm:object-center"
                        />
                      ) : (
                        <span>{featuredPost.authorName.charAt(0)}</span>
                      )}
                    </div>
                    <div className="text-xs">
                      <p className="font-semibold neo:font-bold text-white">
                        {featuredPost.authorName}
                      </p>
                      <p className="text-[11px] text-[#F5DABF]">
                        {new Date(
                          featuredPost.publishedAt || featuredPost.createdAt
                        ).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </p>
                    </div>
                  </div>

                  <span className="px-3 py-1.5 rounded-lg border border-[#F5DABF]/70 bg-transparent text-xs font-semibold text-[#F5DABF] flex items-center gap-1 group-hover:bg-[#F5DABF] group-hover:text-[#6C151E] neo:px-2.5 neo:py-1 neo:rounded neo:border-2 neo:border-[#F5DABF] neo:font-extrabold transition">
                    Baca Artikel <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SERVICE DISRUPTION BANNER WHEN DATA IS RETAINED IN MEMORY */}
        {isAdmin && loadError && posts.length > 0 && (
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

        {/* REGULAR ARTICLES GRID */}
        <div className="space-y-4">
          <div data-aos="fade-up" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-2.5">
            <h2 className="dars-section-title font-bold font-serif text-[#013E37] neo:text-[#171717]">
              Daftar Artikel Terbaru ({filteredPosts.length})
            </h2>

            <ReadingFontControls
              step={fontControl.step}
              percentage={fontControl.percentage}
              canDecrease={fontControl.canDecrease}
              canIncrease={fontControl.canIncrease}
              isDefault={fontControl.isDefault}
              onDecrease={fontControl.decrease}
              onIncrease={fontControl.increase}
              onReset={fontControl.reset}
            />
          </div>

          {loading ? (
            <div className="flex sm:grid overflow-x-auto sm:overflow-visible pb-3 pt-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3 no-scrollbar -mx-2 px-2 sm:mx-0">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="w-[84vw] max-w-[340px] shrink-0 sm:w-auto sm:shrink nb-card p-4 animate-pulse space-y-3"
                >
                  <div className="aspect-video bg-[#FAF7F0] neo:bg-[#171717]/10 rounded-md" />
                  <div className="h-4 bg-[#FAF7F0] neo:bg-[#171717]/10 rounded w-3/4" />
                  <div className="h-3 bg-[#FAF7F0] neo:bg-[#171717]/10 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            loadError && posts.length === 0 && isAdmin ? (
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
              <div className="p-12 text-center nb-card space-y-3">
                <BookOpen className="w-12 h-12 text-[#6C151E] neo:text-[#123D32] mx-auto" />
                <p className="text-sm font-bold text-[#182C25] neo:text-[#171717]">
                  Tidak ada artikel yang ditemukan.
                </p>
                <p className="text-xs text-[#5C6358] neo:text-[#525855]">
                  Coba gunakan kata kunci pencarian lain atau pilih kategori artikel yang tersedia.
                </p>
              </div>
            )
          ) : (
            <MobileCarousel
              desktopGridClass="sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-4"
              ariaLabel="Daftar Artikel Ilmiah"
            >
              {(selectedCategory === 'all' && !searchQuery ? regularPosts : filteredPosts).map(
                (post, idx) => (
                  <div
                    key={post.id}
                    onClick={() => onSelectArticle(post)}
                    data-card-type="article"
                    data-aos="fade-up"
                    data-aos-delay={getAosDelay(idx, 4)}
                    className="article-card card-artikel nb-card-interactive overflow-hidden flex flex-col justify-between group cursor-pointer h-full"
                  >
                    <div>
                      {/* Image cover */}
                      <div className="aspect-video w-full bg-[#4A0E14] border-b border-[#F5DABF]/20 neo:border-b-2 neo:border-[#171717] overflow-hidden relative">
                        <ResilientGoogleDriveImage
                          src={post.coverImageUrl || DEFAULT_COVER_IMAGE}
                          fallbackSrc={DEFAULT_COVER_IMAGE}
                          alt={post.title}
                          aspectRatioClass="aspect-video"
                          imageClassName="w-full h-full object-cover group-hover:scale-103 transition duration-300"
                        />
                      </div>

                      {/* Title & Metadata */}
                      <div className="p-4 space-y-2 bg-[#6C151E] text-[#FFF5E9]">
                        <div className="flex items-center gap-2 text-[11px] text-[#F5DABF] font-medium neo:font-bold">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#F5DABF]" />
                            <span className="truncate">
                              {new Date(post.publishedAt || post.createdAt).toLocaleDateString(
                                'id-ID',
                                { day: 'numeric', month: 'short', year: 'numeric' }
                              )}
                            </span>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3 text-[#F5DABF]" />
                            <span>{post.readingTimeMinutes} min</span>
                          </span>
                        </div>

                        <h3
                          className="font-serif font-bold text-white group-hover:text-[#F5DABF] text-sm sm:text-[15px] leading-snug transition line-clamp-2"
                          dangerouslySetInnerHTML={{ __html: autoWrapArabicText(post.title) }}
                        />

                        {post.titleAr && (
                          <p
                            className="font-amiri text-sm text-[#F5DABF] font-bold truncate leading-[1.8]"
                            dir="rtl"
                          >
                            {post.titleAr}
                          </p>
                        )}

                        {/* Category Badge(s) in Info Area */}
                        {post.category && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {post.category
                              .split(',')
                              .map((c) => c.trim())
                              .filter(Boolean)
                              .map((catName, catIdx) => (
                                <span
                                  key={catIdx}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-[#F5DABF] text-[#6C151E] border border-[#E0B98E] neo:font-extrabold neo:border-[#171717] neo:shadow-[1.5px_1.5px_0px_#171717] inline-block"
                                >
                                  {catName}
                                </span>
                              ))}
                          </div>
                        )}

                        <p
                          style={fontControl.style}
                          className="reading-scalable-text text-[#FFF5E9]/90 text-xs line-clamp-2 leading-relaxed"
                          dangerouslySetInnerHTML={{ __html: autoWrapArabicText(post.excerpt) }}
                        />
                      </div>
                    </div>

                    {/* Footer info */}
                    <div className="px-4 py-2.5 border-t border-[#F5DABF]/20 neo:border-t-2 bg-[#6C151E] text-[#FFF5E9] flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-md bg-[#FAF7F0] text-[#6C151E] border border-[#E0B98E] neo:rounded neo:border-[#171717] font-bold text-[10px] flex items-center justify-center shrink-0">
                          {post.authorName.charAt(0)}
                        </div>
                        <span className="font-medium neo:font-bold text-[#F5DABF] text-[11px] truncate max-w-[100px] sm:max-w-[120px]">
                          {post.authorName}
                        </span>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-md border border-[#F5DABF]/70 text-[#F5DABF] font-semibold text-[10.5px] neo:px-2 neo:rounded neo:border-2 neo:border-[#F5DABF] neo:font-extrabold neo:text-[10px] flex items-center gap-0.5 group-hover:bg-[#F5DABF] group-hover:text-[#6C151E] transition shrink-0">
                        Baca <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                )
              )}
            </MobileCarousel>
          )}
        </div>
      </div>

      {/* FEATURE SHARE MODAL (ARTIKEL ILMIAH) */}
      <FeatureShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        config={ARTIKEL_ILMIAH_SHARE_CONFIG}
      />
    </div>
  );
};
