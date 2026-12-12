import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, AlertTriangle, X, ArrowRight, RotateCcw } from 'lucide-react';
import { Session, Quiz } from '../../types';
import { SessionQuizStatus } from '../../utils/quizFlowHelper';

interface QuizRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToQuiz: () => void;
  blockingSession?: Session | null;
  blockingQuiz?: Quiz | null;
  quizStatus?: SessionQuizStatus | null;
}

export const QuizRequiredModal: React.FC<QuizRequiredModalProps> = ({
  isOpen,
  onClose,
  onGoToQuiz,
  blockingSession,
  blockingQuiz,
  quizStatus
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isFailed = quizStatus?.status === 'failed';

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-required-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#FFFDF7] border border-[#E6DEC8] rounded-2xl shadow-xl neo:border-2 neo:border-[#292D2B] neo:rounded-lg neo:shadow-[8px_8px_0px_#292D2B] p-5 sm:p-6 space-y-5 animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#292D2B]/15 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg neo:rounded-md bg-[#FFEFB3] border border-[#D6AD52]/60 text-[#013E37] neo:bg-[#D6AD52] neo:border-2 neo:border-[#292D2B] flex items-center justify-center neo:text-[#123D32] shrink-0 neo:shadow-[2px_2px_0px_#292D2B]">
              {isFailed ? (
                <RotateCcw className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3
                id="quiz-required-title"
                className="font-extrabold text-base sm:text-lg text-[#013E37] neo:text-[#292D2B] font-serif-brand leading-tight"
              >
                Kuis Sesi Sebelumnya Belum Selesai
              </h3>
              <p className="text-xs text-[#5C6358] neo:text-[#626A66]">
                Kewajiban Evaluasi Pemahaman Materi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5C6358] hover:text-[#013E37] hover:bg-[#FAF7F0] border border-transparent hover:border-[#E6DEC8] neo:text-[#626A66] neo:hover:text-[#292D2B] neo:hover:bg-[#FAF7F0] neo:hover:border-[#292D2B] transition cursor-pointer"
            aria-label="Tutup peringatan dan tetap di sesi ini"
            title="Tutup (Tetap di Sesi Ini)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Friendly Message Body */}
        <div className="space-y-3.5 text-xs sm:text-sm">
          <p className="text-[#182C25] neo:text-[#292D2B] font-medium leading-relaxed">
            Anda masih memiliki kuis yang belum dikerjakan pada sesi sebelumnya. Silakan kerjakan kuis tersebut terlebih dahulu agar dapat melanjutkan pembelajaran.
          </p>

          {blockingSession && (
            <div className="p-3.5 bg-[#FAF7F0] border border-[#E6DEC8] rounded-xl neo:border-2 neo:border-[#292D2B]/25 neo:rounded-md space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#013E37] neo:text-[#123D32] uppercase tracking-wider text-[11px]">
                  Kuis Yang Belum Diselesaikan:
                </span>
                {quizStatus && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      isFailed
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : 'bg-red-50 text-red-800 border-red-300'
                    }`}
                  >
                    {isFailed ? 'Belum Lulus' : 'Belum Dikerjakan'}
                  </span>
                )}
              </div>

              <p className="font-extrabold text-sm text-[#182C25] neo:text-[#292D2B]">
                {blockingSession.title}
              </p>

              {blockingSession.titleAr && (
                <p className="font-amiri text-sm font-bold text-[#013E37] neo:text-[#123D32]" dir="rtl">
                  {blockingSession.titleAr}
                </p>
              )}

              {quizStatus && isFailed && (
                <p className="text-xs text-amber-900 font-semibold pt-1">
                  Nilai terbaik: {quizStatus.bestScore}% (Batas kelulusan minimum: {quizStatus.passingScore}%)
                </p>
              )}

              {blockingQuiz?.title && (
                <p className="text-[11px] text-[#5C6358] neo:text-[#626A66]">
                  Judul Kuis: <span className="font-semibold">{blockingQuiz.title}</span>
                </p>
              )}
            </div>
          )}

          <p className="text-[11px] text-[#5C6358] neo:text-[#626A66] italic leading-normal">
            Catatan: Posisi belajar Anda saat ini tetap aman. Anda dapat memilih untuk mengerjakan kuis sekarang atau tetap di sesi ini untuk mengulang materi.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/15">
          <button
            type="button"
            onClick={onClose}
            className="nb-btn nb-btn-secondary px-4 py-2.5 text-xs font-bold justify-center"
          >
            Tetap di Sesi Ini
          </button>

          <button
            type="button"
            onClick={onGoToQuiz}
            className="nb-btn nb-btn-gold px-4 py-2.5 text-xs font-extrabold justify-center flex items-center gap-1.5"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Kerjakan Kuis Sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
