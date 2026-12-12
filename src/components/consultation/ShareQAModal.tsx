import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Share2,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Send,
  Facebook,
  Twitter,
  Sparkles,
  Lock,
  FileText
} from 'lucide-react';
import { Consultation } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { buildQAShareMessage } from '../../utils/qaHelper';

interface ShareQAModalProps {
  isOpen: boolean;
  onClose: () => void;
  consultation: Consultation | null;
  initialTab?: string;
}

export const ShareQAModal: React.FC<ShareQAModalProps> = ({
  isOpen,
  onClose,
  consultation
}) => {
  const { showToast } = useAuth();
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedFull, setCopiedFull] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setCopiedLink(false);
      setCopiedFull(false);
    }
  }, [isOpen]);

  const shareUrl = useMemo(() => {
    if (!consultation?.id) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://darswithosama.com';
    return `${origin}/qa/${encodeURIComponent(consultation.id)}`;
  }, [consultation?.id]);

  const shareData = useMemo(() => {
    if (!consultation) return { plainText: '', shareUrl: '' };
    return buildQAShareMessage(consultation.content || '', shareUrl);
  }, [consultation, shareUrl]);

  if (!isOpen || !consultation) return null;

  const isEligibleToShare = consultation.category === 'learning' && consultation.isPublished === true;

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast('Tautan pertanyaan berhasil disalin!');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Gagal menyalin tautan.');
    }
  };

  const handleCopyFullMessage = async () => {
    if (!shareData.plainText) return;
    try {
      await navigator.clipboard.writeText(shareData.plainText);
      setCopiedFull(true);
      showToast('Pesan lengkap pertanyaan berhasil disalin!');
      setTimeout(() => setCopiedFull(false), 2500);
    } catch {
      showToast('Gagal menyalin pesan.');
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Tanya Jawab Syar'i — Dars with Osama`,
          text: shareData.plainText,
          url: shareUrl
        });
      } catch {
        // User cancelled share
      }
    } else {
      handleCopyFullMessage();
    }
  };

  const handleShareWhatsApp = () => {
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareData.plainText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareTelegram = () => {
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareData.plainText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareFacebook = () => {
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`, '_blank', 'noopener,noreferrer');
  };

  const handleShareTwitter = () => {
    // Truncate cleanly for Twitter if needed while preserving the core question and URL
    const tweetText = shareData.plainText.length > 250
      ? `${shareData.plainText.slice(0, 240)}...\n\n${shareUrl}`
      : shareData.plainText;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in overflow-y-auto font-sans">
      <div className="relative w-full max-w-lg bg-[#FFFDF7] neo:bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-charcoal rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[6px_6px_0px_#292D2B] overflow-hidden my-auto flex flex-col">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#013E37] neo:bg-[#123D32] text-white border-b border-[#123D32] neo:border-b-2 neo:border-charcoal shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl neo:rounded-md bg-[#FFEFB3]/15 neo:bg-[#16263D] flex items-center justify-center text-[#FFEFB3] neo:text-[#D6AD52] border border-[#D6AD52]/50 neo:border-2 neo:border-[#D6AD52] shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-serif text-white leading-tight">
                Bagikan Pertanyaan
              </h3>
              <p className="text-[11px] text-[#FFEFB3] neo:text-[#D6AD52] font-semibold neo:font-bold">
                Dars with Osama • ILMU • KAJIAN • KITAB
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg neo:rounded-md bg-white/10 neo:bg-[#16263D] hover:bg-white/20 neo:hover:bg-[#D6AD52] text-white neo:text-offwhite neo:hover:text-charcoal border border-white/25 neo:border-[#D6AD52] flex items-center justify-center transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {!isEligibleToShare ? (
            <div className="p-6 bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-charcoal rounded-xl neo:rounded-md text-center space-y-3">
              <div className="w-12 h-12 rounded-xl neo:rounded-md bg-[#FFEFB3] neo:bg-[#D6AD52] border border-[#D6AD52]/60 neo:border-2 neo:border-charcoal text-[#013E37] neo:text-charcoal flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold font-serif text-[#182C25] neo:text-charcoal">
                Privasi Terlindungi: Tidak Dapat Dibagikan ke Publik
              </h4>
              <p className="text-xs text-[#5C6358] neo:text-slate-gray leading-relaxed max-w-md mx-auto">
                {consultation.category === 'private'
                  ? 'Pertanyaan ini merupakan Konsultasi Pribadi. Sesuai kebijakan syariat dan amanah privasi, konsultasi pribadi tidak diizinkan untuk dipublikasikan atau dibagikan ke publik.'
                  : 'Jawaban konsultasi ini belum disetujui / dipublikasikan oleh Admin.'}
              </p>
              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="nb-btn nb-btn-secondary px-5 py-2 text-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6 animate-fade-in">
              {/* Question Preview Card (Strictly excludes title, category, student name, and ID) */}
              <div className="p-4 rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-charcoal space-y-2.5 shadow-xs neo:shadow-[3px_3px_0px_#292D2B]">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-md neo:rounded bg-[#F5DABF]/80 neo:bg-[#123D32] text-[#4A2F17] neo:text-[#D6AD52] border border-[#E0B98E] neo:border-charcoal">
                    ❓ Isi Lengkap Pertanyaan
                  </span>
                  <span className="text-[#013E37] neo:text-[#123D32] font-bold flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#013E37] neo:text-[#D6AD52]" />
                    <span>Jawaban Dibaca Melalui Link</span>
                  </span>
                </div>

                <div className="text-xs text-[#182C25] neo:text-charcoal leading-relaxed font-sans border-l-4 border-[#D6AD52] pl-3 py-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap bg-[#FFFDF7] neo:bg-[#FAF7F0]/60 rounded-r">
                  &quot;{consultation.content}&quot;
                </div>

                <div className="pt-1 text-[11px] font-medium text-[#5C6358] neo:text-charcoal bg-[#FFFDF7] neo:bg-[#FAF7F0] p-2.5 rounded-lg neo:rounded border border-[#E6DEC8] neo:border-charcoal flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#013E37] neo:text-[#D6AD52] shrink-0" />
                  <span>Teks yang dibagikan memuat <strong>seluruh isi pertanyaan</strong> tanpa judul atau identitas penanya. Pembaca cukup membuka link untuk membaca jawaban resmi Ustaz.</span>
                </div>
              </div>

              {/* Direct Link & Message Copy Section */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-charcoal uppercase tracking-wider block">
                    Link Permanen Pertanyaan:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="nb-input w-full px-3.5 py-2.5 text-xs font-mono select-all"
                    />
                    <button
                      onClick={handleCopyLink}
                      className="nb-btn nb-btn-secondary px-3.5 py-2.5 text-xs shrink-0 flex items-center gap-1.5"
                      title="Salin tautan saja"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-[#013E37] neo:text-[#D6AD52]" />
                          <span>Salin Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleCopyFullMessage}
                  className="w-full nb-btn nb-btn-primary py-2.5 px-4 text-xs flex items-center justify-center gap-2 font-bold"
                >
                  {copiedFull ? (
                    <>
                      <Check className="w-4 h-4 text-[#FFEFB3] neo:text-[#D6AD52]" />
                      <span>Pesan Lengkap Tersalin ke Clipboard</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4 text-[#FFEFB3] neo:text-[#D6AD52]" />
                      <span>Salin Pesan Lengkap Siap Kirim</span>
                    </>
                  )}
                </button>
              </div>

              {/* Social Share Buttons Grid */}
              <div className="space-y-2.5">
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-charcoal uppercase tracking-wider block">
                  Bagikan ke Media Sosial & Pesan:
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={handleShareWhatsApp}
                    className="nb-btn nb-btn-primary p-3 text-xs justify-center"
                  >
                    <MessageCircle className="w-4 h-4 text-[#FFEFB3] neo:text-[#D6AD52]" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    onClick={handleShareTelegram}
                    className="nb-btn bg-[#229ED9] neo:bg-[#3478F6] text-white p-3 text-xs justify-center"
                  >
                    <Send className="w-4 h-4 text-white" />
                    <span>Telegram</span>
                  </button>

                  <button
                    onClick={handleShareFacebook}
                    className="nb-btn nb-btn-secondary p-3 text-xs justify-center"
                  >
                    <Facebook className="w-4 h-4 text-[#1877F2] neo:text-[#3478F6]" />
                    <span>Facebook</span>
                  </button>

                  <button
                    onClick={handleShareTwitter}
                    className="nb-btn bg-[#123D32] neo:bg-charcoal text-white p-3 text-xs justify-center"
                  >
                    <Twitter className="w-4 h-4 text-[#FFEFB3] neo:text-[#D6AD52]" />
                    <span>X (Twitter)</span>
                  </button>
                </div>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    onClick={handleNativeShare}
                    className="w-full mt-2 nb-btn nb-btn-secondary py-2.5 px-4 text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#013E37] neo:text-[#D6AD52]" />
                    <span>Gunakan Menu Berbagi Bawaan Perangkat</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#FAF7F0] neo:bg-white border-t border-[#E6DEC8] neo:border-t-2 neo:border-charcoal text-center">
          <button
            type="button"
            onClick={onClose}
            className="nb-btn nb-btn-secondary w-full sm:w-auto px-6 py-2 text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
