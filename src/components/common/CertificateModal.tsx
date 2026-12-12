import React, { useEffect, useRef } from 'react';
import { X, Award, Printer, CheckCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Course } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface CertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  course: Course;
  completionDate?: string;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  isOpen,
  onClose,
  course,
  completionDate = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}) => {
  const { userProfile, user } = useAuth();
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const studentName = userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Penuntut Ilmu';
  const certId = `CERT-${course.id.substring(0, 8).toUpperCase()}-${(user?.uid || 'GUEST').substring(0, 6).toUpperCase()}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-[#0B2E28]/65 neo:bg-black/80 backdrop-blur-[2px] neo:backdrop-blur-none overflow-y-auto animate-fade-in">
      <div className="relative w-full max-w-4xl bg-[#FFFDF7] border border-[#E6DEC8] neo:border-3 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[8px_8px_0px_#292D2B] flex flex-col my-auto overflow-hidden">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#013E37] neo:bg-[#123D32] border-b border-[#123D32] neo:border-b-2 neo:border-[#292D2B] text-white">
          <div className="flex items-center gap-2 text-[#D6AD52]">
            <Award className="w-5 h-5" />
            <span className="font-bold neo:font-extrabold text-sm md:text-base text-white">
              Sertifikat Kelulusan &amp; Pengakuan Studi
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="nb-btn nb-btn-gold px-4 py-2 text-xs md:text-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-white hover:bg-[#F04438] rounded-lg neo:rounded-md border border-white/25 neo:border-2 neo:border-[#D6AD52] transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Canvas Area */}
        <div className="p-4 md:p-8 bg-[#FFF3D5] neo:bg-[#FAF7F0] flex justify-center">
          <div
            ref={printRef}
            className="w-full max-w-3xl bg-[#FAF7F0] text-[#292D2B] p-8 md:p-12 rounded-xl neo:rounded-md shadow-md neo:shadow-[6px_6px_0px_#292D2B] relative border-[8px] border-[#013E37] neo:border-[#123D32] outline outline-2 outline-[#D6AD52] font-serif"
            style={{ minHeight: '520px' }}
          >
            {/* Corner Ornaments */}
            <div className="absolute top-2 left-2 text-[#D6AD52] text-xl select-none">⚜</div>
            <div className="absolute top-2 right-2 text-[#D6AD52] text-xl select-none">⚜</div>
            <div className="absolute bottom-2 left-2 text-[#D6AD52] text-xl select-none">⚜</div>
            <div className="absolute bottom-2 right-2 text-[#D6AD52] text-xl select-none">⚜</div>

            {/* Top Basmalah & Header */}
            <div className="text-center space-y-2">
              <p className="font-amiri text-2xl md:text-3xl text-[#013E37] neo:text-[#123D32] font-bold tracking-wide">
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </p>
              <div className="flex items-center justify-center gap-2 text-[#123D32] neo:text-[#D6AD52] uppercase tracking-widest text-xs font-sans font-bold neo:font-extrabold">
                <span>✦</span>
                <span>Dars with Osama</span>
                <span>✦</span>
              </div>
              <h2 className="text-2xl md:text-4xl font-amiri font-bold text-[#182C25] neo:text-[#292D2B] pt-1">
                شَهَادَةُ إِتْمَامِ مُقَرَّرٍ عِلْمِيّ
              </h2>
              <p className="text-xs uppercase tracking-wider text-[#5C6358] neo:text-[#292D2B]/75 font-sans font-bold neo:font-extrabold">
                CERTIFICATE OF COURSE COMPLETION
              </p>
            </div>

            {/* Divider Line */}
            <div className="my-6 flex items-center justify-center">
              <div className="h-[2px] bg-[#D6AD52] neo:bg-[#292D2B] w-48"></div>
            </div>

            {/* Body */}
            <div className="text-center space-y-4 my-6">
              <p className="text-[#182C25] neo:text-[#292D2B] text-sm md:text-base font-sans font-medium">
                Dengan memohon taufiq kepada Allah Ta&apos;ala, kami menerangkan bahwa:
              </p>

              <div className="py-2">
                <h3 className="text-2xl md:text-3xl font-extrabold text-[#013E37] neo:text-[#123D32] underline decoration-[#D6AD52] decoration-3 underline-offset-8">
                  {studentName}
                </h3>
              </div>

              <p className="text-[#182C25] neo:text-[#292D2B] text-sm md:text-base font-sans max-w-xl mx-auto leading-relaxed font-medium">
                Telah berhasil menyelesaikan seluruh rangkaian sesi pembelajaran serta lulus evaluasi kuis dalam program studi:
              </p>

              <div className="bg-[#FFFDF7] neo:bg-white border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] shadow-xs neo:shadow-[4px_4px_0px_#292D2B] rounded-xl neo:rounded-md p-4 max-w-lg mx-auto">
                <p className="text-lg md:text-xl font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B] font-sans">
                  {course.title}
                </p>
                {course.titleAr && (
                  <p className="text-xl md:text-2xl font-amiri font-bold text-[#013E37] neo:text-[#123D32] mt-1">
                    {course.titleAr}
                  </p>
                )}
                <p className="text-xs text-[#5C6358] neo:text-[#292D2B]/80 font-sans font-bold mt-1">
                  Pensyarah: {course.instructor}
                </p>
              </div>
            </div>

            {/* Signatures & Verification */}
            <div className="mt-10 pt-6 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/20 flex flex-col md:flex-row items-center justify-between text-xs text-[#182C25] neo:text-[#292D2B] font-sans gap-6">
              <div className="text-left space-y-1">
                <p className="font-bold neo:font-extrabold">Nomor Verifikasi:</p>
                <code className="text-xs font-mono font-bold text-[#013E37] neo:text-[#123D32] bg-[#FFFDF7] neo:bg-white px-2 py-0.5 rounded neo:rounded-sm border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B]">
                  {certId}
                </code>
                <p className="text-[11px] font-semibold text-[#5C6358] neo:text-[#292D2B]/75">Tanggal Selesai: {completionDate}</p>
              </div>

              {/* Seal Graphic */}
              <div className="flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-xl neo:rounded-md bg-[#013E37] neo:bg-[#D6AD52] border border-[#D6AD52] neo:border-2 neo:border-[#292D2B] shadow-sm neo:shadow-[3px_3px_0px_#292D2B] flex items-center justify-center text-[#FFEFB3] neo:text-[#292D2B]">
                  <Award className="w-8 h-8" />
                </div>
                <span className="text-[10px] font-bold neo:font-extrabold text-[#013E37] neo:text-[#123D32] uppercase tracking-wider mt-1">
                  VERIFIED PASS
                </span>
              </div>

              <div className="text-right space-y-1">
                <p className="font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B]">Majelis Keilmuan &amp; Penguji</p>
                <p className="font-amiri text-base text-[#013E37] neo:text-[#123D32] font-bold">لجنة التعليم والتأهيل العلمي</p>
                <p className="text-[11px] font-semibold text-[#5C6358] neo:text-[#292D2B]/75">Dars with Osama Online</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 bg-[#FAF7F0] border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B] text-[#182C25] neo:text-[#292D2B] text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
            Tersimpan secara resmi dalam akun Anda.
          </span>
          <span className="text-[#5C6358] neo:text-[#292D2B]/70">
            Gunakan dialog cetak peramban untuk menyimpan sebagai PDF fisik
          </span>
        </div>
      </div>
    </div>
  );
};
