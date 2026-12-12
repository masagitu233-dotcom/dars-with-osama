import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Library,
  Search,
  BookOpen,
  X,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { LibraryBook } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { recordLibraryVisit } from '../../firebase/services';
import {
  LIBRARY_VISIT_SESSION_KEY,
  LibraryLoadErrorInfo,
  shouldRecordLibraryVisit
} from '../../utils/libraryHelper';
import { LibraryCard } from './LibraryCard';
import { getAosDelay, refreshHardGlobalAOS } from '../../utils/aosManager';

interface LibraryListViewProps {
  books: LibraryBook[];
  loading?: boolean;
  error?: LibraryLoadErrorInfo | null;
  retrying?: boolean;
  onRetry?: () => void;
  onSelectBook: (book: LibraryBook) => void;
}

export const LibraryListView: React.FC<LibraryListViewProps> = ({
  books,
  loading = false,
  error = null,
  retrying = false,
  onRetry,
  onSelectBook
}) => {
  const { isAdmin, loading: authLoading } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const visitRecordedRef = useRef<boolean>(false);

  // Non-blocking public visit tracking:
  // - Never blocks page render
  // - Never counts admin activity
  // - Prevents duplicate counting on React re-renders and within the same browser session
  useEffect(() => {
    let alreadyRecordedInSession = false;
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        alreadyRecordedInSession = window.sessionStorage.getItem(LIBRARY_VISIT_SESSION_KEY) === '1';
      } catch {
        alreadyRecordedInSession = false;
      }
    }

    const shouldRecord = shouldRecordLibraryVisit({
      isAdmin,
      authLoading,
      alreadyRecordedInMemory: visitRecordedRef.current,
      alreadyRecordedInSession
    });

    if (!shouldRecord) return;

    visitRecordedRef.current = true;
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(LIBRARY_VISIT_SESSION_KEY, '1');
      } catch {
        // ignore storage quota restrictions
      }
    }

    // Fire-and-forget Firestore increment
    void recordLibraryVisit();
  }, [isAdmin, authLoading]);

  // Public page ALWAYS displays only published books (never drafts)
  const publishedBooks = useMemo(
    () => books.filter(book => book.status === 'published'),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return publishedBooks;
    return publishedBooks.filter(book =>
      book.title.toLowerCase().includes(q) ||
      (book.titleAr && book.titleAr.includes(q)) ||
      (book.category && book.category.toLowerCase().includes(q)) ||
      (book.author && book.author.toLowerCase().includes(q)) ||
      (book.description && book.description.toLowerCase().includes(q))
    );
  }, [publishedBooks, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshHardGlobalAOS();
    }, 50);
    return () => clearTimeout(timer);
  }, [filteredBooks.length, loading]);

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 font-sans">
      {/* HERO / HEADER SECTION */}
      <div
        data-aos="fade-up"
        className="relative overflow-hidden rounded-2xl bg-[#FFFDF7] text-[#182C25] p-5 sm:p-7 border border-[#E6DEC8] border-l-4 border-l-[#F0BE49] shadow-[0_2px_12px_-2px_rgba(1,62,55,0.06)] neo:rounded-lg neo:bg-[#123D32] neo:text-[#FAF7F0] neo:p-4 neo:sm:p-6 neo:border-2 neo:border-[#171717] neo:shadow-[4px_4px_0px_#171717]"
      >
        <div className="max-w-2xl space-y-2.5 sm:space-y-3">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#F0BE49]/25 border border-[#F0BE49]/55 text-[#6B4B06] text-[11px] font-semibold uppercase tracking-wider neo:rounded neo:bg-[#D6AD52] neo:border-2 neo:border-[#171717] neo:text-[#171717] neo:font-extrabold">
            <Library className="w-3.5 h-3.5" />
            <span>Library Digital</span>
          </div>

          <h1 className="dars-page-title font-bold font-serif tracking-tight text-[#013E37] neo:text-white leading-tight">
            Koleksi Buku &amp; Kitab Ilmiah Dars with Osama
          </h1>

          <p className="text-[#5C6358] neo:text-[#FAF7F0]/90 text-xs sm:text-[13px] leading-relaxed">
            Akses koleksi buku pilihan, panduan ilmiah, serta naskah kitab yang dapat dibaca langsung maupun melalui tautan dokumen resmi.
          </p>

          {/* SEARCH BAR */}
          <div className="pt-1 max-w-md">
            <div className="relative flex items-center bg-[#FAF7F0] border border-[#D9CEB4] focus-within:border-[#013E37] focus-within:bg-white rounded-xl shadow-2xs neo:bg-white neo:border-2 neo:border-[#171717] neo:rounded-md neo:shadow-[3px_3px_0px_#171717]">
              <Search className="w-4 h-4 absolute left-3 text-[#5C6358] neo:text-[#123D32]" />
              <input
                type="text"
                data-testid="library-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul buku, kitab, atau penulis..."
                className="w-full pl-9 pr-9 py-2 bg-transparent text-xs sm:text-sm font-medium neo:font-semibold text-[#182C25] neo:text-[#171717] placeholder:text-[#5C6358] neo:placeholder:text-[#525855] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 p-1 text-[#5C6358] neo:text-[#525855] hover:text-[#013E37] neo:hover:text-[#171717] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION HEADER */}
      <div
        data-aos="fade-up"
        className="flex items-center justify-between gap-3 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-2.5"
      >
        <h2 className="dars-section-title font-bold font-serif text-[#013E37] neo:text-[#171717] flex items-center gap-2">
          <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-[#9A6E0A] neo:text-[#123D32]" />
          <span>Koleksi Tersedia ({filteredBooks.length})</span>
        </h2>
      </div>

      {/* LOADING SKELETON */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="nb-card p-3 sm:p-4 space-y-3 animate-pulse">
              <div className="aspect-[3/4] w-full rounded bg-[#FFEFB3]/60 neo:bg-[#171717]/10" />
              <div className="h-4 bg-[#FFEFB3]/60 neo:bg-[#171717]/10 rounded w-4/5" />
              <div className="h-3 bg-[#FFEFB3]/60 neo:bg-[#171717]/10 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : error && publishedBooks.length === 0 ? (
        /* DISTINCT ERROR STATE */
        <div
          data-aos="fade-up"
          data-testid="library-error-state"
          data-error-category={error.category}
          className="nb-card bg-[#FFFDF7] neo:bg-white p-6 sm:p-10 text-center space-y-4 max-w-xl mx-auto border border-red-200 neo:border-2 neo:border-[#171717]"
        >
          <div className="w-14 h-14 mx-auto rounded-xl bg-red-50 border border-red-200 neo:rounded-lg neo:bg-[#FEF2F2] neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-red-600 neo:text-[#B91C1C]" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-bold font-serif text-[#182C25] neo:text-[#171717]">
              {error.title}
            </h3>
            <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#525855] leading-relaxed">
              {error.message}
            </p>
            {error.code && (
              <p className="text-[11px] font-mono text-[#5C6358]/80 neo:text-[#525855]/80">
                Kode: {error.code}
              </p>
            )}
          </div>
          {error.canRetry && onRetry && (
            <button
              type="button"
              data-testid="library-retry-btn"
              disabled={retrying}
              onClick={onRetry}
              className="nb-btn nb-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              <span>{retrying ? 'Memuat Ulang...' : 'Coba Muat Ulang'}</span>
            </button>
          )}
        </div>
      ) : publishedBooks.length === 0 ? (
        /* CLEAN EMPTY STATE */
        <div
          data-aos="fade-up"
          data-testid="library-empty-state"
          className="nb-card bg-[#FFFDF7] neo:bg-white p-8 sm:p-10 text-center space-y-3 max-w-xl mx-auto"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#F0BE49]/25 border border-[#F0BE49]/55 neo:rounded-lg neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] flex items-center justify-center">
            <Library className="w-6 h-6 text-[#9A6E0A] neo:text-[#123D32]" />
          </div>
          <h3 className="text-base sm:text-lg font-bold font-serif text-[#182C25] neo:text-[#171717]">
            Koleksi Library Digital Belum Tersedia
          </h3>
          <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#525855] leading-relaxed">
            Saat ini belum ada buku atau kitab yang diterbitkan di Library Digital. Silakan kunjungi kembali dalam waktu dekat.
          </p>
        </div>
      ) : filteredBooks.length === 0 ? (
        /* EMPTY SEARCH STATE */
        <div data-aos="fade-up" className="nb-card bg-[#FFFDF7] neo:bg-white p-8 text-center space-y-3 max-w-lg mx-auto">
          <Search className="w-8 h-8 mx-auto text-[#013E37] neo:text-[#123D32] opacity-75" />
          <p className="text-sm font-bold text-[#182C25] neo:text-[#171717]">
            Tidak ditemukan buku untuk kata kunci &ldquo;{searchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="nb-btn nb-btn-primary px-4 py-2 text-xs cursor-pointer"
          >
            Tampilkan Semua Buku
          </button>
        </div>
      ) : (
        /* RESPONSIVE BOOK COLLECTION GRID */
        <div
          data-testid="library-book-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch"
        >
          {filteredBooks.map((book, idx) => (
            <LibraryCard
              key={book.id}
              book={book}
              onSelect={onSelectBook}
              aosDelay={getAosDelay(idx, 4)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
