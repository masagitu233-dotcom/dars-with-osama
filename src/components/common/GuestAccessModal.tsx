import React, { useEffect } from 'react';
import { Lock, X, LogIn, UserPlus } from 'lucide-react';
import { Course } from '../../types';

interface GuestAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: () => void;
  onRegister: () => void;
  course?: Course | null;
}

export const GuestAccessModal: React.FC<GuestAccessModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  onRegister,
  course
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-lg bg-[#FFFDF7] border border-[#E6DEC8] neo:border-3 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[6px_6px_0px_#292D2B] p-6 sm:p-8 text-[#182C25] neo:text-[#292D2B] overflow-hidden animate-modal-in">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-[#5C6358] neo:text-[#292D2B] hover:bg-[#FAF7F0] rounded-lg neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header Icon & Title */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl neo:rounded-md bg-[#013E37] neo:bg-[#123D32] border border-[#013E37] neo:border-2 neo:border-[#292D2B] text-[#FFEFB3] neo:text-[#D6AD52] shadow-sm neo:shadow-[3px_3px_0px_#292D2B]">
            <Lock className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl sm:text-2xl font-bold neo:font-extrabold font-serif-brand text-[#182C25] neo:text-[#292D2B]">
              Silakan Masuk ke Akun Dars with Osama
            </h3>
            <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#292D2B]/80 leading-relaxed max-w-md mx-auto font-medium">
              Silakan masuk ke akun Dars with Osama untuk mulai belajar, memutar video syarah lengkap, menyimak naskah kajian, dan mengikuti kuis evaluasi.
            </p>
          </div>
        </div>

        {/* Optional Course Card Preview */}
        {course && (
          <div className="mt-5 p-3.5 bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] rounded-xl neo:rounded-md flex items-center gap-3 text-left shadow-xs neo:shadow-[3px_3px_0px_#292D2B]">
            <img
              src={course.coverImageUrl || 'https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format&fit=crop&w=400&q=80'}
              alt={course.title}
              className="w-16 h-16 rounded-lg neo:rounded-md object-cover border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold neo:font-extrabold text-[#013E37] neo:text-[#123D32] tracking-wider">
                Materi Dikerjakan
              </span>
              <h4 className="text-xs sm:text-sm font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B] truncate font-sans">
                {course.title}
              </h4>
              {course.titleAr && (
                <p className="text-xs text-[#013E37] neo:text-[#123D32] font-amiri font-bold truncate" dir="rtl">
                  {course.titleAr}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Main Action Buttons */}
        <div className="mt-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={onLogin}
              className="w-full py-3.5 px-4 nb-btn nb-btn-primary text-xs sm:text-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk</span>
            </button>

            <button
              onClick={onRegister}
              className="w-full py-3.5 px-4 nb-btn nb-btn-gold text-xs sm:text-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span>Daftar Akun</span>
            </button>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 text-xs font-bold neo:font-extrabold text-[#5C6358] neo:text-[#292D2B]/75 hover:text-[#013E37] neo:hover:text-[#292D2B] transition cursor-pointer"
          >
            Kembali ke Katalog Pembelajaran
          </button>
        </div>
      </div>
    </div>
  );
};
