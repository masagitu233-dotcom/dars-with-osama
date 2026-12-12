import React, { useEffect } from 'react';
import { LogOut, X } from 'lucide-react';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  loading?: boolean;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  loading = false
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-md bg-[#FFFDF7] border border-[#E6DEC8] neo:border-3 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-xl neo:shadow-[6px_6px_0px_#292D2B] p-6 sm:p-8 text-[#182C25] neo:text-[#292D2B] overflow-hidden animate-modal-in">
        {/* Close Button */}
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute top-4 right-4 p-1.5 text-[#5C6358] neo:text-[#292D2B] hover:bg-[#FAF7F0] rounded-lg neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header Icon */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl neo:rounded-md bg-red-50 neo:bg-[#F04438] border border-red-200 neo:border-2 neo:border-[#292D2B] text-[#F04438] neo:text-white shadow-xs neo:shadow-[3px_3px_0px_#292D2B]">
            <LogOut className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl sm:text-2xl font-bold neo:font-extrabold font-serif-brand text-[#182C25] neo:text-[#292D2B]">
              Yakin ingin keluar?
            </h3>
            <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#292D2B]/80 leading-relaxed font-medium">
              Anda akan keluar dari akun Dars with Osama. Riwayat progres dan nilai kuis Anda tetap tersimpan aman.
            </p>
          </div>
        </div>

        {/* Buttons */}
        <div className="mt-7 flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:flex-1 py-3 px-4 nb-btn nb-btn-secondary text-xs sm:text-sm"
          >
            Batal
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="w-full sm:flex-1 py-3 px-4 nb-btn nb-btn-danger text-xs sm:text-sm"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <LogOut className="w-4 h-4" />
                <span>Ya, Keluar</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
