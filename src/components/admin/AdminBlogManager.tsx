import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Search,
  CheckCircle,
  AlertCircle,
  FileText,
  X,
  Globe,
  Sparkles,
  RefreshCw,
  Headphones,
  Volume2,
  Mic,
  Music,
  Play,
  Square,
  MessageSquare,
  Info,
  Loader2,
  PenLine,
  SlidersHorizontal
} from 'lucide-react';
import { BlogPost } from '../../types';
import { RichTextEditor } from './RichTextEditor';
import { AdminEditorModalShell, AdminEditorTab } from './AdminEditorModalShell';
import {
  countDocumentWords,
  buildArticleDirtySnapshot,
  hasEditorUnsavedChanges
} from '../../utils/editorWorkspaceHelper';
import { saveBlogPost, deleteBlogPost, uploadFileToStorage, deleteDummyBlogPostsFromFirestore, dispatchNotificationEmail } from '../../firebase/services';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  resolveAudioSourceCandidates,
  describeAudioPlaybackError,
  verifyAudioAccessibility,
  AudioAccessibilityResult
} from '../../utils/articleAudioHelper';
import { sanitizeRichTextHtml } from '../../utils/richTextHelper';
import { autoWrapArabicText } from '../../utils/arabicFontHelper';
import { ResilientGoogleDriveImage } from '../common/ResilientGoogleDriveImage';
import {
  isGoogleDriveUrl,
  extractGoogleDriveFileId,
  resolveDisplayImageUrl,
  getGoogleDriveViewerUrl,
  validateArticleImageSource,
  normalizeArticleHtmlImages
} from '../../utils/googleDriveHelper';

interface AdminBlogManagerProps {
  posts: BlogPost[];
  onRefreshPosts: () => void | Promise<void>;
  onPreviewPost: (post: BlogPost) => void;
  onNavigateToComments?: (articleId?: string) => void;
}

export const AdminBlogManager: React.FC<AdminBlogManagerProps> = ({
  posts,
  onRefreshPosts,
  onPreviewPost,
  onNavigateToComments
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [postToDelete, setPostToDelete] = useState<BlogPost | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteDummyModal, setShowDeleteDummyModal] = useState(false);
  const [isDeletingDummy, setIsDeletingDummy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeEditorTab, setActiveEditorTab] = useState<'naskah' | 'metadata' | 'audio' | 'pratinjau'>('naskah');
  const [initialFormSnapshot, setInitialFormSnapshot] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isPreviewSpeaking, setIsPreviewSpeaking] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailableVoices(voices);
    };
    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const [formData, setFormData] = useState<Partial<BlogPost>>({
    title: '',
    titleAr: '',
    slug: '',
    excerpt: '',
    content: '',
    contentAr: '',
    coverImageUrl: '',
    coverImageCaption: '',
    category: 'Kajian Umum',
    tags: [],
    status: 'published',
    isFeatured: false,
    authorName: 'Osama',
    authorRole: 'Pengasuh Dars with Osama'
  });

  const [tagInput, setTagInput] = useState('');
  const [isCheckingAudio, setIsCheckingAudio] = useState(false);
  const [audioCheckResult, setAudioCheckResult] = useState<AudioAccessibilityResult | null>(null);

  const categories = Array.from(new Set(posts.map(p => p.category).filter(Boolean)));

  const filteredPosts = posts.filter(post => {
    const matchesSearch = !searchQuery || (
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.category.toLowerCase().includes(searchQuery.toLowerCase())
    );
    const matchesStatus = statusFilter === 'all' || post.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || post.category === categoryFilter;
    return matchesSearch && matchesStatus && matchesCategory;
  });

  const modalBodyRef = React.useRef<HTMLDivElement>(null);

  const handleVerifyAdminAudio = async (rawUrl: string) => {
    if (!rawUrl) return;
    setIsCheckingAudio(true);
    setAudioCheckResult(null);
    try {
      const result = await verifyAudioAccessibility(rawUrl);
      setAudioCheckResult(result);
    } catch (err: any) {
      setAudioCheckResult({
        accessible: false,
        statusCode: 0,
        detectedFormat: 'unknown',
        mimeType: '',
        isGoogleDrive: false,
        fileId: null,
        canBrowserPlay: false,
        codecDetail: 'Kesalahan jaringan',
        errorMessage: 'Gagal menghubungi server audio: ' + (err?.message || 'Kesalahan jaringan')
      });
    } finally {
      setIsCheckingAudio(false);
    }
  };

  const currentFormSnapshot = useMemo(
    () => buildArticleDirtySnapshot(formData, tagInput),
    [formData, tagInput]
  );

  const hasUnsavedChanges = useMemo(
    () => isModalOpen && hasEditorUnsavedChanges(currentFormSnapshot, initialFormSnapshot),
    [isModalOpen, currentFormSnapshot, initialFormSnapshot]
  );

  const articleWordCount = useMemo(
    () => countDocumentWords(formData.content),
    [formData.content]
  );

  const handleOpenAddModal = () => {
    setFeedback(null);
    setAudioCheckResult(null);
    const nextFormData: Partial<BlogPost> = {
      id: undefined,
      title: '',
      titleAr: '',
      slug: '',
      excerpt: '',
      content: '',
      contentAr: '',
      coverImageUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?q=80&w=1200&auto=format&fit=crop',
      coverImageCaption: '',
      category: 'Kajian Umum',
      tags: ['Kajian', 'Ilmu Syar\'i'],
      status: 'published',
      isFeatured: false,
      authorName: 'Osama',
      authorRole: 'Pengasuh Dars with Osama',
      audioConfig: {
        enabled: false,
        mode: 'speech',
        speechRate: 1.0,
        speechVoiceName: '',
        customAudioUrl: ''
      }
    };
    const nextTags = 'Kajian, Ilmu Syar\'i';
    setFormData(nextFormData);
    setTagInput(nextTags);
    setInitialFormSnapshot(buildArticleDirtySnapshot(nextFormData, nextTags));
    setActiveEditorTab('naskah');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (post: BlogPost) => {
    setFeedback(null);
    setAudioCheckResult(null);
    const nextFormData: Partial<BlogPost> = {
      ...post,
      audioConfig: post.audioConfig
        ? {
            enabled: Boolean(post.audioConfig.enabled),
            mode: post.audioConfig.mode || 'speech',
            speechRate: post.audioConfig.speechRate || 1.0,
            speechVoiceName: post.audioConfig.speechVoiceName || '',
            customAudioUrl: post.audioConfig.customAudioUrl || ''
          }
        : {
            enabled: false,
            mode: 'speech',
            speechRate: 1.0,
            speechVoiceName: '',
            customAudioUrl: ''
          }
    };
    const nextTags = post.tags ? post.tags.join(', ') : '';
    setFormData(nextFormData);
    setTagInput(nextTags);
    setInitialFormSnapshot(buildArticleDirtySnapshot(nextFormData, nextTags));
    setActiveEditorTab('naskah');
    setIsModalOpen(true);
  };

  const handlePreviewVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setFeedback({ type: 'error', text: 'Peramban Anda saat ini belum mendukung Web Speech API.' });
      return;
    }

    if (isPreviewSpeaking) {
      window.speechSynthesis.cancel();
      setIsPreviewSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const sampleText = formData.title
      ? `Mendengarkan artikel: ${formData.title}. Selamat menyimak sajian ilmu di Dars with Osama.`
      : 'Alhamdulillah, ini adalah contoh suara pemutar audio Dars with Osama pada artikel ini.';

    const utterance = new SpeechSynthesisUtterance(sampleText);
    utterance.rate = formData.audioConfig?.speechRate || 1.0;

    if (formData.audioConfig?.speechVoiceName) {
      const matched = availableVoices.find(v => v.name === formData.audioConfig?.speechVoiceName);
      if (matched) utterance.voice = matched;
    } else {
      const idVoice = availableVoices.find(v => v.lang.startsWith('id') || v.lang.startsWith('in'));
      if (idVoice) utterance.voice = idVoice;
    }

    utterance.onend = () => setIsPreviewSpeaking(false);
    utterance.onerror = () => setIsPreviewSpeaking(false);

    setIsPreviewSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('audio/') && !file.name.match(/\.(mp3|wav|ogg|m4a|aac)$/i)) {
      setFeedback({ type: 'error', text: 'Harap pilih berkas audio yang valid (.mp3, .m4a, .wav, .ogg, .aac).' });
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Ukuran berkas audio maksimal 25 MB.' });
      return;
    }

    setUploadingAudio(true);
    setAudioProgress(10);

    try {
      const downloadUrl = await uploadFileToStorage(file, 'article_audio', (pct) => {
        setAudioProgress(pct);
      });
      setFormData(prev => ({
        ...prev,
        audioConfig: {
          ...(prev.audioConfig || { mode: 'custom' }),
          mode: 'custom',
          customAudioUrl: downloadUrl
        }
      }));
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Gagal mengunggah berkas audio: ' + (err.message || String(err)) });
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', text: 'Harap pilih berkas gambar sampul yang valid.' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Ukuran berkas gambar maksimal 5 MB.' });
      return;
    }

    setUploadingCover(true);
    setCoverProgress(10);

    try {
      const downloadUrl = await uploadFileToStorage(file, 'blog_covers', (pct) => {
        setCoverProgress(pct);
      });
      setFormData(prev => ({ ...prev, coverImageUrl: downloadUrl }));
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Gagal mengunggah sampul: ' + err.message });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = async (status: 'published' | 'draft') => {
    if (saving) return;
    setFeedback(null);

    const titleText = formData.title?.trim() || '';
    if (!titleText) {
      setActiveEditorTab('naskah');
      setFeedback({ type: 'error', text: 'Judul artikel wajib diisi terlebih dahulu.' });
      if (modalBodyRef.current) modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const rawContent = formData.content || '';
    const cleanContentText = rawContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!cleanContentText && !rawContent.includes('<img')) {
      setActiveEditorTab('naskah');
      setFeedback({ type: 'error', text: 'Isi naskah artikel wajib diisi terlebih dahulu.' });
      if (modalBodyRef.current) modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const coverUrl = (formData.coverImageUrl || '').trim();
    if (coverUrl) {
      const coverValidation = validateArticleImageSource(coverUrl);
      if (!coverValidation.isValid) {
        setActiveEditorTab('metadata');
        setFeedback({
          type: 'error',
          text: `Gambar sampul tidak valid: ${coverValidation.error || 'Periksa kembali URL gambar.'}`
        });
        if (modalBodyRef.current) modalBodyRef.current.scrollTo({ top: 300, behavior: 'smooth' });
        return;
      }
    }

    setSaving(true);
    try {
      const parsedTags = tagInput
        .split(',')
        .map(t => t.trim())
        .filter(Boolean);

      const normalizedContent = normalizeArticleHtmlImages(rawContent);

      await saveBlogPost({
        ...formData,
        title: titleText,
        coverImageUrl: coverUrl,
        content: normalizedContent,
        tags: parsedTags,
        status
      });

      if (status === 'published') {
        dispatchNotificationEmail({
          type: 'article',
          title: titleText,
          summary: formData.excerpt || titleText,
          targetUrl: `https://darswithosama.com/article/${formData.slug || ''}`,
          idempotencyKey: `article-${formData.id || 'new'}-${Date.now()}`
        }).catch(err => console.warn('Article notification notice:', err));
      }

      setIsModalOpen(false);
      await onRefreshPosts();
      setFeedback({
        type: 'success',
        text: `Artikel "${titleText}" berhasil disimpan ke Cloud Firebase sebagai ${status === 'published' ? 'Terbit (Published)' : 'Draf'}.`
      });
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) msg = parsed.error;
      } catch {}
      setFeedback({
        type: 'error',
        text: 'Gagal menyimpan artikel: ' + msg
      });
      if (modalBodyRef.current) modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!postToDelete) return;
    setIsDeleting(true);
    setFeedback(null);
    const targetTitle = postToDelete.title;
    try {
      await deleteBlogPost(postToDelete.id);
      await onRefreshPosts();
      setPostToDelete(null);
      setFeedback({
        type: 'success',
        text: `Artikel "${targetTitle}" berhasil dihapus secara permanen dari Cloud Firebase.`
      });
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) msg = parsed.error;
      } catch {}
      setFeedback({
        type: 'error',
        text: `Gagal menghapus artikel: ${msg}`
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteDummy = async () => {
    setIsDeletingDummy(true);
    setFeedback(null);
    try {
      const count = await deleteDummyBlogPostsFromFirestore();
      await onRefreshPosts();
      setShowDeleteDummyModal(false);
      setFeedback({
        type: 'success',
        text: `Berhasil menghapus ${count} artikel contoh (dummy) dari Firestore.`
      });
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) msg = parsed.error;
      } catch {}
      setFeedback({
        type: 'error',
        text: `Gagal menghapus artikel dummy: ${msg}`
      });
    } finally {
      setIsDeletingDummy(false);
    }
  };

  const handleToggleStatus = async (post: BlogPost) => {
    const newStatus = post.status === 'published' ? 'draft' : 'published';
    try {
      await saveBlogPost({
        ...post,
        status: newStatus
      });
      await onRefreshPosts();
      setFeedback({
        type: 'success',
        text: `Status artikel "${post.title}" diubah menjadi ${newStatus === 'published' ? 'Terbit' : 'Draf'}.`
      });
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) msg = parsed.error;
      } catch {}
      setFeedback({
        type: 'error',
        text: 'Gagal mengubah status: ' + msg
      });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* FEEDBACK STATUS BANNER */}
      {feedback && (
        <div className={`p-4 rounded-xl neo:rounded-md border neo:border-2 shadow-xs neo:shadow-[4px_4px_0px_#171717] text-xs sm:text-sm font-semibold neo:font-bold flex items-center justify-between gap-3 animate-fade-in ${
          feedback.type === 'success'
            ? 'bg-[#FFEFB3]/45 text-[#013E37] border-[#D6AD52] neo:bg-[#D9AC45] neo:text-[#171717] neo:border-[#171717]'
            : 'bg-[#F04438] text-white border-[#D92D20] neo:border-[#171717]'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER BAR */}
      <div data-aos="fade-up" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 nb-card bg-[#FFFDF7] p-6">
        <div>
          <h2 className="text-lg font-bold neo:font-extrabold font-serif-brand text-[#182C25] neo:text-charcoal flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#013E37] neo:text-[#123D32]" />
            <span>Manajemen Blog & Artikel ({posts.length})</span>
          </h2>
          <p className="text-xs text-[#5C6358] neo:text-slate-gray mt-1">
            Kelola publikasi naskah ilmu, catatan kajian, artikel tazkiyah, serta faedah Islam.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowDeleteDummyModal(true)}
            className="nb-btn nb-btn-danger px-3.5 py-2.5 text-xs"
            title="Hapus seluruh artikel dummy / contoh bawaan"
          >
            <Trash2 className="w-4 h-4" />
            <span>Hapus Artikel Dummy</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="nb-btn nb-btn-primary px-4 py-2.5 text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>+ Buat Artikel Baru</span>
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div data-aos="fade-up" data-aos-delay="50" className="flex flex-col md:flex-row md:items-center justify-between gap-3 nb-card bg-[#FFFDF7] p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6358] neo:text-slate-gray" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul artikel, ringkasan, atau kategori..."
            className="nb-input w-full pl-10 pr-4 py-2 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="nb-input px-3 py-2 text-xs font-bold"
          >
            <option value="all">Semua Status</option>
            <option value="published">Terbit (Published)</option>
            <option value="draft">Draf (Draft)</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="nb-input px-3 py-2 text-xs font-bold"
          >
            <option value="all">Semua Kategori</option>
            {categories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ARTICLES TABLE */}
      <div className="nb-card bg-[#FFFDF7] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#013E37] text-[#FFFDF7] border-b border-[#123D32] neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-b-2 neo:border-[#171717] font-bold neo:font-extrabold uppercase text-[11px]">
                <th className="p-4">Sampul & Judul Artikel</th>
                <th className="p-4">Kategori</th>
                <th className="p-4">Status</th>
                <th className="p-4">Waktu Baca & Pembaca</th>
                <th className="p-4">Tanggal Diperbarui</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DEC8] neo:divide-y-2 neo:divide-slate-200 text-[#182C25] neo:text-charcoal">
              {filteredPosts.length === 0 ? (
                <tr className="bg-[#FFFDF7]">
                  <td colSpan={6} className="p-8 text-center text-[#5C6358] neo:text-slate-gray font-semibold">
                    Belum ada artikel yang sesuai. Klik "+ Buat Artikel Baru" untuk memublikasikan tulisan.
                  </td>
                </tr>
              ) : (
                filteredPosts.map(post => (
                  <tr key={post.id} className="bg-[#FFFDF7] hover:bg-[#FAF7F0] transition">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-10 rounded-lg neo:rounded-md bg-[#FAF7F0] overflow-hidden shrink-0 border border-[#E6DEC8] neo:border-2 neo:border-[#171717]">
                          {post.coverImageUrl ? (
                            <ResilientGoogleDriveImage
                              src={post.coverImageUrl}
                              alt={post.title}
                              aspectRatioClass=""
                              className="w-full h-full"
                              imageClassName="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#013E37] neo:text-[#123D32]">
                              <FileText className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 max-w-xs sm:max-w-md">
                          <p className="font-bold neo:font-extrabold text-[#182C25] neo:text-charcoal truncate text-xs sm:text-sm">
                            {post.title}
                          </p>
                          {post.titleAr && (
                            <p className="font-amiri text-xs text-[#013E37] neo:text-[#123D32] font-bold truncate">
                              {post.titleAr}
                            </p>
                          )}
                          <p className="text-[10px] text-[#5C6358] neo:text-slate-gray font-mono truncate">
                            /{post.slug}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="p-4">
                      <span className="nb-badge bg-[#FAF7F0] text-[#182C25] border-[#D9CEB4] neo:bg-[#FAF7F0] neo:text-charcoal neo:border-[#171717]">
                        {post.category}
                      </span>
                    </td>

                    <td className="p-4">
                      <button
                        onClick={() => handleToggleStatus(post)}
                        className={`nb-badge cursor-pointer ${
                          post.status === 'published'
                            ? 'bg-[#013E37] text-[#FFEFB3] border-[#123D32] neo:bg-[#123D32] neo:text-[#FAF7F0] neo:border-[#171717]'
                            : 'bg-[#FAF7F0] text-[#5C6358] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-charcoal neo:border-[#171717]'
                        }`}
                      >
                        {post.status === 'published' ? 'Terbit (Published)' : 'Draf (Draft)'}
                      </button>
                    </td>

                    <td className="p-4">
                      <p className="font-bold text-[#182C25] neo:text-charcoal">{post.readingTimeMinutes} min baca</p>
                      <p className="text-[10px] text-[#5C6358] neo:text-slate-gray">{post.viewsCount || 0} pembaca</p>
                      {post.audioConfig?.mode === 'custom' && post.audioConfig.customAudioUrl ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold neo:font-extrabold text-[#013E37] neo:text-[#123D32] mt-1">
                          <Mic className="w-3 h-3" /> Audio Rekaman
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#5C6358] neo:text-slate-gray mt-1 font-semibold">
                          <Volume2 className="w-3 h-3 text-[#013E37] neo:text-[#123D32]" /> TTS {post.audioConfig?.speechRate ? `${post.audioConfig.speechRate}×` : '1×'}
                        </span>
                      )}
                    </td>

                    <td className="p-4 text-[11px] font-medium text-[#5C6358] neo:text-charcoal">
                      {new Date(post.updatedAt || post.createdAt).toLocaleString('id-ID')}
                    </td>

                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {onNavigateToComments && (
                          <button
                            onClick={() => onNavigateToComments(post.id)}
                            className="nb-btn nb-btn-secondary p-1.5"
                            title="Lihat & Moderasi Komentar Artikel Ini"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          onClick={() => onPreviewPost(post)}
                          className="nb-btn nb-btn-secondary p-1.5"
                          title="Lihat Pratinjau Artikel"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleOpenEditModal(post)}
                          className="nb-btn nb-btn-gold p-1.5"
                          title="Edit Artikel"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setPostToDelete(post)}
                          disabled={isDeleting && postToDelete?.id === post.id}
                          className="nb-btn nb-btn-danger p-1.5 disabled:opacity-50"
                          title="Hapus Artikel"
                        >
                          {isDeleting && postToDelete?.id === post.id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ARTICLE EDITOR MULTI-PAGE DOCUMENT STUDIO MODAL */}
      <AdminEditorModalShell
        isOpen={isModalOpen}
        onClose={() => {
          setActiveEditorTab('naskah');
          setIsModalOpen(false);
        }}
        title={formData.id ? 'Edit Artikel' : 'Artikel Baru'}
        subtitle={formData.title?.trim() || 'Dokumen tanpa judul'}
        icon={<FileText className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFEFB3] neo:text-[#D9AC45]" />}
        hasUnsavedChanges={hasUnsavedChanges}
        wordCount={articleWordCount}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
        activeTabId={activeEditorTab}
        onTabChange={(id) => setActiveEditorTab(id as 'naskah' | 'metadata' | 'audio' | 'pratinjau')}
        testId="admin-blog-editor-modal"
        tabs={([
          {
            id: 'naskah',
            label: 'Naskah',
            icon: <PenLine className="w-3.5 h-3.5" />,
            content: (
              <RichTextEditor
                value={formData.content || ''}
                onChange={(html) => setFormData(prev => ({ ...prev, content: html }))}
                placeholder="Mulai menulis naskah artikel di sini... Gunakan toolbar di atas atau sorot teks untuk memformat paragraf, heading, kutipan, tabel, maupun teks Arab."
                minHeight="52vh"
                workspaceMode={true}
                documentHeader={
                  <div className="mb-6 pb-5 border-b border-[#E6DEC8] neo:border-[#171717]/12 space-y-2.5">
                    <input
                      type="text"
                      aria-label="Judul Artikel (Indonesia)"
                      value={formData.title || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                      placeholder="Judul Artikel..."
                      className="w-full bg-transparent border-0 p-0 text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold font-serif-brand leading-tight tracking-tight text-[#182C25] neo:text-[#171717] placeholder:text-[#5C6358]/40 neo:placeholder:text-[#171717]/25 focus:outline-hidden"
                    />
                    <input
                      type="text"
                      aria-label="Judul Bahasa Arab (Opsional)"
                      value={formData.titleAr || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, titleAr: e.target.value }))}
                      placeholder="Judul Bahasa Arab (opsional) — طَلَبُ العِلْمِ الشَّرْعِيِّ..."
                      dir="rtl"
                      className="w-full bg-transparent border-0 p-0 text-lg sm:text-xl font-amiri font-bold text-[#013E37]/90 neo:text-[#06251D]/85 placeholder:text-[#5C6358]/40 neo:placeholder:text-[#171717]/25 focus:outline-hidden"
                    />
                  </div>
                }
              />
            )
          },
          {
            id: 'metadata',
            label: 'Info & Sampul',
            shortLabel: 'Info',
            icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            content: (
              <div ref={modalBodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#FAF7F0] neo:bg-[#FAF7F0]/55">
                <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
                  {/* Klasifikasi & Ringkasan */}
                  <div className="p-5 sm:p-6 bg-[#FFFDF7] rounded-xl neo:rounded-lg border border-[#E6DEC8] neo:border-2 neo:border-[#171717] space-y-4">
                    <div className="pb-2.5 border-b border-[#E6DEC8] neo:border-[#171717]/15">
                      <h4 className="text-sm font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717]">
                        Identitas &amp; Klasifikasi Artikel
                      </h4>
                      <p className="text-xs text-[#5C6358] neo:text-[#525855] mt-0.5">
                        Atur kategori, tag, ringkasan kartu, serta status unggulan artikel.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                          Kategori Artikel *
                        </label>
                        <input
                          type="text"
                          value={formData.category || ''}
                          onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                          placeholder="misal: Kajian Fiqih, Adab & Akhlak, Tafsir"
                          className="nb-input w-full px-3.5 py-2.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                          Tag Artikel (Pisahkan dengan Koma)
                        </label>
                        <input
                          type="text"
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          placeholder="ilmu, tazkiyah, adab"
                          className="nb-input w-full px-3.5 py-2.5 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                        Ringkasan / Teaser Singkat (Excerpt) *
                      </label>
                      <textarea
                        rows={3}
                        value={formData.excerpt || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, excerpt: e.target.value }))}
                        placeholder="Ringkasan 1-2 kalimat untuk ditampilkan di kartu daftar artikel..."
                        className="nb-input w-full p-3 text-xs leading-relaxed resize-y"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2.5 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isFeatured || false}
                        onChange={(e) => setFormData(prev => ({ ...prev, isFeatured: e.target.checked }))}
                        className="w-4 h-4 accent-[#013E37] neo:accent-[#06251D] rounded shrink-0"
                      />
                      <span className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#D6AD52] neo:text-[#D9AC45]" /> Jadikan Artikel Unggulan
                      </span>
                    </label>
                  </div>

                  {/* Gambar Sampul */}
                  <div className="p-5 sm:p-6 bg-[#FFFDF7] rounded-xl neo:rounded-lg border border-[#E6DEC8] neo:border-2 neo:border-[#171717] space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E6DEC8] neo:border-[#171717]/15">
                      <div>
                        <h4 className="text-sm font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717]">
                          Gambar Sampul Artikel (Cover Image)
                        </h4>
                        <p className="text-xs text-[#5C6358] neo:text-[#525855] mt-0.5">
                          Mendukung unggah langsung (Firebase Storage), Google Drive publik, atau URL gambar langsung.
                        </p>
                      </div>
                      <span className="text-[11px] text-[#5C6358] neo:text-[#525855] font-bold shrink-0">
                        Rasio 16:9
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-[#5C6358] neo:text-[#171717]/80 block">
                            1. Unggah Berkas Gambar Sampul (Direkomendasikan):
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleCoverFileUpload}
                            className="w-full text-xs text-[#182C25] neo:text-[#171717] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg neo:file:rounded-md file:border file:border-[#123D32] neo:file:border-2 neo:file:border-[#171717] file:text-xs file:font-bold neo:file:font-extrabold file:bg-[#013E37] file:text-[#FFEFB3] neo:file:bg-[#D9AC45] neo:file:text-[#171717] cursor-pointer"
                          />
                          {uploadingCover && (
                            <p className="text-[11px] font-bold text-[#013E37] neo:text-[#06251D]">
                              Mengunggah sampul... {coverProgress}%
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-[#5C6358] neo:text-[#171717]/80 block">
                            2. Atau Masukkan Tautan / URL Sampul:
                          </label>
                          <input
                            type="url"
                            value={formData.coverImageUrl || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, coverImageUrl: e.target.value }))}
                            placeholder="https://drive.google.com/file/d/... atau URL .jpg/.webp"
                            className="nb-input w-full px-3 py-2 text-xs font-medium"
                          />
                        </div>

                        {formData.coverImageUrl && isGoogleDriveUrl(formData.coverImageUrl) && (
                          <div className="p-2.5 rounded-lg neo:rounded bg-[#FAF7F0] neo:bg-amber-50 border border-[#D6AD52] text-[11px] space-y-1 animate-fade-in">
                            <div className="flex items-center flex-wrap gap-1.5 font-bold text-[#013E37] neo:text-[#123D32]">
                              <span>✓ Tautan Google Drive Terdeteksi</span>
                              {extractGoogleDriveFileId(formData.coverImageUrl) && (
                                <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-[#FFFDF7] border border-[#D9CEB4] neo:border-[#171717]">
                                  ID: {extractGoogleDriveFileId(formData.coverImageUrl)}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-[#5C6358] neo:text-[#525855]">
                              Pastikan izin file disetel ke <strong>&quot;Siapa saja yang memiliki link&quot;</strong>.
                            </p>
                            {extractGoogleDriveFileId(formData.coverImageUrl) && (
                              <a
                                href={getGoogleDriveViewerUrl(formData.coverImageUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#013E37] neo:text-[#123D32] underline hover:opacity-80 pt-0.5"
                              >
                                Buka di Google Drive ↗
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-[#5C6358] neo:text-[#171717]/80 block">
                          Pratinjau Sampul:
                        </span>
                        <div className="aspect-video w-full rounded-xl neo:rounded-md bg-[#FAF7F0] overflow-hidden relative border border-[#E6DEC8] neo:border-2 neo:border-[#171717]">
                          {formData.coverImageUrl ? (
                            <ResilientGoogleDriveImage
                              src={formData.coverImageUrl}
                              alt="Sampul"
                              aspectRatioClass="aspect-video"
                              imageClassName="w-full h-full object-cover"
                              isAdmin={true}
                              showAdminDiagnostic={true}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#5C6358] neo:text-[#525855] text-xs font-bold">
                              Belum ada sampul
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          },
          {
            id: 'audio',
            label: 'Audio Reading',
            shortLabel: 'Audio',
            icon: <Headphones className="w-3.5 h-3.5" />,
            badge: formData.audioConfig?.enabled ? 'Aktif' : null,
            content: (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#FAF7F0] neo:bg-[#FAF7F0]/55">
                <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-5">
                  <div className="p-5 sm:p-6 bg-[#FFFDF7] rounded-xl neo:rounded-lg border border-[#E6DEC8] neo:border-2 neo:border-[#171717] space-y-5">
                    <div className="p-4 bg-[#FAF7F0] rounded-xl neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717]">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          id="checkbox-audio-enabled"
                          checked={formData.audioConfig?.enabled ?? false}
                          onChange={(e) =>
                            setFormData(prev => ({
                              ...prev,
                              audioConfig: {
                                mode: 'speech',
                                speechRate: 1.0,
                                speechVoiceName: '',
                                customAudioUrl: '',
                                ...prev.audioConfig,
                                enabled: e.target.checked
                              }
                            }))
                          }
                          className="w-5 h-5 mt-0.5 accent-[#013E37] neo:accent-[#123D32] rounded cursor-pointer shrink-0"
                        />
                        <label htmlFor="checkbox-audio-enabled" className="cursor-pointer min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] flex items-center gap-1.5">
                              <Headphones className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
                              <span>Aktifkan Audio Reading pada Artikel Ini</span>
                            </span>
                            {formData.audioConfig?.enabled ? (
                              <span className="nb-badge bg-[#013E37] text-[#FFEFB3] border-[#123D32] neo:bg-[#123D32] neo:text-[#F2D98A] neo:border-[#171717]">
                                Aktif (Tampil di Publik)
                              </span>
                            ) : (
                              <span className="nb-badge bg-[#FFFDF7] text-[#5C6358] border-[#E6DEC8] neo:text-[#525856] neo:border-[#171717]">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5C6358] neo:text-[#525856] mt-1 leading-relaxed">
                            {formData.audioConfig?.enabled
                              ? 'Tombol Audio Reading akan ditampilkan di halaman publik artikel ini sehingga pembaca dapat menyimak audio.'
                              : 'Tombol Audio Reading tidak ditampilkan pada artikel publik ini.'}
                          </p>
                        </label>
                      </div>
                    </div>

                    {formData.audioConfig?.enabled ? (
                      <div className="space-y-5 animate-fade-in">
                        <div className="grid grid-cols-1 sm:grid-cols-2 p-1 bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#171717] rounded-xl neo:rounded-md gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setFormData(prev => ({
                                ...prev,
                                audioConfig: {
                                  enabled: true,
                                  mode: 'speech',
                                  speechRate: prev.audioConfig?.speechRate || 1.0,
                                  speechVoiceName: prev.audioConfig?.speechVoiceName || '',
                                  customAudioUrl: prev.audioConfig?.customAudioUrl || ''
                                }
                              }))
                            }
                            className={`px-3 py-2 rounded-lg neo:rounded-sm text-xs font-bold neo:font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                              formData.audioConfig?.mode !== 'custom'
                                ? 'bg-[#013E37] text-[#FFEFB3] neo:bg-[#06251D] neo:text-[#D9AC45]'
                                : 'text-[#5C6358] hover:text-[#182C25] neo:text-[#171717]'
                            }`}
                          >
                            <Volume2 className="w-4 h-4 shrink-0" />
                            <span>Suara Otomatis (Web Speech API)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setFormData(prev => ({
                                ...prev,
                                audioConfig: {
                                  enabled: true,
                                  mode: 'custom',
                                  speechRate: prev.audioConfig?.speechRate || 1.0,
                                  speechVoiceName: prev.audioConfig?.speechVoiceName || '',
                                  customAudioUrl: prev.audioConfig?.customAudioUrl || ''
                                }
                              }))
                            }
                            className={`px-3 py-2 rounded-lg neo:rounded-sm text-xs font-bold neo:font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                              formData.audioConfig?.mode === 'custom'
                                ? 'bg-[#013E37] text-[#FFEFB3] neo:bg-[#06251D] neo:text-[#D9AC45]'
                                : 'text-[#5C6358] hover:text-[#182C25] neo:text-[#171717]'
                            }`}
                          >
                            <Mic className="w-4 h-4 shrink-0" />
                            <span>File Audio Rekaman (MP3 / WAV)</span>
                          </button>
                        </div>

                        {formData.audioConfig?.mode !== 'custom' && (
                          <div className="space-y-4 animate-fade-in text-xs">
                            <div className="p-3 bg-[#FAF7F0] border border-[#E6DEC8] neo:border-[#171717]/30 rounded-lg neo:rounded-md flex items-start gap-2.5 text-[#182C25] neo:text-[#171717]">
                              <Info className="w-4 h-4 text-[#013E37] neo:text-[#06251D] shrink-0 mt-0.5" />
                              <div className="text-[11px] leading-relaxed">
                                <strong className="text-[#013E37] neo:text-[#06251D]">Pilihan Tanpa Biaya Penyimpanan:</strong> Artikel dibacakan langsung oleh sintesis suara peramban pengunjung.
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                                  Pilihan Suara Pembaca (Browser Voice):
                                </label>
                                <select
                                  value={formData.audioConfig?.speechVoiceName || ''}
                                  onChange={(e) =>
                                    setFormData(prev => ({
                                      ...prev,
                                      audioConfig: {
                                        ...(prev.audioConfig || { mode: 'speech', enabled: true }),
                                        enabled: true,
                                        mode: 'speech',
                                        speechVoiceName: e.target.value
                                      }
                                    }))
                                  }
                                  className="nb-input w-full px-3 py-2 text-xs font-bold"
                                >
                                  <option value="">Otomatis Deteksi Bahasa Indonesia (Rekomendasi)</option>
                                  {availableVoices.length > 0 ? (
                                    availableVoices.map((v, idx) => {
                                      const isId = v.lang.startsWith('id') || v.lang.startsWith('in');
                                      return (
                                        <option key={`${v.name}_${idx}`} value={v.name}>
                                          {isId ? `🇮🇩 [Bahasa Indonesia] ${v.name}` : `${v.name} (${v.lang})`}
                                        </option>
                                      );
                                    })
                                  ) : (
                                    <option disabled value="__none">
                                      Daftar suara akan dimuat oleh peramban pengguna
                                    </option>
                                  )}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                                  Kecepatan Bicara Awal (Speech Rate):
                                </label>
                                <div className="flex items-center gap-2">
                                  <select
                                    value={formData.audioConfig?.speechRate ?? 1.0}
                                    onChange={(e) =>
                                      setFormData(prev => ({
                                        ...prev,
                                        audioConfig: {
                                          ...(prev.audioConfig || { mode: 'speech', enabled: true }),
                                          enabled: true,
                                          mode: 'speech',
                                          speechRate: parseFloat(e.target.value) || 1.0
                                        }
                                      }))
                                    }
                                    className="nb-input w-full px-3 py-2 text-xs font-bold"
                                  >
                                    <option value="0.75">0,75× (Lambat / Tartil)</option>
                                    <option value="0.85">0,85× (Santai &amp; Khusyuk)</option>
                                    <option value="1.0">1,00× (Normal - Rekomendasi)</option>
                                    <option value="1.1">1,10× (Sedikit Cepat)</option>
                                    <option value="1.25">1,25× (Cepat)</option>
                                    <option value="1.5">1,50× (Sangat Cepat)</option>
                                  </select>

                                  <button
                                    type="button"
                                    onClick={handlePreviewVoice}
                                    className={`nb-btn px-3 py-2 text-xs shrink-0 ${
                                      isPreviewSpeaking ? 'nb-btn-gold' : 'nb-btn-primary'
                                    }`}
                                    title="Uji coba pelafalan suara peramban ini"
                                  >
                                    {isPreviewSpeaking ? (
                                      <>
                                        <Square className="w-3.5 h-3.5 fill-current" />
                                        <span>Hentikan</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                        <span>Uji Suara</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {formData.audioConfig?.mode === 'custom' && (() => {
                          const resolvedAdminAudio = resolveAudioSourceCandidates(formData.audioConfig?.customAudioUrl);
                          return (
                            <div className="space-y-4 animate-fade-in text-xs">
                              <div className="p-3 bg-[#FAF7F0] border border-[#E6DEC8] neo:border-[#171717]/30 rounded-lg neo:rounded-md flex items-start gap-2.5 text-[#182C25] neo:text-[#171717]">
                                <Music className="w-4 h-4 text-[#013E37] neo:text-[#D9AC45] shrink-0 mt-0.5" />
                                <div className="text-[11px] leading-relaxed">
                                  <strong className="text-[#013E37] neo:text-[#06251D]">Mode Rekaman Suara Asli (Google Drive / MP3 / WAV):</strong> Unggah berkas rekaman (.mp3, .wav, .m4a) atau tempel tautan berbagi Google Drive publik.
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block">
                                    Unggah Berkas Audio (.mp3, .wav, .m4a):
                                  </label>
                                  <input
                                    type="file"
                                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                                    onChange={handleAudioFileUpload}
                                    disabled={uploadingAudio}
                                    className="w-full text-xs text-[#182C25] neo:text-[#171717] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg neo:file:rounded-md file:border file:border-[#123D32] neo:file:border-2 neo:file:border-[#171717] file:text-xs file:font-bold neo:file:font-extrabold file:bg-[#013E37] file:text-[#FFEFB3] neo:file:bg-[#D9AC45] neo:file:text-[#171717] cursor-pointer disabled:opacity-50"
                                  />
                                  {uploadingAudio && (
                                    <div className="space-y-1">
                                      <p className="text-[10px] text-[#013E37] neo:text-[#06251D] font-bold neo:font-extrabold">
                                        Mengunggah berkas audio... {audioProgress}%
                                      </p>
                                      <div className="w-full bg-[#FAF7F0] neo:bg-white h-2 rounded-sm border border-[#D9CEB4] neo:border-[#171717] overflow-hidden">
                                        <div
                                          className="bg-[#013E37] neo:bg-[#D9AC45] h-full transition-all duration-300"
                                          style={{ width: `${audioProgress}%` }}
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block">
                                    Tautan Google Drive / URL Audio:
                                  </label>
                                  <input
                                    type="url"
                                    value={formData.audioConfig?.customAudioUrl || ''}
                                    onChange={(e) => {
                                      setAudioCheckResult(null);
                                      setFormData(prev => ({
                                        ...prev,
                                        audioConfig: {
                                          ...(prev.audioConfig || { mode: 'custom', enabled: true }),
                                          enabled: true,
                                          mode: 'custom',
                                          customAudioUrl: e.target.value
                                        }
                                      }));
                                    }}
                                    placeholder="https://drive.google.com/file/d/.../view"
                                    className="nb-input w-full px-3 py-2 text-xs"
                                  />
                                </div>
                              </div>

                              {formData.audioConfig?.customAudioUrl && (
                                <div className="p-3.5 bg-[#FAF7F0] rounded-xl neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717] space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] flex items-center gap-1.5">
                                        {resolvedAdminAudio.isGoogleDrive && !resolvedAdminAudio.fileId ? (
                                          <>
                                            <AlertCircle className="w-3.5 h-3.5 text-[#F04438]" />
                                            <span className="text-[#F04438]">Tautan Google Drive Tidak Valid</span>
                                          </>
                                        ) : (
                                          <>
                                            <CheckCircle className="w-3.5 h-3.5 text-[#013E37] neo:text-[#06251D]" />
                                            <span>
                                              {resolvedAdminAudio.isGoogleDrive
                                                ? `Google Drive Audio (ID: ${resolvedAdminAudio.fileId})`
                                                : 'Berkas Audio Rekaman Terpasang'}
                                            </span>
                                          </>
                                        )}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full neo:rounded text-[10px] font-bold neo:font-extrabold uppercase bg-[#FFEFB3]/55 text-[#013E37] border border-[#D6AD52] neo:bg-[#D9AC45] neo:text-[#06251D] neo:border-[#171717]">
                                        Format: {resolvedAdminAudio.detectedFormat.toUpperCase()}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleVerifyAdminAudio(formData.audioConfig?.customAudioUrl || '')}
                                        disabled={isCheckingAudio || (resolvedAdminAudio.isGoogleDrive && !resolvedAdminAudio.fileId)}
                                        className="px-2.5 py-1 rounded-lg neo:rounded text-[11px] font-bold neo:font-extrabold bg-[#FFFDF7] text-[#182C25] border border-[#D9CEB4] hover:bg-[#FFEFB3]/45 neo:text-[#171717] neo:border-2 neo:border-[#171717] neo:hover:bg-[#D9AC45] neo:hover:text-[#06251D] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                        title="Uji kelayakan akses Google Drive dan kompatibilitas format audio"
                                      >
                                        {isCheckingAudio ? (
                                          <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>Memeriksa...</span>
                                          </>
                                        ) : (
                                          <>
                                            <RefreshCw className="w-3.5 h-3.5" />
                                            <span>Periksa &amp; Uji Akses Audio</span>
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAudioCheckResult(null);
                                          setFormData(prev => ({
                                            ...prev,
                                            audioConfig: {
                                              ...(prev.audioConfig || { mode: 'custom', enabled: true }),
                                              enabled: true,
                                              mode: 'custom',
                                              customAudioUrl: ''
                                            }
                                          }));
                                        }}
                                        className="text-[10.5px] text-[#F04438] font-bold underline cursor-pointer"
                                      >
                                        Hapus Audio
                                      </button>
                                    </div>
                                  </div>

                                  {audioCheckResult && (
                                    <div
                                      className={`p-2.5 rounded-lg neo:rounded-md border neo:border-2 text-[11px] space-y-1.5 ${
                                        audioCheckResult.accessible
                                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                                          : 'bg-rose-50 border-rose-600 text-rose-950'
                                      }`}
                                    >
                                      <div className="flex items-start gap-1.5 font-bold">
                                        {audioCheckResult.accessible ? (
                                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                        ) : (
                                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                        )}
                                        <span className="leading-tight">
                                          {audioCheckResult.accessible
                                            ? `Berkas audio berhasil diakses dan siap diputar (${audioCheckResult.codecDetail}).`
                                            : `Akses audio terkendala: ${audioCheckResult.errorMessage || 'Tidak dapat diakses'}`}
                                        </span>
                                      </div>

                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[10px] font-mono border-t border-black/10">
                                        <div>
                                          <span className="opacity-75 block">Format:</span>
                                          <strong className="uppercase">{audioCheckResult.detectedFormat}</strong>
                                        </div>
                                        <div>
                                          <span className="opacity-75 block">MIME Type:</span>
                                          <strong className="truncate block" title={audioCheckResult.mimeType || '-'}>
                                            {audioCheckResult.mimeType || '-'}
                                          </strong>
                                        </div>
                                        <div>
                                          <span className="opacity-75 block">Ukuran:</span>
                                          <strong>
                                            {audioCheckResult.fileSizeBytes
                                              ? `${(audioCheckResult.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                                              : 'Terbaca'}
                                          </strong>
                                        </div>
                                        <div>
                                          <span className="opacity-75 block">Codec:</span>
                                          <strong>
                                            {audioCheckResult.canBrowserPlay ? 'Didukung' : audioCheckResult.codecDetail}
                                          </strong>
                                        </div>
                                      </div>

                                      {audioCheckResult.wavInfo && (
                                        <div className="mt-1.5 p-2 rounded bg-black/5 border border-black/10 text-[9.5px] font-mono space-y-1">
                                          <div className="font-sans font-bold text-[10px] text-[#013E37] neo:text-[#06251D]">
                                            Audit Header WAV (RIFF):
                                          </div>
                                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                            <div>
                                              <span className="opacity-75">Codec:</span>{' '}
                                              <strong>{audioCheckResult.wavInfo.formatName}</strong>
                                            </div>
                                            <div>
                                              <span className="opacity-75">Sample Rate:</span>{' '}
                                              <strong>{audioCheckResult.wavInfo.sampleRate.toLocaleString()} Hz</strong>
                                            </div>
                                            <div>
                                              <span className="opacity-75">Bit Depth:</span>{' '}
                                              <strong>{audioCheckResult.wavInfo.bitsPerSample}-bit</strong>
                                            </div>
                                            <div>
                                              <span className="opacity-75">Saluran:</span>{' '}
                                              <strong>{audioCheckResult.wavInfo.channelLayout} ({audioCheckResult.wavInfo.numChannels} ch)</strong>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {resolvedAdminAudio.isGoogleDrive && !resolvedAdminAudio.fileId ? (
                                    <p className="text-[11px] text-[#F04438]">
                                      {describeAudioPlaybackError({
                                        isGoogleDrive: true,
                                        isGoogleDriveFolder: resolvedAdminAudio.isGoogleDriveFolder,
                                        fileId: null,
                                        detectedFormat: resolvedAdminAudio.detectedFormat
                                      })}
                                    </p>
                                  ) : (
                                    <audio
                                      controls
                                      preload="metadata"
                                      src={resolvedAdminAudio.primaryUrl}
                                      className="w-full h-9 rounded-md"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="p-4 bg-[#FAF7F0] rounded-xl neo:rounded-md border border-dashed border-[#D9CEB4] neo:border-[#171717]/30 text-center">
                        <p className="text-xs text-[#5C6358] neo:text-[#525855]">
                          Centang kotak di atas untuk mengaktifkan Audio Reading pada artikel ini.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          },
          {
            id: 'pratinjau',
            label: 'Pratinjau',
            icon: <Eye className="w-3.5 h-3.5" />,
            testId: 'blog-modal-preview-toggle',
            content: (
              <div
                data-testid="blog-modal-preview-content"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#FFFDF7]"
              >
                <div className="max-w-[74ch] mx-auto px-5 sm:px-10 lg:px-12 py-8 sm:py-10 space-y-5">
                  <div className="pb-3 border-b border-[#E6DEC8] neo:border-[#171717]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#013E37] neo:text-[#06251D] font-bold neo:font-extrabold uppercase tracking-wider">
                    <span>Pratinjau Tampilan Publik</span>
                    <span>{formData.category || 'Tanpa Kategori'} • {articleWordCount.toLocaleString('id-ID')} kata</span>
                  </div>

                  {formData.title && (
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-serif-brand text-[#182C25] neo:text-[#171717] leading-tight">
                      {formData.title}
                    </h2>
                  )}

                  {formData.titleAr && (
                    <p dir="rtl" className="text-xl font-amiri font-bold text-[#013E37] neo:text-[#06251D]">
                      {formData.titleAr}
                    </p>
                  )}

                  <div
                    className="prose max-w-none text-[#182C25] neo:text-[#1C1E1D] text-[15.5px] sm:text-[17px] leading-[1.82] space-y-4 font-sans blog-content"
                    dangerouslySetInnerHTML={{
                      __html: autoWrapArabicText(sanitizeRichTextHtml(formData.content || '<p class="text-stone-400 italic">Belum ada isi konten...</p>'))
                    }}
                  />
                </div>
              </div>
            )
          }
        ] as AdminEditorTab[])}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setActiveEditorTab('naskah');
                  setIsModalOpen(false);
                }}
                className="nb-btn nb-btn-secondary px-3 sm:px-4 py-1.5 sm:py-2 text-xs cursor-pointer"
              >
                Batal
              </button>

              <span className="md:hidden text-[11px] font-bold text-[#5C6358] neo:text-[#525855]">
                {articleWordCount.toLocaleString('id-ID')} kata
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                data-testid="btn-save-draft"
                onClick={() => handleSave('draft')}
                disabled={saving || uploadingCover || uploadingAudio}
                className="nb-btn nb-btn-gold px-3 sm:px-4 py-1.5 sm:py-2 text-xs disabled:opacity-50 cursor-pointer"
              >
                {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Draf'}</span>
              </button>

              <button
                type="button"
                data-testid="btn-save-publish"
                onClick={() => handleSave('published')}
                disabled={saving || uploadingCover || uploadingAudio}
                className="nb-btn nb-btn-primary px-3.5 sm:px-5 py-1.5 sm:py-2 text-xs disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-[#FFEFB3] neo:text-[#D9AC45]" />
                )}
                <span>{saving ? 'Menyimpan...' : (formData.id ? 'Perbarui & Terbitkan' : 'Terbitkan Sekarang')}</span>
              </button>
            </div>
          </div>
        }
      />

      {/* CONFIRM DELETE MODAL (SINGLE ARTICLE) */}
      <ConfirmModal
        isOpen={!!postToDelete}
        onClose={() => {
          if (!isDeleting) setPostToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Hapus Artikel Blog"
        itemName={postToDelete ? `${postToDelete.title} (${postToDelete.slug})` : undefined}
        message="Apakah Anda yakin ingin menghapus artikel ini secara permanen dari database Cloud Firestore? Artikel yang dihapus tidak akan dapat dipulihkan."
        confirmText="Hapus Permanen"
        cancelText="Batal"
        isDangerous={true}
        loading={isDeleting}
      />

      {/* CONFIRM DELETE MODAL (DUMMY ARTICLES) */}
      <ConfirmModal
        isOpen={showDeleteDummyModal}
        onClose={() => {
          if (!isDeletingDummy) setShowDeleteDummyModal(false);
        }}
        onConfirm={handleConfirmDeleteDummy}
        title="Hapus Seluruh Artikel Contoh (Dummy)"
        itemName="Artikel dummy bawaan sistem"
        message="Apakah Anda yakin ingin menghapus seluruh artikel contoh bawaan (dummy) dari database? Tindakan ini akan membersihkan artikel contoh."
        confirmText="Hapus Semua Dummy"
        cancelText="Batal"
        isDangerous={true}
        loading={isDeletingDummy}
      />
    </div>
  );
};
