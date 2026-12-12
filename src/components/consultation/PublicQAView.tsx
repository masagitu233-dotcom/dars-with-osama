import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  ShieldCheck,
  Sparkles,
  HelpCircle,
  ChevronRight,
  UserCheck,
  Send,
  Lock,
  Share2,
  Copy,
  Check
} from 'lucide-react';
import { Consultation } from '../../types';
import { getPublishedPublicQA, getConsultationById } from '../../firebase/services';
import { classifyFirestoreError } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { autoWrapArabicText } from '../../utils/arabicFontHelper';
import { ShareQAModal } from './ShareQAModal';
import { useQASEO } from '../../hooks/useQASEO';
import { ServiceDisruptionBanner } from '../common/ServiceDisruptionBanner';
import { canAttemptRetry, DEFAULT_RETRY_COOLDOWN_SECONDS } from '../../utils/serviceDisruptionHelper';
import { ReadingFontControls, useReadingFontSize } from '../common/ReadingFontControls';
import { FeatureShareModal } from '../common/FeatureShareModal';
import { TANYA_JAWAB_SHARE_CONFIG } from '../../utils/featureShareHelper';
import { splitQAAnswer } from '../../utils/qaHelper';
import { QATableOfContents } from './QATableOfContents';
import { QAReadingViewer } from './QAReadingViewer';
import { getAosDelay, refreshHardGlobalAOS } from '../../utils/aosManager';

interface PublicQAViewProps {
  onNavigateToConsultation: () => void;
  initialQaId?: string | null;
}

function stripHtmlTags(html: string): string {
  if (!html) return '';
  const clean = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return clean;
}

export const PublicQAView: React.FC<PublicQAViewProps> = ({
  onNavigateToConsultation,
  initialQaId
}) => {
  const { user, isAdmin, openAuthModal, showToast } = useAuth();
  const [qaList, setQaList] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const fontControl = useReadingFontSize();

  const [qaError, setQaError] = useState<{ category: string; summary: string; code: string } | null>(null);
  const [lastFetchTimestamp, setLastFetchTimestamp] = useState<number>(0);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [featureShareModalOpen, setFeatureShareModalOpen] = useState<boolean>(false);
  const [selectedQaForShare, setSelectedQaForShare] = useState<Consultation | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [notFoundTargetId, setNotFoundTargetId] = useState<string | null>(null);
  const [deepLinkLoading, setDeepLinkLoading] = useState<boolean>(false);

  const activeQAForSEO = qaList.find(q => q.id === expandedId) || null;
  useQASEO(activeQAForSEO);

  const loadPublicQA = useCallback(async (isManualRetry = false, forceRefresh = false) => {
    if (isManualRetry) {
      if (!canAttemptRetry(lastFetchTimestamp, DEFAULT_RETRY_COOLDOWN_SECONDS)) {
        return;
      }
      setIsRetrying(true);
    } else {
      setLoading(true);
    }
    setLastFetchTimestamp(Date.now());

    try {
      const list = await getPublishedPublicQA(forceRefresh);
      setQaList(list);
      setQaError(null);
    } catch (err) {
      console.warn('Error loading public Q&A:', err);
      const diag = classifyFirestoreError(err);
      setQaError(diag);
    } finally {
      setLoading(false);
      setIsRetrying(false);
    }
  }, [lastFetchTimestamp]);

  // Initial list fetch on mount
  useEffect(() => {
    loadPublicQA(false, false);
  }, []);

  // When user or admin auth state resolves or changes, refresh list with authenticated permissions
  useEffect(() => {
    if (user) {
      loadPublicQA(false, true);
    }
  }, [user?.uid, isAdmin]);

  // Helper to resolve target deep link ID from props or browser URL
  const getDeepLinkId = useCallback((): string | null => {
    if (initialQaId) return initialQaId;
    if (typeof window === 'undefined') return null;
    const urlParams = new URLSearchParams(window.location.search);
    const qId = urlParams.get('qaId');
    if (qId) return qId;
    const path = window.location.pathname;
    if (path.startsWith('/qa/') || path.startsWith('/tanya-jawab/')) {
      const prefix = path.startsWith('/qa/') ? '/qa/' : '/tanya-jawab/';
      const raw = path.slice(prefix.length).replace(/\/+$/, '');
      if (raw) return decodeURIComponent(raw);
    }
    return null;
  }, [initialQaId]);

  // Separate, decoupled deep-link effect
  useEffect(() => {
    const targetId = getDeepLinkId();
    if (!targetId) {
      setNotFoundTargetId(null);
      return;
    }

    // A. Check if already present in current qaList
    const existing = qaList.find((q) => q.id === targetId);
    if (existing) {
      setExpandedId(existing.id);
      setNotFoundTargetId(null);
      return;
    }

    // B. Wait until main list finishes initial loading before single doc fallback
    if (loading) return;

    // C. Document not present in initial list -> fetch directly by ID from Firestore
    let isCancelled = false;
    setDeepLinkLoading(true);

    getConsultationById(targetId, user?.uid, isAdmin, true)
      .then((directDoc) => {
        if (isCancelled) return;
        if (directDoc && directDoc.isPublished) {
          setQaList((prev) => [directDoc, ...prev.filter((q) => q.id !== directDoc.id)]);
          setExpandedId(directDoc.id);
          setNotFoundTargetId(null);
        } else {
          setNotFoundTargetId(targetId);
          setExpandedId(null);
        }
      })
      .catch((err) => {
        if (isCancelled) return;
        console.warn('Failed to fetch direct QA document:', err);
        setNotFoundTargetId(targetId);
        setExpandedId(null);
      })
      .finally(() => {
        if (!isCancelled) setDeepLinkLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [initialQaId, qaList, loading, user?.uid, isAdmin, getDeepLinkId]);

  useEffect(() => {
    if (expandedId && typeof window !== 'undefined') {
      const timer = setTimeout(() => {
        const el = document.getElementById(`qa-${expandedId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [expandedId]);

  const handleToggleExpand = (itemId: string) => {
    if (expandedId === itemId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(itemId);
  };

  const handleAskQuestion = () => {
    if (!user) {
      openAuthModal('login', {
        type: 'enroll',
        onSuccess: () => {
          onNavigateToConsultation();
        }
      });
      return;
    }
    onNavigateToConsultation();
  };

  const handleOpenShareModal = (item: Consultation) => {
    setSelectedQaForShare(item);
    setShareModalOpen(true);
  };

  const handleCopyDirectLink = async (item: Consultation) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://darswithosama.com';
    const directUrl = `${origin}/qa/${encodeURIComponent(item.id)}`;

    try {
      await navigator.clipboard.writeText(directUrl);
      setCopiedId(item.id);
      showToast('Link pertanyaan berhasil disalin! Buka tautan untuk membaca jawaban lengkap.');
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showToast('Gagal menyalin tautan.');
    }
  };

  const filteredQA = qaList.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const plainReply = stripHtmlTags(item.replyContent || '');
    return (
      item.title.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      plainReply.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    refreshHardGlobalAOS();
  }, [filteredQA.length, loading, expandedId]);

  return (
    <div className="max-w-[1080px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 font-sans">
      {/* HEADER HERO BANNER */}
      <div
        data-aos="fade-up"
        className="relative overflow-hidden rounded-xl neo:rounded-lg bg-[#013E37] text-[#FFFDF7] neo:bg-[#0F3D3A] neo:text-[#F5DABF] p-5 sm:p-6 border border-[#013E37] shadow-[0_6px_24px_rgba(1,62,55,0.12)] neo:border-2 neo:border-[#171717] neo:shadow-[5px_5px_0px_#171717]"
      >
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md neo:rounded bg-[#123D32] text-[#FFEFB3] border border-[#D6AD52]/30 neo:bg-[#D6AD52] neo:border-2 neo:border-[#171717] neo:text-[#0F3D3A] text-[11px] font-bold neo:font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3 h-3 text-[#D6AD52] neo:text-[#0F3D3A]" />
            <span>Arsip Tanya Jawab Pembelajaran Publik</span>
          </div>

          <h1 className="dars-page-title font-bold font-serif text-[#FFFDF7] neo:text-[#F5DABF]">
            Tanya Jawab Syar'i & Pembelajaran
          </h1>

          <p className="text-xs sm:text-[13px] text-[#FFFDF7]/85 neo:text-[#F5DABF]/90 leading-relaxed font-sans">
            Kumpulan pertanyaan dan jawaban resmi seputar kajian, kitab turats, serta fiqih pembelajaran yang telah disetujui dan diverifikasi oleh Ustaz & Pembimbing Dars with Osama.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleAskQuestion}
              className="px-4 py-2 text-xs font-semibold neo:font-extrabold uppercase tracking-wider rounded-lg neo:rounded-md border border-[#FFEFB3] bg-[#FFEFB3] text-[#013E37] hover:bg-[#F5E095] neo:border-2 neo:border-[#171717] neo:bg-[#D6AD52] neo:hover:bg-[#E5BE65] neo:text-[#0F3D3A] neo:shadow-[3px_3px_0px_#171717] transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ajukan Pertanyaan Baru</span>
            </button>

            <button
              type="button"
              data-testid="share-qa-page-btn"
              onClick={() => setFeatureShareModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold neo:font-extrabold uppercase tracking-wider rounded-lg neo:rounded-md border border-white/25 bg-white/10 hover:bg-white/20 text-[#FFFDF7] neo:border-2 neo:border-[#171717] neo:bg-[#F5DABF] neo:hover:bg-white neo:text-[#0F3D3A] neo:shadow-[3px_3px_0px_#171717] transition-all inline-flex items-center gap-1.5 cursor-pointer"
              title="Bagikan tautan halaman utama Tanya Jawab"
            >
              <Share2 className="w-3.5 h-3.5 text-[#FFEFB3] neo:text-[#0F3D3A]" />
              <span>Bagikan Tanya Jawab</span>
            </button>

            <div className="flex items-center gap-1.5 text-xs text-[#FFEFB3]/90 neo:text-[#F5DABF] font-semibold neo:font-bold">
              <Lock className="w-3.5 h-3.5 text-[#D6AD52] neo:text-[#F5DABF]" />
              <span>Privasi Penanya Terjaga (Anonim)</span>
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER BAR + READING FONT CONTROLS */}
      <div
        data-aos="fade-up"
        className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 nb-card p-3.5 sm:p-4 bg-[#FFFDF7] neo:bg-[#FFF5E9] border border-[#E6DEC8] neo:border-2 neo:border-[#171717] neo:shadow-[4px_4px_0px_#171717] rounded-xl neo:rounded-lg text-[#182C25] neo:text-[#0F3D3A]"
      >
        <div className="relative w-full md:max-w-md flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6358] neo:text-[#123D32]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kata kunci pertanyaan atau jawaban..."
            className="nb-input pl-10 pr-4 py-2.5 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 shrink-0">
          <div className="text-xs font-semibold neo:font-extrabold text-[#5C6358] neo:text-[#171717]">
            Menampilkan <strong className="text-[#013E37] neo:text-[#123D32]">{filteredQA.length}</strong> Tanya Jawab
          </div>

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
      </div>

      {/* SERVICE DISRUPTION BANNER WHEN DATA IS RETAINED IN MEMORY */}
      {isAdmin && qaError && qaList.length > 0 && (
        <ServiceDisruptionBanner
          category={qaError.category}
          code={qaError.code}
          onRetry={() => loadPublicQA(true)}
          isRetrying={isRetrying}
          lastAttemptTimestamp={lastFetchTimestamp}
          mode="banner"
          hasExistingData={true}
        />
      )}

      {/* DEEP LINK NOT FOUND ALERT BANNER */}
      {notFoundTargetId && (
        <div className="p-4 bg-[#F04438]/10 border border-[#F04438] neo:border-2 rounded-xl neo:rounded-lg text-[#182C25] neo:text-charcoal space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#F04438]">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Pertanyaan Tidak Ditemukan</span>
          </div>
          <p className="text-xs leading-relaxed">
            Tautan pertanyaan yang Anda buka (ID: <code className="font-mono bg-black/10 px-1 py-0.5 rounded">{notFoundTargetId}</code>) tidak ditemukan atau mungkin telah dihapus. Di bawah ini adalah daftar seluruh tanya jawab publik yang tersedia.
          </p>
        </div>
      )}

      {/* QA LIST ACCORDION */}
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-8 h-8 border-3 border-[#013E37] neo:border-[#123D32] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-[#5C6358] neo:text-[#525855]">
            Memuat arsip tanya jawab publik...
          </p>
        </div>
      ) : filteredQA.length === 0 ? (
        qaError && qaList.length === 0 && isAdmin ? (
          <ServiceDisruptionBanner
            category={qaError.category}
            code={qaError.code}
            onRetry={() => loadPublicQA(true)}
            isRetrying={isRetrying}
            lastAttemptTimestamp={lastFetchTimestamp}
            mode="full"
            hasExistingData={false}
          />
        ) : (
          <div className="p-12 text-center nb-card space-y-3">
            <HelpCircle className="w-10 h-10 text-[#013E37] neo:text-[#123D32] mx-auto" />
            <h3 className="text-base font-bold font-serif text-[#182C25] neo:text-[#171717]">
              Belum Ada Tanya Jawab Publik
            </h3>
            <p className="text-xs text-[#5C6358] neo:text-[#525855] max-w-md mx-auto leading-relaxed">
              {searchQuery
                ? `Tidak ditemukan tanya jawab yang cocok dengan kata kunci "${searchQuery}".`
                : 'Belum ada pertanyaan materi yang dipublikasikan. Anda dapat menjadi yang pertama mengajukan pertanyaan.'}
            </p>
            <button
              onClick={handleAskQuestion}
              className="nb-btn nb-btn-primary px-5 py-2.5 text-xs uppercase tracking-wider mt-2 neo:bg-[#4CA7A1] neo:hover:bg-[#5EBEB7] neo:text-[#001722] neo:border-[#171717]"
            >
              Kirim Pertanyaan Konsultasi
            </button>
          </div>
        )
      ) : (
        <div style={fontControl.style} className="space-y-4">
          {filteredQA.map((item, idx) => {
            const isExpanded = expandedId === item.id;
            const isDirectTarget = initialQaId === item.id;
            const plainAnswer = stripHtmlTags(item.replyContent || '');
            const shortAnswerPreview = plainAnswer.length > 150 ? plainAnswer.slice(0, 150) + '...' : plainAnswer;
            const shortQuestionPreview = item.content.length > 120 ? item.content.slice(0, 120) + '...' : item.content;

            return (
              <div
                key={item.id}
                id={`qa-${item.id}`}
                data-card-type="qa"
                data-aos={isExpanded ? undefined : 'fade-up'}
                data-aos-delay={isExpanded ? undefined : getAosDelay(idx, 2)}
                className={
                  isExpanded
                    ? `-mx-3.5 px-3.5 py-4 sm:mx-0 sm:p-5 bg-[#FFFDF7] neo:sm:bg-[#FFF5E9] border-0 border-y sm:border border-[#E6DEC8] neo:sm:border-2 neo:border-[#171717] rounded-none sm:rounded-xl neo:sm:rounded-lg shadow-none sm:shadow-sm neo:sm:shadow-[4px_4px_0px_#171717] space-y-3.5 text-[#182C25] neo:text-[#171717] transition-all ${
                        isDirectTarget ? 'ring-2 ring-[#013E37] neo:ring-[#0F3D3A]' : ''
                      }`
                    : `qa-card w-full nb-card p-4 sm:p-5 space-y-3 bg-[#F5DABF] text-[#0F3D3A] border border-[#C68D53]/50 rounded-xl neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] neo:rounded-lg transition-all ${
                        isDirectTarget ? 'ring-2 ring-[#013E37] neo:ring-[#0F3D3A]' : ''
                      }`
                }
              >
                {/* QA Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2.5 py-0.5 rounded-md neo:rounded bg-[#6C151E] text-[#FFF5E9] border border-[#6C151E] neo:bg-[#001722] neo:text-[#CEFEF1] font-bold neo:font-extrabold uppercase tracking-wider neo:border-[#171717]">
                        Materi & Pembelajaran
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md neo:rounded bg-[#0F3D3A] text-[#FFF5E9] border border-[#0F3D3A] neo:bg-[#4CA7A1] neo:text-[#001722] font-bold neo:font-extrabold uppercase tracking-wider neo:border-[#171717] flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Jawaban Resmi Ustaz</span>
                      </span>
                      {isDirectTarget && (
                        <span className="px-2 py-0.5 rounded bg-[#FFEFB3] text-[#013E37] border border-[#D6AD52] neo:bg-[#0D2B36] neo:text-[#CEFEF1] font-bold neo:font-extrabold text-[10px] neo:border-[#4CA7A1]">
                          Tautan Langsung
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-bold font-serif text-[#0F3D3A] neo:text-[#171717] pt-1 leading-snug">
                      {item.title}
                    </h3>

                    {/* Anonymous Author Attribution */}
                    <div className="flex items-center gap-2 text-[11px] font-semibold neo:font-bold text-[#0F3D3A]/80 neo:text-[#525855]">
                      <UserCheck className="w-3.5 h-3.5 text-[#6C151E] neo:text-[#123D32]" />
                      <span>Penanya: <strong className="text-[#0F3D3A] neo:text-[#171717]">Penanya (Anonim)</strong></span>
                      <span>•</span>
                      <span>
                        {item.publishedAt
                          ? new Date(item.publishedAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric'
                            })
                          : 'Terbit'}
                      </span>
                    </div>
                  </div>

                  {/* Header Quick Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleOpenShareModal(item)}
                      className="nb-btn nb-btn-secondary p-2"
                      title="Bagikan Pertanyaan"
                    >
                      <Share2 className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
                    </button>

                    <button
                      onClick={() => handleToggleExpand(item.id)}
                      className={`nb-btn px-3.5 py-2 text-xs ${
                        isExpanded ? 'nb-btn-secondary' : 'nb-btn-primary'
                      }`}
                      title={isExpanded ? 'Sembunyikan rincian' : 'Tampilkan rincian'}
                    >
                      {isExpanded ? (
                        <>
                          <span>Tutup</span>
                          <ChevronRight className="w-3.5 h-3.5 rotate-90 transition-transform" />
                        </>
                      ) : (
                        <>
                          <span>Baca Jawaban Lengkap</span>
                          <ChevronRight className="w-3.5 h-3.5 transition-transform" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Collapsed Preview State vs Expanded Full Content */}
                {!isExpanded ? (
                  <div className="pt-3 border-t border-[#6C151E]/20 neo:border-t-2 neo:border-[#171717] space-y-2">
                    <p
                      className="reading-scalable-text text-[#0F3D3A] neo:text-[#171717] line-clamp-2 leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: `<strong class="font-bold text-[#6C151E] neo:text-[#123D32]">Pertanyaan: </strong>${autoWrapArabicText(shortQuestionPreview)}`
                      }}
                    />
                    {plainAnswer && (
                      <div className="p-3 rounded-lg neo:rounded bg-[#FFF5E9] border border-[#D9A875] neo:bg-[#FAF7F0] neo:border-[#171717] mt-1.5">
                        <p
                          className="reading-scalable-text text-[#0F3D3A] neo:text-[#171717] line-clamp-2 leading-relaxed font-sans"
                          dangerouslySetInnerHTML={{
                            __html: `<strong class="font-bold text-[#6C151E] neo:text-[#123D32]">Cuplikan Jawaban Ustaz: </strong>${autoWrapArabicText(shortAnswerPreview)}`
                          }}
                        />
                      </div>
                    )}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => handleOpenShareModal(item)}
                          className="font-bold text-[#6C151E] neo:text-[#123D32] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Bagikan</span>
                        </button>
                        <span className="text-[#6C151E]/50 neo:text-[#525855]">•</span>
                        <button
                          onClick={() => handleCopyDirectLink(item)}
                          className="font-bold text-[#0F3D3A] neo:text-[#171717] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === item.id ? <Check className="w-3 h-3 text-[#0F3D3A] neo:text-[#123D32]" /> : <Copy className="w-3 h-3 text-[#0F3D3A] neo:text-[#123D32]" />}
                          <span>{copiedId === item.id ? 'Tersalin' : 'Salin Link'}</span>
                        </button>
                      </div>

                      <button
                        onClick={() => handleToggleExpand(item.id)}
                        className="font-bold neo:font-extrabold text-[#6C151E] neo:text-[#123D32] hover:underline cursor-pointer"
                      >
                        Baca Selengkapnya →
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Expanded Full Detail */
                  <div className="space-y-4 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] animate-fade-in">
                    {/* Full Question Body */}
                    <div className="p-0 pb-3 sm:p-4 rounded-none sm:rounded-lg neo:sm:rounded-md bg-[#FFFDF7] sm:bg-[#FAF7F0] neo:sm:bg-[#FAF7F0] border-0 border-b border-[#E6DEC8] sm:border sm:border-[#E6DEC8] neo:border-[#171717]/15 neo:sm:border-[#171717] space-y-1.5">
                      <span className="text-[10px] font-bold neo:font-extrabold uppercase tracking-wider text-[#013E37] neo:text-[#123D32] block">
                        Pertanyaan Lengkap:
                      </span>
                      <div
                        className="reading-scalable-text text-[#182C25] neo:text-[#171717] leading-relaxed whitespace-pre-line font-sans"
                        dangerouslySetInnerHTML={{ __html: autoWrapArabicText(item.content) }}
                      />
                    </div>

                    {/* Full Formatted Rich-Text Answer with Automatic Table of Contents & Slide System */}
                    {item.replyContent && (
                      <div className="p-0 sm:p-6 rounded-none sm:rounded-xl neo:sm:rounded-md bg-[#FFFDF7] border-0 sm:border sm:border-[#E6DEC8] neo:sm:border-2 neo:border-[#171717] sm:border-l-4 sm:border-l-[#013E37] neo:sm:border-l-[#123D32] shadow-none space-y-3 sm:space-y-4">
                        <div className="flex items-center justify-between pb-2.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]">
                          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold font-serif text-[#013E37] neo:text-[#123D32]">
                            <ShieldCheck className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
                            <span>Jawaban Resmi Ustaz / Pembimbing Dars with Osama:</span>
                          </div>
                          {item.repliedAt && (
                            <span className="text-[11px] font-bold text-[#5C6358] neo:text-[#525855]">
                              {new Date(item.repliedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                          )}
                        </div>

                        {/* SISTEM DAFTAR ISI DAN NAVIGASI SLIDE JAWABAN */}
                        <QAReadingViewer
                          replyContent={item.replyContent}
                          consultationId={item.id}
                          questionTitle={item.title}
                          fontControl={fontControl}
                          isAdmin={isAdmin}
                        />

                          {/* ACTION TOOLBAR: Bagikan Pertanyaan & Salin Link */}
                        <div className="pt-4 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] flex flex-col sm:flex-row items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                            <button
                              onClick={() => handleOpenShareModal(item)}
                              className="nb-btn nb-btn-gold px-3.5 py-2 text-xs"
                              title="Bagikan pertanyaan ke WhatsApp, Telegram, Facebook, dll"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Bagikan Pertanyaan</span>
                            </button>

                            <button
                              onClick={() => handleCopyDirectLink(item)}
                              className="nb-btn nb-btn-secondary px-3.5 py-2 text-xs"
                              title="Salin tautan permanen pertanyaan ini"
                            >
                              {copiedId === item.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#013E37] neo:text-[#123D32]" />
                                  <span>Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5 text-[#013E37] neo:text-[#123D32]" />
                                  <span>Salin Link</span>
                                </>
                              )}
                            </button>
                          </div>

                          <span className="text-[11px] font-medium text-[#5C6358] neo:text-[#525855] italic">
                            Sarana dakwah & penyebaran ilmu
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}

      {/* FOOTER CTA BANNER */}
      <div
        data-aos="fade-up"
        className="p-5 sm:p-6 bg-[#013E37] neo:bg-[#123D32] text-[#FFFDF7] border border-[#013E37] neo:border-2 neo:border-[#171717] rounded-xl neo:rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_6px_24px_rgba(1,62,55,0.12)] neo:shadow-[5px_5px_0px_#171717]"
      >
        <div className="space-y-1 text-center sm:text-left">
          <h4 className="text-base sm:text-lg font-bold font-serif text-[#FFFDF7]">
            Memiliki Pertanyaan Seputar Pelajaran?
          </h4>
          <p className="text-xs text-[#FFFDF7]/85 neo:text-[#FAF7F0]/90">
            Kirimkan pertanyaan Anda secara mudah melalui Ruang Konsultasi Siswa.
          </p>
        </div>
        <button
          onClick={handleAskQuestion}
          className="px-6 py-2.5 text-xs font-semibold neo:font-extrabold uppercase tracking-wider rounded-lg neo:rounded-md border border-[#FFEFB3] bg-[#FFEFB3] text-[#013E37] hover:bg-[#F5E095] neo:border-2 neo:border-[#171717] neo:bg-[#4CA7A1] neo:hover:bg-[#5EBEB7] neo:text-[#001722] neo:shadow-[3px_3px_0px_#171717] transition-all shrink-0 cursor-pointer"
        >
          Ajukan Pertanyaan
        </button>
      </div>

      {/* INDIVIDUAL QA SHARE MODAL */}
      <ShareQAModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        consultation={selectedQaForShare}
      />

      {/* MAIN FEATURE SHARE MODAL (TANYA JAWAB) */}
      <FeatureShareModal
        isOpen={featureShareModalOpen}
        onClose={() => setFeatureShareModalOpen(false)}
        config={TANYA_JAWAB_SHARE_CONFIG}
      />
    </div>
  );
};
