import React from 'react';
import { AlertTriangle, Trash2, X, RefreshCw } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  itemName?: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
  loading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  itemName,
  message,
  confirmText = 'Hapus Permanen',
  cancelText = 'Batal',
  isDangerous = true,
  loading = false
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-80 flex items-center justify-center p-4 bg-[#0B2E28]/60 neo:bg-black/75 backdrop-blur-[2px] neo:backdrop-blur-none animate-fade-in">
      <div
        className="bg-[#FFFDF7] border border-[#E6DEC8] neo:border-3 neo:border-[#171717] rounded-2xl neo:rounded-lg p-6 sm:p-7 max-w-md w-full text-[#182C25] neo:text-[#171717] shadow-xl neo:shadow-[6px_6px_0px_#171717] space-y-5 animate-modal-in"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]/15 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl neo:rounded-md flex items-center justify-center shrink-0 border neo:border-2 shadow-xs neo:shadow-[2px_2px_0px_#171717] ${
                isDangerous
                  ? 'bg-red-50 neo:bg-[#F04438] text-[#F04438] neo:text-white border-red-200 neo:border-[#171717]'
                  : 'bg-[#FFEFB3] neo:bg-[#D9AC45] text-[#013E37] neo:text-[#171717] border-[#D6AD52]/60 neo:border-[#171717]'
              }`}
            >
              {isDangerous ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] font-serif-brand">
                {title}
              </h3>
              <p className="text-xs font-semibold neo:font-bold text-[#5C6358] neo:text-[#171717]/65">
                Konfirmasi Operasi Cloud Firestore
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            className="p-1.5 text-[#5C6358] neo:text-[#171717] hover:bg-[#FAF7F0] neo:hover:bg-[#F8F3E8] rounded-lg neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717] transition disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {itemName && (
          <div className="p-3 bg-[#FAF7F0] neo:bg-[#F8F3E8] border border-[#E6DEC8] neo:border-2 neo:border-[#171717] rounded-xl neo:rounded-md space-y-1">
            <span className="text-[10px] uppercase font-bold neo:font-extrabold tracking-wider text-[#013E37] neo:text-[#06251D]">
              Target Dokumen:
            </span>
            <p className="font-bold text-sm text-[#182C25] neo:text-[#171717] line-clamp-2">
              {itemName}
            </p>
          </div>
        )}

        <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#171717]/85 leading-relaxed font-medium">
          {message ||
            'Apakah Anda yakin ingin menghapus data ini secara permanen dari Cloud Firestore? Tindakan ini tidak dapat dibatalkan.'}
        </p>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717]/15">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="nb-btn nb-btn-secondary px-4 py-2.5 text-xs"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`nb-btn px-5 py-2.5 text-xs ${
              isDangerous ? 'nb-btn-danger' : 'nb-btn-primary'
            }`}
          >
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Menghapus...' : confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
