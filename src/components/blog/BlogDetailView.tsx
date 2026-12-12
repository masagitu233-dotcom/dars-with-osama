import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Eye,
  Share2,
  Copy,
  Check,
  Tag,
  BookOpen
} from 'lucide-react';
import { BlogPost } from '../../types';
import { incrementBlogPostViews, getInstructorProfile } from '../../firebase/services';
import { autoWrapArabicText } from '../../utils/arabicFontHelper';
import { sanitizeRichTextHtml } from '../../utils/richTextHelper';
import { ArticleShareModal } from './ArticleShareModal';
import { useArticleSEO } from '../../hooks/useArticleSEO';
import { ArticleAudioPlayer } from './ArticleAudioPlayer';
import { ArticleCommentsSection } from './ArticleCommentsSection';
import { ReadingFontControls, useReadingFontSize } from '../common/ReadingFontControls';
import { ResilientGoogleDriveImage } from '../common/ResilientGoogleDriveImage';
import { ArticleReadingViewer } from './ArticleReadingViewer';
import { injectHeadingIdsIntoHtml } from '../../utils/tableOfContentsHelper';
import {
  prepareArticleSpeechContent,
  clearAllReadingHighlights
} from '../../utils/articleSpeechSync';
import { recordLastReadArticle } from '../../utils/articleHistoryHelper';
import { MobileCarousel } from '../common/MobileCarousel';
import {
  normalizeArticleHtmlImages,
  getGoogleDriveImageCandidates,
  getGoogleDriveViewerUrl,
  extractGoogleDriveFileId,
  isGoogleDriveUrl,
  resolveDisplayImageUrl
} from '../../utils/googleDriveHelper';
import { useAuth } from '../../context/AuthContext';
import { getAosDelay } from '../../utils/aosManager';

interface BlogDetailViewProps {
  post: BlogPost;
  allPosts: BlogPost[];
  onBack: () => void;
  onSelectArticle: (article: BlogPost) => void;
}

export const BlogDetailView: React.FC<BlogDetailViewProps> = ({
  post,
  allPosts,
  onBack,
  onSelectArticle
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const fontControl = useReadingFontSize();

  // Dynamically inject OpenGraph, Twitter cards, and Schema.org metadata for crawlers & social media
  useArticleSEO(post);

  useEffect(() => {
    if (post && post.id) {
      incrementBlogPostViews(post.id);
      recordLastReadArticle(post.id);
    }
  }, [post.id]);

  // Find related articles (same category or shared tags, excluding current post)
  const relatedArticles = allPosts
    .filter(p => p.id !== post.id && (p.category === post.category || p.tags.some(t => post.tags.includes(t))))
    .slice(0, 3);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://darswithosama.com';

  // Permanent canonical URL for this article
  const articleUrl = post.slug
    ? `${origin}/article/${encodeURIComponent(post.slug)}`
    : `${origin}/?view=blog-detail&id=${encodeURIComponent(post.id)}`;

  const handleCopyLink = () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(articleUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = articleUrl;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 3500);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: post.excerpt,
          url: articleUrl
        });
      } catch (err) {
        // User cancelled native share
      }
    } else {
      setShareModalOpen(true);
    }
  };

  const { userProfile } = useAuth();
  const isAdmin = userProfile?.role === 'admin';
  const contentBodyRef = React.useRef<HTMLDivElement>(null);

  // Instructor profile photo state: sync with instructorProfiles/main & localStorage cache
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
    return post.authorPhoto || '';
  });
  const [authorPhotoError, setAuthorPhotoError] = useState(false);

  useEffect(() => {
    let mounted = true;
    getInstructorProfile()
      .then((profile) => {
        if (mounted && profile?.photoUrl) {
          setInstructorPhoto(profile.photoUrl);
        }
      })
      .catch((err) => {
        console.warn('Notice: Error loading instructor profile photo:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const jumpToSentenceRef = React.useRef<((sentenceIndex: number) => void) | null>(null);

  // Automatically process article content to inject unique heading IDs, Table of Contents,
  // and non-destructive reading spans for real-time text highlight and auto-scroll synchronization
  const {
    preparedTitleHtml,
    preparedTitleArHtml,
    preparedExcerptHtml,
    preparedBodyHtml,
    preparedContentArHtml,
    sentences,
    tocItems
  } = React.useMemo(() => {
    const raw = post.content || '';
    const sanitized = sanitizeRichTextHtml(raw);
    const normalizedImages = normalizeArticleHtmlImages(sanitized);
    const withHeadings = injectHeadingIdsIntoHtml(normalizedImages);

    const speechPrep = prepareArticleSpeechContent(
      post.title || '',
      post.excerpt || '',
      withHeadings.processedHtml,
      {
        titleAr: post.titleAr,
        contentArHtml: post.contentAr
      }
    );

    return {
      preparedTitleHtml: speechPrep.preparedTitleHtml,
      preparedTitleArHtml: speechPrep.preparedTitleArHtml,
      preparedExcerptHtml: speechPrep.preparedExcerptHtml,
      preparedBodyHtml: speechPrep.preparedBodyHtml,
      preparedContentArHtml: speechPrep.preparedContentArHtml,
      sentences: speechPrep.sentences,
      tocItems: withHeadings.items
    };
  }, [post.content, post.title, post.excerpt, post.titleAr, post.contentAr]);

  const handleArticleTextClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const sentenceEl = target.closest('[data-sentence-idx]') as HTMLElement | null;
    if (sentenceEl && jumpToSentenceRef.current) {
      const idxStr = sentenceEl.getAttribute('data-sentence-idx');
      if (idxStr !== null) {
        const sIdx = parseInt(idxStr, 10);
        if (!isNaN(sIdx)) {
          jumpToSentenceRef.current(sIdx);
        }
      }
    }
  };

  // Clean up any temporary reading highlights when leaving or switching articles
  useEffect(() => {
    return () => {
      clearAllReadingHighlights();
    };
  }, [post.id]);

  // Handle deep-link anchor scroll on load or refresh (e.g. url#heading-id)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const hashId = decodeURIComponent(window.location.hash.replace('#', ''));
      if (hashId) {
        const timer = setTimeout(() => {
          const el = document.getElementById(hashId);
          if (el) {
            const headerOffset = 88;
            const pos = el.getBoundingClientRect().top + window.pageYOffset - headerOffset;
            window.scrollTo({ top: Math.max(0, pos), behavior: 'smooth' });
            el.classList.add('heading-target-flash');
            setTimeout(() => el.classList.remove('heading-target-flash'), 1600);
          }
        }, 350);
        return () => clearTimeout(timer);
      }
    }
  }, [post.id]);

  // Resilient handling for inline images in article content:
  // Auto-fallbacks across Google Drive endpoints and displays an actionable card if all fail
  useEffect(() => {
    if (!contentBodyRef.current) return;
    const container = contentBodyRef.current;
    const images = Array.from(container.querySelectorAll('img'));

    const cleanups: Array<() => void> = [];

    images.forEach((img) => {
      const src = img.getAttribute('src') || '';
      const driveId = img.getAttribute('data-drive-id') || extractGoogleDriveFileId(src);
      const isDrive = isGoogleDriveUrl(src) || Boolean(driveId);

      if (!isDrive && !src) return;

      const candidates = isDrive ? getGoogleDriveImageCandidates(src) : [src];
      let currentIndex = 0;

      const handleError = () => {
        currentIndex++;
        if (currentIndex < candidates.length) {
          img.src = candidates[currentIndex];
        } else {
          // All candidate endpoints failed. Replace or append diagnostic guidance.
          img.style.display = 'none';

          const existingNotice = img.parentElement?.querySelector('.inline-drive-fallback-notice');
          if (!existingNotice) {
            const fallbackDiv = document.createElement('div');
            fallbackDiv.className = 'inline-drive-fallback-notice my-4 p-4 rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-[#FAF7F0] border border-dashed border-[#D6AD52] neo:border-2 neo:border-[#D6AD52] text-xs text-[#182C25] neo:text-[#171717] space-y-2 select-none shadow-xs';

            const viewerUrl = driveId ? getGoogleDriveViewerUrl(driveId) : src;
            const headingText = isDrive
              ? 'Gambar Google Drive Tidak Dapat Dimuat'
              : 'Gambar Sisipan Tidak Dapat Dimuat';
            const reasonText = isDrive
              ? (isAdmin
                  ? 'Akses berkas di Google Drive masih dibatasi (Restricted). Silakan buka Google Drive > Bagikan > Ubah ke "Siapa saja yang memiliki link" (Anyone with the link).'
                  : 'Akses berkas dibatasi oleh pemilik di Google Drive.')
              : 'Tautan gambar tidak dapat diakses atau berkas tidak tersedia.';

            fallbackDiv.innerHTML = `
              <div class="flex items-center gap-2 font-extrabold text-[#013E37] neo:text-[#123D32]">
                <span>⚠️ ${headingText}</span>
              </div>
              <p class="text-[11px] text-[#5C6358] neo:text-[#525855] leading-relaxed">
                ${reasonText}
              </p>
              ${
                viewerUrl
                  ? `<div class="pt-1"><a href="${viewerUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg neo:rounded bg-[#013E37] hover:bg-[#123D32] text-white neo:bg-[#123D32] neo:hover:bg-[#1C4D40] neo:text-[#D6AD52] border border-[#013E37] neo:border-[#171717] text-xs font-bold transition">Buka Berkas di Google Drive ↗</a></div>`
                  : ''
              }
            `;

            if (img.parentElement) {
              img.parentElement.appendChild(fallbackDiv);
            }
          }
        }
      };

      img.addEventListener('error', handleError);
      cleanups.push(() => img.removeEventListener('error', handleError));
    });

    return () => {
      cleanups.forEach(fn => fn());
    };
  }, [post.content, isAdmin]);

  return (
    <div className="max-w-[880px] mx-auto px-0 sm:px-5 lg:px-6 space-y-4 sm:space-y-6 py-3 sm:py-5 pb-12 font-sans">
      {/* BREADCRUMB & TOP ACTIONS */}
      <div data-aos="fade-up" className="flex flex-wrap items-center justify-between gap-3 px-3.5 sm:px-0">
        <button
          onClick={onBack}
          className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E6DEC8] text-[#013E37] bg-[#FFFDF7] hover:bg-[#FFEFB3]/70 hover:border-[#D6AD52] shadow-2xs neo:font-extrabold neo:rounded-md neo:border-2 neo:border-[#171717] neo:sm:border-[#F5DABF] neo:text-[#171717] neo:sm:text-[#F5DABF] neo:bg-white neo:sm:bg-transparent neo:hover:bg-[#F5DABF] neo:hover:text-[#6C151E] neo:shadow-[2px_2px_0px_#171717] transition-all inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#013E37] neo:text-[#171717] neo:sm:text-[#F5DABF]" />
          <span>Kembali ke Daftar Artikel</span>
        </button>

        <div className="flex items-center gap-2.5">
          {/* Salin Link Button */}
          <button
            onClick={handleCopyLink}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E6DEC8] text-[#013E37] bg-[#FFFDF7] hover:bg-[#FFEFB3]/70 hover:border-[#D6AD52] shadow-2xs neo:font-extrabold neo:rounded-md neo:border-2 neo:border-[#171717] neo:sm:border-[#F5DABF] neo:text-[#171717] neo:sm:text-[#F5DABF] neo:bg-white neo:sm:bg-transparent neo:hover:bg-[#F5DABF] neo:hover:text-[#6C151E] neo:shadow-[2px_2px_0px_#171717] transition-all inline-flex items-center gap-2 cursor-pointer"
            title="Salin tautan permanen artikel ini"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-700 neo:text-[#123D32] neo:sm:text-[#F5DABF]" /> : <Copy className="w-4 h-4 text-[#013E37] neo:text-[#171717] neo:sm:text-[#F5DABF]" />}
            <span>{copied ? 'Link Disalin!' : 'Salin Link'}</span>
          </button>

          {/* Bagikan Artikel Button */}
          <button
            onClick={handleShare}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#013E37] bg-[#013E37] text-white hover:bg-[#123D32] shadow-xs neo:font-extrabold neo:rounded-md neo:border-2 neo:border-[#171717] neo:bg-[#D6AD52] neo:text-[#171717] neo:hover:bg-[#E5BE68] neo:shadow-[3px_3px_0px_#171717] transition-all inline-flex items-center gap-2 cursor-pointer"
            title="Bagikan artikel ke WhatsApp, Telegram, Facebook, X, atau Instagram"
          >
            <Share2 className="w-4 h-4 text-[#FFEFB3] neo:text-[#171717]" />
            <span>Bagikan Artikel</span>
          </button>
        </div>
      </div>

      {/* COPIED TOAST NOTIFICATION BANNER */}
      {copied && (
        <div className="mx-3.5 sm:mx-0 p-3.5 rounded-xl bg-[#FFEFB3]/70 border border-[#D6AD52] text-[#013E37] text-xs flex items-center justify-between shadow-sm neo:rounded-md neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:text-[#6C151E] neo:shadow-[4px_4px_0px_#171717] animate-fade-in font-semibold neo:font-bold">
          <div className="flex items-center gap-2.5">
            <Check className="w-4 h-4 text-[#013E37] neo:text-[#6C151E] shrink-0" />
            <div>
              <strong>Link artikel berhasil disalin!</strong> Tautan permanen siap dibagikan ke WhatsApp, Telegram, atau media sosial.
            </div>
          </div>
          <span className="text-[10px] font-mono bg-[#013E37] text-white neo:bg-[#6C151E] px-2 py-0.5 rounded neo:border neo:border-[#171717] neo:text-[#FFF5E9] hidden sm:inline-block">
            {articleUrl}
          </span>
        </div>
      )}

      {/* EDITORIAL ARTICLE READING CARD */}
      <article
        style={fontControl.style}
        className="w-full bg-[#FFFDF7] text-[#182C25] border-0 sm:border sm:border-[#E6DEC8] rounded-none sm:rounded-2xl shadow-none sm:shadow-[0_4px_24px_-4px_rgba(1,62,55,0.07)] neo:bg-white neo:sm:bg-[#FFF5E9] neo:text-[#171717] neo:sm:border-2 neo:sm:border-[#171717] neo:sm:rounded-lg neo:sm:shadow-[5px_5px_0px_#171717] px-4 py-5 sm:p-7 md:p-9 space-y-5 sm:space-y-6"
      >
        {/* Editorial Header */}
        <div data-aos="fade-up" className="space-y-3.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 bg-[#6C151E]/8 text-[#6C151E] border border-[#6C151E]/25 font-semibold text-xs uppercase tracking-wider rounded-md neo:bg-[#6C151E] neo:text-[#FFF5E9] neo:font-extrabold neo:rounded neo:border-2 neo:border-[#171717] neo:shadow-[1.5px_1.5px_0px_#171717]">
                {post.category}
              </span>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C6358] neo:text-[#6C151E] font-medium neo:font-extrabold">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#6C151E] neo:text-[#6C151E]" />
                  {new Date(post.publishedAt || post.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#6C151E] neo:text-[#6C151E]" />
                  {post.readingTimeMinutes} Menit Baca
                </span>
                {post.viewsCount !== undefined && post.viewsCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-[#6C151E] neo:text-[#6C151E]" />
                      {post.viewsCount} Dibaca
                    </span>
                  </>
                )}
              </div>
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

          <h1
            className="dars-page-title font-bold text-[#6C151E] neo:text-[#6C151E] font-serif tracking-tight"
            dangerouslySetInnerHTML={{ __html: preparedTitleHtml }}
          />

          {post.titleAr && (
            <p
              className="font-amiri text-xl sm:text-2xl text-[#013E37] neo:text-[#0F3D3A] font-bold leading-[2.0]"
              dir="rtl"
              dangerouslySetInnerHTML={{ __html: preparedTitleArHtml || post.titleAr }}
            />
          )}

          <p
            className="reading-scalable-excerpt text-[#182C25] border-y sm:border border-[#E6DEC8] border-l-4 border-l-[#6C151E] pl-4 py-3 pr-4 bg-[#FAF7F0] rounded-none sm:rounded-xl neo:text-[#0F3D3A] neo:sm:border-2 neo:border-[#171717] neo:border-l-[#6C151E] neo:bg-white neo:sm:bg-[#FAF7F0] neo:sm:rounded-md font-medium"
            dangerouslySetInnerHTML={{ __html: preparedExcerptHtml }}
          />
        </div>

        {/* AUDIO READING PLAYER (Hanya tampil jika diaktifkan admin) */}
        {post.audioConfig?.enabled && (
          <ArticleAudioPlayer
            post={post}
            sentences={sentences}
            onJumpToSentenceRef={jumpToSentenceRef}
          />
        )}

        {/* COVER IMAGE */}
        {post.coverImageUrl && (
          <figure data-aos="fade-up" className="space-y-2">
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-[#FAF7F0] border border-[#E6DEC8] neo:rounded-md neo:bg-[#123D32] neo:border-2 neo:border-[#171717]">
              <ResilientGoogleDriveImage
                src={post.coverImageUrl}
                alt={post.title}
                aspectRatioClass="aspect-video"
                imageClassName="w-full h-full object-cover"
                isAdmin={isAdmin}
                showAdminDiagnostic={isAdmin}
              />
            </div>
            {post.coverImageCaption && (
              <figcaption className="text-center text-xs text-[#5C6358] neo:text-[#525855] italic">
                {post.coverImageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {/* ARTICLE READING VIEWER (DAFTAR ISI AWAL, NAVIGASI SLIDE H1, & MODE BACA SEMUA) */}
        <ArticleReadingViewer
          rawContent={preparedBodyHtml}
          articleTitle={post.title}
          fontControl={fontControl}
          isAdmin={isAdmin}
          onTextClick={handleArticleTextClick}
          contentBodyRef={contentBodyRef}
          postId={post.id}
        />

        {/* ARABIC CONTENT SECTION (IF PRESENT) */}
        {post.contentAr && (
          <div
            className="p-4 sm:p-6 bg-[#FAF7F0] border border-[#E6DEC8] rounded-xl neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:rounded-md space-y-3 font-amiri text-right reading-scalable-arabic text-[#182C25] neo:text-[#171717]"
            dir="rtl"
          >
            <div dangerouslySetInnerHTML={{ __html: preparedContentArHtml || post.contentAr }} />
          </div>
        )}

        {/* TAGS */}
        {post.tags && post.tags.length > 0 && (
          <div className="pt-6 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold neo:font-extrabold text-[#013E37] neo:text-[#171717] uppercase flex items-center gap-1 mr-2">
              <Tag className="w-3.5 h-3.5 text-[#6C151E] neo:text-[#4CA7A1]" /> Tag:
            </span>
            {post.tags.map(t => (
              <span
                key={t}
                className="px-3 py-1 rounded-lg bg-[#FAF7F0] border border-[#E6DEC8] text-[#182C25] neo:rounded neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:text-[#171717] text-xs font-semibold neo:font-bold"
              >
                #{t}
              </span>
            ))}
          </div>
        )}

        {/* AUTHOR BIO CARD */}
        <div data-aos="fade-up" className="p-4 sm:p-5 bg-[#FAF7F0] rounded-xl border border-[#E6DEC8] neo:bg-[#FAF7F0] neo:rounded-md neo:border-2 neo:border-[#171717] flex flex-col sm:flex-row items-center sm:items-start gap-4 shadow-2xs">
          <div className="w-14 h-14 rounded-xl bg-[#013E37] text-white font-bold text-xl flex items-center justify-center shrink-0 border border-[#E6DEC8] neo:rounded-md neo:bg-[#001722] neo:text-[#CEFEF1] neo:border-2 neo:border-[#171717] overflow-hidden relative">
            {(instructorPhoto || post.authorPhoto) && !authorPhotoError ? (
              <img
                data-testid="article-author-photo"
                src={resolveDisplayImageUrl(instructorPhoto || post.authorPhoto || '')}
                alt={post.authorName || 'Osama'}
                onError={() => setAuthorPhotoError(true)}
                className="w-full h-full object-cover object-top sm:object-center"
                loading="lazy"
              />
            ) : (
              <span data-testid="article-author-initial" className="select-none font-serif font-bold text-xl">
                {(post.authorName || 'Osama').charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="text-center sm:text-left space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h4 className="font-bold font-serif text-[#182C25] neo:text-[#171717] text-base">
                {post.authorName || 'Osama'}
              </h4>
              <span className="px-2.5 py-0.5 rounded-md bg-[#FFEFB3] text-[#013E37] border border-[#D6AD52]/70 neo:rounded neo:bg-[#4CA7A1] neo:text-[#001722] neo:border-[#171717] text-[10px] font-semibold neo:font-extrabold uppercase tracking-wide">
                PENGASUH DARS WITH OSAMA
              </span>
            </div>
            <p className="text-xs text-[#5C6358] neo:text-[#525855] leading-relaxed">
              Membagikan ilmu syar'i, faedah kajian, tazkiyatun nufs, serta catatan keilmuan Islam untuk membina santri dan pembaca setia Dars with Osama.
            </p>
          </div>
        </div>

        {/* BOTTOM SHARE & COPY BAR */}
        <div className="pt-4 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold neo:font-extrabold uppercase tracking-wider text-[#013E37] neo:text-[#171717]">
              Bagikan atau Simpan Artikel:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleShare}
              className="nb-btn nb-btn-primary neo:nb-btn-gold px-4 py-2.5 text-xs"
              title="Bagikan artikel via WhatsApp, Telegram, Facebook, X, atau Instagram"
            >
              <Share2 className="w-4 h-4" />
              <span>Bagikan Artikel</span>
            </button>

            <button
              onClick={handleCopyLink}
              className="nb-btn nb-btn-secondary px-4 py-2.5 text-xs"
              title="Salin tautan permanen artikel ke clipboard"
            >
              {copied ? <Check className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" /> : <Copy className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />}
              <span>{copied ? 'Tautan Disalin!' : 'Salin Link'}</span>
            </button>
          </div>
        </div>
      </article>

      {/* ARTICLE READER COMMENTS & MODERATION SECTION */}
      <div data-aos="fade-up" className="px-3.5 sm:px-0">
        <ArticleCommentsSection articleId={post.id} articleTitle={post.title} />
      </div>

      {/* RELATED ARTICLES SECTION */}
      {relatedArticles.length > 0 && (
        <div className="space-y-4 pt-3 px-3.5 sm:px-0">
          <h3 data-aos="fade-up" className="dars-section-title font-bold font-serif text-[#013E37] neo:text-[#F5DABF] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#6C151E] neo:text-[#F5DABF]" />
            <span>Artikel Terkait Lainnya</span>
          </h3>

          <MobileCarousel
            desktopGridClass="sm:grid sm:grid-cols-3 sm:gap-4"
            ariaLabel="Artikel Terkait Lainnya"
          >
            {relatedArticles.map((rel, relIdx) => (
              <div
                key={rel.id}
                onClick={() => onSelectArticle(rel)}
                data-aos="fade-up"
                data-aos-delay={getAosDelay(relIdx, 3)}
                className="nb-card-interactive p-4 space-y-2.5 cursor-pointer group flex flex-col justify-between h-full"
              >
                <div className="space-y-2">
                  <h4 className="font-bold font-serif text-[#182C25] text-sm line-clamp-2 group-hover:text-[#6C151E] neo:text-[#171717] neo:group-hover:text-[#123D32] transition leading-snug">
                    {rel.title}
                  </h4>
                  {rel.category && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {rel.category
                        .split(',')
                        .map((c) => c.trim())
                        .filter(Boolean)
                        .map((catName, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] sm:text-[11px] font-semibold neo:font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[#6C151E]/8 text-[#6C151E] border border-[#6C151E]/25 neo:bg-[#4CA7A1] neo:text-[#001722] neo:border-[#171717] neo:shadow-[1.5px_1.5px_0px_#171717] inline-block"
                          >
                            {catName}
                          </span>
                        ))}
                    </div>
                  )}
                  <p className="text-xs text-[#5C6358] neo:text-[#525855] line-clamp-2 leading-relaxed">
                    {rel.excerpt}
                  </p>
                </div>
                <div className="pt-2.5 border-t border-[#E6DEC8] neo:border-[#171717] text-xs font-medium neo:font-bold text-[#5C6358] neo:text-[#525855] flex items-center justify-between">
                  <span>{rel.readingTimeMinutes} min baca</span>
                  <span className="text-[#6C151E] neo:text-[#123D32] font-semibold neo:font-extrabold group-hover:translate-x-1 transition">Baca Artikel →</span>
                </div>
              </div>
            ))}
          </MobileCarousel>
        </div>
      )}

      {/* ARTICLE SHARE MODAL */}
      <ArticleShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        post={post}
      />
    </div>
  );
};
