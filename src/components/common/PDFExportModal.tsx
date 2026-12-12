import React, { useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  Copy,
  Check,
  X,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import { Consultation, BlogPost } from '../../types';
import {
  buildQAPdfHtml,
  buildArticlePdfHtml,
  exportDocumentToPdf,
  printDocumentViaDialog,
  sanitizePdfFilename,
  stripHtmlToText
} from '../../utils/pdfExportHelper';

interface PDFExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'qa' | 'article';
  qaData?: Consultation | null;
  articleData?: BlogPost | null;
}

export const PDFExportModal: React.FC<PDFExportModalProps> = ({
  isOpen,
  onClose,
  type,
  qaData,
  articleData
}) => {
  const [exporting, setExporting] = useState<boolean>(false);
  const [printing, setPrinting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const title = type === 'qa' ? (qaData?.title || 'Tanya Jawab Syar\'i') : (articleData?.title || 'Artikel');
  const category = type === 'qa' ? (qaData?.category || 'Konsultasi Syar\'i') : (articleData?.category || 'Kajian');
  const filename = sanitizePdfFilename(type === 'qa' ? 'tanya-jawab' : 'artikel', title);

  const getHtmlContent = (): string => {
    if (type === 'qa' && qaData) {
      return buildQAPdfHtml(qaData);
    }
    if (type === 'article' && articleData) {
      return buildArticlePdfHtml(articleData);
    }
    throw new Error('Data konten tidak ditemukan untuk diekspor ke PDF.');
  };

  const handleExportPdf = async () => {
    setErrorMsg(null);
    setDownloadSuccess(false);
    setExporting(true);

    try {
      const html = getHtmlContent();
      await exportDocumentToPdf(html, filename);
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 5000);
    } catch (err: unknown) {
      console.error('PDF Export Error:', err);
      const msg = err instanceof Error ? err.message : 'Terjadi kendala saat menyusun dan mengunduh file PDF.';
      setErrorMsg(msg);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    setErrorMsg(null);
    setPrinting(true);

    try {
      const html = getHtmlContent();
      await printDocumentViaDialog(html, filename);
    } catch (err: unknown) {
      console.error('Print Error:', err);
      const msg = err instanceof Error ? err.message : 'Terjadi kendala saat membuka dialog cetak.';
      setErrorMsg(msg);
    } finally {
      setPrinting(false);
    }
  };

  const handleCopyText = async () => {
    try {
      let fullText = '';
      if (type === 'qa' && qaData) {
        fullText = `DARS WITH OSAMA - ARSIP TANYA JAWAB SYAR'I\n` +
          `Topik: ${qaData.title}\n` +
          `Kategori: ${qaData.category || 'Umum'}\n\n` +
          `PERTANYAAN:\n${stripHtmlToText(qaData.content)}\n\n` +
          `JAWABAN RESMI USTAZ / PEMBIMBING:\n${stripHtmlToText(qaData.replyContent || '')}\n\n` +
          `Sumber: https://darswithosama.com`;
      } else if (type === 'article' && articleData) {
        fullText = `DARS WITH OSAMA - ARTIKEL KAJIAN ILMIAH\n` +
          `Judul: ${articleData.title}\n` +
          `Penulis: ${articleData.authorName || 'Ustaz Osama Nur Samsil'}\n` +
          `Kategori: ${articleData.category || 'Kajian'}\n\n` +
          `${stripHtmlToText(articleData.content)}\n\n` +
          `Sumber: https://darswithosama.com`;
      }

      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg('Gagal menyalin teks ke papan klip.');
    }
  };

  const handleOpenRawPreview = () => {
    try {
      const html = getHtmlContent();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuka pratinjau tab baru.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-xl bg-[#FFFDF7] neo:bg-[#FAF7F0] rounded-2xl neo:rounded-lg border border-[#E6DEC8] neo:border-3 neo:border-[#171717] shadow-xl neo:shadow-[6px_6px_0px_#171717] overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* MODAL HEADER */}
        <div className="p-5 sm:p-6 bg-[#013E37] neo:bg-[#123D32] text-white border-b border-[#123D32] neo:border-b-2 neo:border-[#171717] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl neo:rounded-md bg-[#FFEFB3]/15 neo:bg-[#D6AD52] border border-[#D6AD52]/50 neo:border-2 neo:border-[#171717] flex items-center justify-center text-[#FFEFB3] neo:text-[#123D32] shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FFEFB3] neo:text-[#D6AD52]">
                <Sparkles className="w-3 h-3" />
                <span>Naskah Dokumen Ilmiah A4</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold font-serif-brand text-white">
                Unduh Dokumen PDF
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg neo:rounded-md bg-white/10 hover:bg-white/20 neo:hover:bg-[#D6AD52] neo:hover:text-[#171717] border border-white/20 neo:border-[#D6AD52] flex items-center justify-center text-white/80 hover:text-white transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs text-[#182C25] neo:text-[#171717]">
          
          {/* Document Summary Card */}
          <div className="p-4 rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] space-y-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="px-2.5 py-0.5 rounded-md bg-[#FFEFB3] neo:bg-[#D6AD52] text-[#013E37] neo:text-[#171717] border border-[#D6AD52]/50 neo:border neo:border-[#171717] font-bold">
                {category}
              </span>
              <span className="text-[#5C6358] neo:text-[#525855]">
                Format: <strong className="text-[#182C25] neo:text-[#171717]">A4 (Vektor & Teks Asli)</strong>
              </span>
            </div>

            <h4 className="text-sm font-bold font-serif-brand text-[#182C25] neo:text-[#171717] leading-snug line-clamp-2">
              {title}
            </h4>

            <div className="text-[11px] text-[#5C6358] neo:text-[#525855] space-y-1 pt-2 border-t border-[#E6DEC8] neo:border-[#171717]/15">
              <div className="flex items-center justify-between">
                <span>Nama File Rekomendasi:</span>
                <code className="text-[#013E37] neo:text-[#123D32] font-mono text-[10px] bg-[#FFFDF7] neo:bg-[#FAF7F0] px-1.5 py-0.5 rounded border border-[#E6DEC8] neo:border-[#171717]/40">
                  {filename}
                </code>
              </div>
              <div className="flex items-center gap-1.5 text-[#013E37] neo:text-[#123D32] font-semibold pt-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Teks Arab Amiri berharakat utuh & dapat disalin (bukan gambar raster).</span>
              </div>
            </div>
          </div>

          {/* Success Banner */}
          {downloadSuccess && (
            <div className="p-3.5 rounded-xl neo:rounded-md bg-[#FFEFB3]/70 neo:bg-emerald-50 border border-[#D6AD52]/70 neo:border-2 neo:border-[#171717] text-[#013E37] neo:text-emerald-900 text-xs flex items-center gap-2.5 animate-fade-in">
              <Check className="w-4 h-4 text-[#013E37] neo:text-emerald-600 shrink-0" />
              <div>
                <strong>Berhasil Mengunduh!</strong> Dokumen PDF telah tersimpan di folder Unduhan (Downloads) perangkat Anda.
              </div>
            </div>
          )}

          {/* Error Banner if any */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl neo:rounded-md bg-red-50 border border-red-200 neo:border-2 neo:border-[#F04438] text-red-900 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#F04438] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* User Guide Box */}
          <div className="p-3.5 rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-amber-50 border border-[#E6DEC8] neo:border-2 neo:border-[#171717] text-[11px] text-[#182C25] neo:text-amber-950 leading-relaxed space-y-1">
            <strong className="block font-bold text-[#013E37] neo:text-amber-950">
              💡 Petunjuk Pengunduhan & Pencetakan:
            </strong>
            <p className="text-[#5C6358] neo:text-amber-900">
              Klik <span className="font-bold text-[#013E37] neo:text-[#123D32]">&quot;Unduh File PDF&quot;</span> untuk langsung mengunduh file dokumen asli (.pdf) ke perangkat Anda. Jika Anda ingin mencetak langsung menggunakan mesin printer fisik, gunakan tombol <span className="font-bold">&quot;Cetak&quot;</span>.
            </p>
          </div>

        </div>

        {/* MODAL FOOTER ACTIONS */}
        <div className="p-4 sm:p-5 bg-[#FAF7F0] neo:bg-white border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] flex flex-col sm:flex-row items-center justify-between gap-3">
          
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex-1 sm:flex-initial nb-btn nb-btn-secondary px-3 py-2 text-xs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[#013E37] neo:text-[#D6AD52]" />}
              <span>{copied ? 'Tersalin!' : 'Salin Teks'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={printing || exporting}
              className="nb-btn nb-btn-secondary px-3 py-2 text-xs disabled:opacity-50"
              title="Buka dialog pencetakan printer perangkat"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printing ? 'Membuka...' : 'Cetak'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenRawPreview}
              className="nb-btn nb-btn-secondary px-3 py-2 text-xs"
              title="Pratinjau naskah dokumen pada tab baru"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pratinjau</span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial nb-btn nb-btn-secondary px-4 py-2 text-xs"
            >
              Tutup
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exporting}
              className="flex-1 sm:flex-initial nb-btn nb-btn-primary px-5 py-2 text-xs disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white neo:border-[#D6AD52] border-t-transparent rounded-full animate-spin" />
                  <span>Mengunduh PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-white neo:text-[#D6AD52]" />
                  <span>Unduh File PDF (.pdf)</span>
                </>
              )}
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
