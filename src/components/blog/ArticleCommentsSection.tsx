import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  User,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Check,
  X,
  Sparkles,
  Info,
  CornerDownRight,
  ShieldCheck
} from 'lucide-react';
import { ArticleComment } from '../../types';
import {
  createArticleComment,
  createArticleCommentReply,
  getApprovedArticleComments,
  getAllArticleCommentsForAdmin,
  moderateArticleComment,
  deleteArticleCommentWithReplies
} from '../../firebase/services';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';

interface ArticleCommentsSectionProps {
  articleId: string;
  articleTitle: string;
}

export const ArticleCommentsSection: React.FC<ArticleCommentsSectionProps> = ({
  articleId,
  articleTitle
}) => {
  const { user, userProfile, isAdmin, showToast } = useAuth();

  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [authorName, setAuthorName] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [recentlySubmitted, setRecentlySubmitted] = useState<ArticleComment | null>(null);
  const [lastSubmitTime, setLastSubmitTime] = useState<number>(0);
  const [showAdminAll, setShowAdminAll] = useState<boolean>(false);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<ArticleComment | null>(null);
  const [replyAuthorName, setReplyAuthorName] = useState<string>('');
  const [replyContent, setReplyContent] = useState<string>('');
  const [replySubmitting, setReplySubmitting] = useState<boolean>(false);

  // Delete modal state
  const [commentToDelete, setCommentToDelete] = useState<ArticleComment | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    const defaultName = userProfile?.displayName || user?.displayName || (isAdmin ? 'Ustaz / Admin' : '');
    if (!authorName && defaultName) {
      setAuthorName(defaultName);
    }
    if (!replyAuthorName && defaultName) {
      setReplyAuthorName(defaultName);
    }
  }, [userProfile, user, isAdmin]);

  const loadComments = async () => {
    setLoading(true);
    try {
      if (isAdmin && showAdminAll) {
        const adminList = await getAllArticleCommentsForAdmin(articleId);
        setComments(adminList);
      } else {
        const approvedList = await getApprovedArticleComments(articleId);
        setComments(approvedList);
      }
    } catch (err) {
      console.warn('Failed to load article comments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComments();
  }, [articleId, isAdmin, showAdminAll]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = authorName.trim();
    const trimmedContent = content.trim();

    if (!trimmedName || trimmedName.length < 2) {
      setErrorMsg('Nama atau kunyah harus minimal 2 karakter.');
      return;
    }
    if (trimmedName.length > 100) {
      setErrorMsg('Nama tidak boleh melebihi 100 karakter.');
      return;
    }

    if (!trimmedContent || trimmedContent.length < 5) {
      setErrorMsg('Isi komentar harus minimal 5 karakter.');
      return;
    }
    if (trimmedContent.length > 1000) {
      setErrorMsg('Isi komentar tidak boleh melebihi 1000 karakter.');
      return;
    }

    const now = Date.now();
    if (now - lastSubmitTime < 10000) {
      setErrorMsg('Harap tunggu beberapa detik sebelum mengirim komentar kembali.');
      return;
    }

    setSubmitting(true);

    try {
      const commentId = await createArticleComment({
        articleId,
        authorName: trimmedName,
        content: trimmedContent,
        userId: user?.uid,
        isAdminReply: isAdmin
      });

      const tempComment: ArticleComment = {
        id: commentId,
        articleId,
        authorName: trimmedName,
        content: trimmedContent,
        status: isAdmin ? 'approved' : 'pending',
        createdAt: new Date().toISOString(),
        userId: user?.uid,
        isAdminReply: isAdmin
      };

      if (!isAdmin) {
        setRecentlySubmitted(tempComment);
        setSuccessMsg(
          'Alhamdulillah, komentar Anda telah berhasil dikirim! Komentar akan ditinjau oleh moderator sebelum tampil untuk publik.'
        );
      } else {
        setSuccessMsg('Komentar berhasil dipublikasikan.');
      }

      setContent('');
      setLastSubmitTime(now);
      if (showToast) {
        showToast(isAdmin ? 'Komentar berhasil dipublikasikan.' : 'Komentar berhasil dikirim untuk moderasi.');
      }

      await loadComments();
    } catch (err: any) {
      console.error('Error submitting comment:', err);
      setErrorMsg(err?.message || 'Gagal mengirim komentar. Silakan periksa koneksi lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingTo) return;

    const trimmedName = replyAuthorName.trim();
    const trimmedContent = replyContent.trim();

    if (!trimmedName || trimmedName.length < 2) {
      alert('Nama atau kunyah harus minimal 2 karakter.');
      return;
    }
    if (!trimmedContent || trimmedContent.length < 3) {
      alert('Isi balasan harus minimal 3 karakter.');
      return;
    }

    setReplySubmitting(true);
    try {
      await createArticleCommentReply({
        articleId,
        parentCommentId: replyingTo.id,
        replyToAuthorName: replyingTo.authorName,
        authorName: trimmedName,
        content: trimmedContent,
        userId: user?.uid,
        isAdminReply: isAdmin
      });

      if (showToast) {
        showToast(isAdmin ? 'Balasan admin berhasil dipublikasikan.' : 'Balasan dikirim untuk moderasi.');
      }
      setReplyContent('');
      setReplyingTo(null);
      await loadComments();
    } catch (err: any) {
      alert('Gagal mengirim balasan: ' + (err.message || String(err)));
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleModerate = async (commentId: string, newStatus: 'approved' | 'rejected') => {
    if (!isAdmin) return;
    try {
      await moderateArticleComment(commentId, newStatus, userProfile?.displayName || user?.email || 'Admin');
      if (showToast) {
        showToast(`Komentar telah di-${newStatus === 'approved' ? 'setujui' : 'tolak'}.`);
      }
      await loadComments();
    } catch (err: any) {
      alert(`Gagal memoderasi komentar: ${err.message}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!commentToDelete) return;
    setIsDeleting(true);
    try {
      await deleteArticleCommentWithReplies(commentToDelete.id, user?.uid, isAdmin);
      if (showToast) {
        showToast('Komentar berhasil dihapus secara permanen.');
      }
      setCommentToDelete(null);
      await loadComments();
    } catch (err: any) {
      alert(`Gagal menghapus komentar: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Group comments: top-level vs child replies
  const topLevelComments = comments.filter((c) => !c.parentCommentId);
  const getRepliesForParent = (parentId: string) => comments.filter((c) => c.parentCommentId === parentId);

  return (
    <section
      data-testid="article-comments-section"
      className="nb-card p-5 sm:p-8 space-y-8"
    >
      {/* HEADER WITH TITLE & ADMIN TOGGLE */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg neo:rounded-md bg-[#013E37] text-[#FFEFB3] border border-[#013E37] neo:bg-[#123D32] neo:border-2 neo:border-[#123D32] neo:text-[#D6AD52] flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-bold font-serif text-[#013E37] neo:text-charcoal">
              Komentar & Diskusi Pembaca ({comments.length})
            </h3>
            <p className="text-xs text-[#5C6358] neo:text-slate-gray font-sans">
              Ruang faedah ilmiah, tanggapan, dan catatan pembahasan artikel ini.
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setShowAdminAll(!showAdminAll)}
              className={`px-3 py-1.5 rounded-lg neo:rounded-md text-xs font-extrabold border neo:border-2 transition cursor-pointer ${
                showAdminAll
                  ? 'bg-[#013E37] text-white border-[#013E37] neo:bg-[#D6AD52] neo:text-charcoal neo:border-charcoal'
                  : 'bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-charcoal neo:border-charcoal'
              }`}
            >
              {showAdminAll ? 'Mode Admin: Semua Komentar' : 'Mode Publik: Hanya Disetujui'}
            </button>
          </div>
        )}
      </div>

      {/* RECENTLY SUBMITTED PREVIEW BANNER (IF ANY) */}
      {recentlySubmitted && (
        <div className="p-4 bg-[#FFEFB3]/60 border border-[#D6AD52] rounded-xl neo:bg-[#D6AD52]/20 neo:border-2 neo:border-charcoal neo:rounded-md space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-[#013E37] neo:text-charcoal">
              <Clock className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
              <span>Komentar Anda Sedang Menunggu Peninjauan Moderator</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#013E37] text-white border-[#013E37] neo:bg-[#D6AD52] neo:text-charcoal border neo:border-charcoal text-[10px] font-extrabold uppercase tracking-wider">
              Pending
            </span>
          </div>
          <p className="text-[#182C25] neo:text-charcoal italic pl-4 border-l-2 border-[#013E37] neo:border-charcoal">
            "{recentlySubmitted.content}"
          </p>
          <p className="text-[11px] text-[#5C6358] neo:text-slate-gray pl-4">
            Oleh: <strong>{recentlySubmitted.authorName}</strong> • Komentar akan ditampilkan untuk umum setelah disetujui.
          </p>
        </div>
      )}

      {/* COMMENTS LIST */}
      <div className="space-y-4">
        {loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-[#013E37] neo:border-[#123D32] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#5C6358] neo:text-slate-gray font-bold">Memuat komentar pembaca...</p>
          </div>
        ) : topLevelComments.length === 0 ? (
          <div className="py-10 px-4 text-center border border-dashed border-[#D9CEB4] rounded-xl neo:border-2 neo:border-slate-300 neo:rounded-md space-y-2 bg-[#FAF7F0] neo:bg-[#EFE5D2]/60">
            <MessageSquare className="w-8 h-8 text-[#013E37] neo:text-[#123D32] mx-auto" />
            <h4 className="text-sm font-bold font-serif text-[#013E37] neo:text-charcoal">
              Belum Ada Komentar Publik
            </h4>
            <p className="text-xs text-[#5C6358] neo:text-slate-gray max-w-sm mx-auto">
              Jadilah pembaca pertama yang memberikan tanggapan atau faedah ilmiah berharga melalui formulir di bawah ini.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {topLevelComments.map((comment) => {
              const childReplies = getRepliesForParent(comment.id);
              const dateStr = new Date(comment.createdAt).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
              });
              const canDelete = isAdmin || (user && comment.userId === user.uid);
              const isAdminAuthor = comment.isAdminReply;

              return (
                <div key={comment.id} className="space-y-3">
                  {/* Parent Comment */}
                  <div
                    className={`bg-[#FAF7F0] neo:bg-[#FAF7F0] border neo:border-2 ${
                      isAdminAuthor ? 'border-[#D6AD52] neo:border-[#D6AD52]' : 'border-[#E6DEC8] neo:border-[#171717]'
                    } rounded-xl neo:rounded-md p-4 sm:p-5 space-y-3 shadow-xs neo:shadow-[3px_3px_0px_#171717]`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-lg neo:rounded ${
                            isAdminAuthor ? 'bg-[#013E37] text-[#FFEFB3] neo:bg-[#D6AD52] neo:text-charcoal' : 'bg-[#FFEFB3] text-[#013E37] neo:bg-[#123D32] neo:text-[#F2D98A]'
                          } border border-[#D9CEB4] neo:border-2 neo:border-[#171717] font-bold text-xs flex items-center justify-center uppercase shrink-0`}
                        >
                          {comment.authorName.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h5 className="font-bold text-xs sm:text-sm text-[#182C25] neo:text-[#171717] font-sans flex items-center gap-1.5">
                              <span>{comment.authorName}</span>
                              {isAdminAuthor && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#013E37] text-[#FFEFB3] border-[#013E37] neo:bg-[#123D32] neo:text-[#D6AD52] border neo:border-[#D6AD52] text-[10px] font-extrabold uppercase">
                                  <ShieldCheck className="w-3 h-3" />
                                  Ustaz / Admin
                                </span>
                              )}
                            </h5>
                            {isAdmin && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider border ${
                                  comment.status === 'approved'
                                    ? 'bg-[#013E37] text-white border-[#013E37] neo:bg-[#123D32] neo:text-[#F2D98A] neo:border-[#171717]'
                                    : comment.status === 'rejected'
                                    ? 'bg-[#F04438] text-white border-[#F04438] neo:border-[#171717]'
                                    : 'bg-[#FFEFB3] text-[#013E37] border-[#D6AD52] neo:bg-[#F2D98A] neo:text-[#102C2B] neo:border-[#171717]'
                                }`}
                              >
                                {comment.status}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-[#5C6358] neo:text-[#525856]">
                            {dateStr}
                          </span>
                        </div>
                      </div>

                      {/* Action buttons (Reply / Moderate / Delete) */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => setReplyingTo(replyingTo?.id === comment.id ? null : comment)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FFFDF7] text-[#013E37] border-[#E6DEC8] hover:bg-[#FFEFB3]/70 neo:bg-[#123D32] neo:text-[#D6AD52] border neo:border-[#171717] rounded-lg neo:rounded text-xs font-bold cursor-pointer neo:hover:bg-[#1a5244] transition"
                        >
                          <CornerDownRight className="w-3.5 h-3.5" />
                          <span>Balas</span>
                        </button>

                        {isAdmin && comment.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleModerate(comment.id, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#013E37] text-white border-[#123D32] neo:bg-[#123D32] neo:text-[#F2D98A] border neo:border-[#171717] rounded-lg neo:rounded text-xs font-bold cursor-pointer"
                            title="Setujui komentar"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Setujui</span>
                          </button>
                        )}
                        {isAdmin && comment.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleModerate(comment.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FFEFB3] text-[#013E37] border-[#D6AD52] neo:bg-[#F2D98A] neo:text-[#102C2B] border neo:border-[#171717] rounded-lg neo:rounded text-xs font-bold cursor-pointer"
                            title="Tolak komentar"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        )}

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setCommentToDelete(comment)}
                            className="p-1.5 bg-[#F04438] text-white border border-[#D92D20] neo:border-[#171717] rounded-lg neo:rounded transition cursor-pointer hover:bg-red-700"
                            title="Hapus komentar permanen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-[#182C25] neo:text-[#171717] leading-relaxed pl-0 sm:pl-10 pt-1 sm:pt-0 whitespace-pre-line font-sans">
                      {comment.content}
                    </p>

                    {/* Inline Reply Form */}
                    {replyingTo?.id === comment.id && (
                      <form
                        onSubmit={handleReplySubmit}
                        className="mt-3 p-3.5 bg-[#FFFDF7] border border-[#D6AD52] neo:border-2 neo:border-[#123D32] rounded-xl neo:rounded-md space-y-3 animate-fade-in"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#013E37] neo:text-[#123D32] flex items-center gap-1.5">
                            <CornerDownRight className="w-3.5 h-3.5" />
                            Membalas {comment.authorName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReplyingTo(null)}
                            className="text-xs font-bold text-[#5C6358] hover:text-[#013E37] neo:text-slate-gray neo:hover:text-charcoal cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div>
                          <input
                            type="text"
                            required
                            maxLength={100}
                            value={replyAuthorName}
                            onChange={(e) => setReplyAuthorName(e.target.value)}
                            placeholder="Nama Anda / Kunyah"
                            className="nb-input py-1.5 px-3 text-xs min-h-[36px]"
                          />
                        </div>

                        <div>
                          <textarea
                            required
                            rows={2}
                            maxLength={800}
                            value={replyContent}
                            onChange={(e) => setReplyContent(e.target.value)}
                            placeholder={`Tuliskan balasan untuk ${comment.authorName}...`}
                            className="nb-input p-2.5 text-xs resize-y min-h-[70px]"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReplyingTo(null)}
                            className="nb-btn nb-btn-secondary px-3 py-1.5 text-xs min-h-[32px]"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={replySubmitting}
                            className="nb-btn nb-btn-primary px-4 py-1.5 text-xs min-h-[32px]"
                          >
                            {replySubmitting ? 'Mengirim...' : 'Kirim Balasan'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Child Threaded Replies */}
                  {childReplies.length > 0 && (
                    <div className="pl-4 sm:pl-8 border-l-2 border-[#D6AD52] neo:border-l-3 neo:border-[#123D32] space-y-2.5 pt-1">
                      {childReplies.map((reply) => {
                        const replyDate = new Date(reply.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        });
                        const canDeleteReply = isAdmin || (user && reply.userId === user.uid);
                        const isReplyAdmin = reply.isAdminReply;

                        return (
                          <div
                            key={reply.id}
                            className={`bg-[#FFFDF7] border neo:border-2 ${
                              isReplyAdmin ? 'border-[#D6AD52] neo:border-[#D6AD52]' : 'border-[#E6DEC8] neo:border-slate-300'
                            } rounded-xl neo:rounded-md p-3.5 space-y-2`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-6 h-6 rounded-md neo:rounded ${
                                    isReplyAdmin ? 'bg-[#013E37] text-[#FFEFB3] neo:bg-[#D6AD52] neo:text-charcoal' : 'bg-[#FFEFB3] text-[#013E37] neo:bg-[#123D32] neo:text-[#F2D98A]'
                                  } font-bold text-[10px] flex items-center justify-center uppercase shrink-0`}
                                >
                                  {reply.authorName.charAt(0)}
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-xs text-[#182C25] neo:text-[#171717]">
                                    {reply.authorName}
                                  </span>
                                  {isReplyAdmin && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#013E37] text-[#FFEFB3] border-[#013E37] neo:bg-[#123D32] neo:text-[#D6AD52] border neo:border-[#D6AD52] text-[9px] font-extrabold uppercase">
                                      Ustaz / Admin
                                    </span>
                                  )}
                                  <span className="text-[10px] text-[#5C6358] neo:text-slate-gray">
                                    {replyDate}
                                  </span>
                                </div>
                              </div>

                              {canDeleteReply && (
                                <button
                                  type="button"
                                  onClick={() => setCommentToDelete(reply)}
                                  className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                                  title="Hapus balasan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <p className="text-xs text-[#182C25] neo:text-[#171717] leading-relaxed whitespace-pre-line font-sans pl-8">
                              {reply.content}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD MAIN COMMENT FORM */}
      <div className="pt-6 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] space-y-4">
        <div className="space-y-1">
          <h4 className="text-base sm:text-lg font-bold font-serif text-[#013E37] neo:text-[#171717] flex items-center gap-2">
            <span>Tinggalkan Komentar Pembaca</span>
            <Sparkles className="w-4 h-4 text-[#D6AD52] neo:text-[#D6AD52]" />
          </h4>
          <p className="text-xs text-[#5C6358] neo:text-[#525856] font-sans">
            Sampaikan tanggapan, faedah ilmiah, atau pertanyaan terkait artikel dengan bahasa yang santun dan adab islami.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-[#F04438]/15 border neo:border-2 border-[#F04438] rounded-xl neo:rounded-md text-[#182C25] neo:text-[#171717] text-xs font-bold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F04438]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-[#013E37] neo:bg-[#123D32] border border-[#013E37] neo:border-2 neo:border-[#171717] rounded-xl neo:rounded-md text-white neo:text-[#F0F7F5] text-xs font-bold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#FFEFB3] neo:text-[#F2D98A]" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#171717] mb-1.5">
              Nama Lengkap / Kunyah <span className="text-[#F04438]">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6358] neo:text-[#525856]">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                maxLength={100}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Contoh: Abu Maryam atau Fulanah"
                className="nb-input pl-10 pr-4 py-2.5 min-h-[44px]"
              />
            </div>
            <p className="text-[11px] text-[#5C6358] neo:text-[#525856] mt-1">
              Nama yang akan ditampilkan pada komentar artikel ini (2 - 100 karakter).
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#182C25] neo:text-[#171717]">
                Isi Komentar / Tanggapan <span className="text-[#F04438]">*</span>
              </label>
              <span className={`text-[11px] font-bold ${content.length > 950 ? 'text-[#F04438]' : 'text-[#5C6358] neo:text-[#525856]'}`}>
                {content.length} / 1000 karakter
              </span>
            </div>
            <textarea
              required
              rows={4}
              maxLength={1000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tuliskan tanggapan, faedah ilmiah, atau pertanyaan yang berkaitan dengan artikel ini..."
              className="nb-input p-3.5 resize-y min-h-[110px]"
            />
          </div>

          {/* Moderation Policy Notice */}
          <div className="p-3 bg-[#FAF7F0] neo:bg-[#FAF7F0] rounded-xl neo:rounded-md text-[11px] text-[#182C25] neo:text-[#171717] flex items-start gap-2 border border-[#E6DEC8] neo:border-2 neo:border-[#171717]">
            <Info className="w-4 h-4 text-[#013E37] neo:text-[#123D32] shrink-0 mt-0.5" />
            <span>
              Komentar akan ditinjau oleh tim moderator sebelum dipublikasikan demi menjaga adab, kesopanan, dan fokus pada pembahasan ilmiah.
            </span>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="nb-btn nb-btn-gold px-6 py-3 text-xs sm:text-sm min-h-[44px]"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-charcoal/30 border-t-charcoal rounded-full animate-spin" />
                  <span>Mengirimkan...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Kirim Komentar</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* DELETE CONFIRMATION MODAL */}
      <ConfirmModal
        isOpen={Boolean(commentToDelete)}
        onClose={() => setCommentToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Komentar Pembaca"
        message={`Apakah Anda yakin ingin menghapus komentar dari "${commentToDelete?.authorName}" secara permanen? Jika komentar ini memiliki balasan, seluruh balasan di bawahnya juga akan dihapus.`}
        confirmText="Ya, Hapus Komentar"
        isDangerous={true}
        loading={isDeleting}
      />
    </section>
  );
};
