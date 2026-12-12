import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, Database, ShieldCheck, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  formatDisruptionMessage,
  getRemainingCooldownSeconds,
  DEFAULT_RETRY_COOLDOWN_SECONDS
} from '../../utils/serviceDisruptionHelper';

export interface ServiceDisruptionBannerProps {
  category?: string;
  code?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  cooldownSeconds?: number;
  lastAttemptTimestamp?: number;
  mode?: 'full' | 'banner';
  hasExistingData?: boolean;
  customTitle?: string;
  customMessage?: string;
}

export const ServiceDisruptionBanner: React.FC<ServiceDisruptionBannerProps> = ({
  category,
  code,
  onRetry,
  isRetrying = false,
  cooldownSeconds = DEFAULT_RETRY_COOLDOWN_SECONDS,
  lastAttemptTimestamp = 0,
  mode = 'full',
  customTitle,
  customMessage
}) => {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [remainingCooldown, setRemainingCooldown] = useState<number>(() =>
    getRemainingCooldownSeconds(lastAttemptTimestamp, cooldownSeconds)
  );

  useEffect(() => {
    const updateCooldown = () => {
      const remaining = getRemainingCooldownSeconds(lastAttemptTimestamp, cooldownSeconds);
      setRemainingCooldown(remaining);
    };

    updateCooldown();
    const interval = setInterval(updateCooldown, 1000);
    return () => clearInterval(interval);
  }, [lastAttemptTimestamp, cooldownSeconds]);

  // DILARANG menampilkan peringatan kuota, status kuota habis, pesan antrean sinkronisasi,
  // dan istilah teknis terkait IndexedDB atau cache Firestore kepada pengunjung umum maupun siswa.
  if (authLoading || !user || !isAdmin) {
    return null;
  }

  const info = formatDisruptionMessage(category, code);
  const displayTitle = customTitle || info.title;
  const displayMessage = customMessage || info.message;
  const isCooldownActive = remainingCooldown > 0;

  const handleRetryClick = () => {
    if (isCooldownActive || isRetrying) return;
    if (onRetry) {
      onRetry();
    }
  };

  if (mode === 'full') {
    return (
      <div
        className="max-w-2xl mx-auto my-8 p-6 sm:p-8 bg-[#FFFDF7] border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] rounded-2xl neo:rounded-lg shadow-sm neo:shadow-[5px_5px_0px_#292D2B] text-[#182C25] neo:text-[#292D2B] space-y-5"
      >
        <div className="flex items-start gap-4">
          <div className="p-3 bg-[#FFEFB3] neo:bg-[#D6AD52] border border-[#D6AD52]/60 neo:border-2 neo:border-[#292D2B] rounded-xl neo:rounded-md text-[#013E37] neo:text-[#292D2B] shrink-0 shadow-xs neo:shadow-[2px_2px_0px_#292D2B]">
            {info.isQuota ? (
              <Database className="w-7 h-7" />
            ) : info.category === 'network-or-domain-blocked' ? (
              <WifiOff className="w-7 h-7" />
            ) : (
              <AlertTriangle className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="nb-badge bg-[#FFEFB3] neo:bg-[#D6AD52] text-[#013E37] neo:text-[#292D2B]">
                {info.isQuota ? 'Batas Kuota Tercapai' : 'Kendala Server / Jaringan'}
              </span>
              {code && (
                <span className="text-[10px] font-mono font-bold text-[#5C6358] neo:text-[#292D2B]/70">
                  [{code}]
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B] font-serif-brand">
              {displayTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#292D2B]/80 leading-relaxed font-medium">
              {displayMessage}
            </p>
          </div>
        </div>

        {/* REASSURANCE BADGE */}
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl neo:rounded-md bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] text-xs text-[#182C25] neo:text-[#292D2B]">
          <ShieldCheck className="w-4 h-4 text-[#013E37] neo:text-[#123D32] shrink-0" />
          <span>
            <strong>Keamanan Data:</strong> Data artikel, kurikulum, dan akun Anda tetap aman tersimpan di Google Cloud Firestore.
          </span>
        </div>

        {/* RETRY CONTROLS */}
        {onRetry && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/15">
            <span className="text-[11px] font-semibold text-[#5C6358] neo:text-[#292D2B]/70">
              {isCooldownActive
                ? `Jeda permintaan untuk mencegah beban berlebih (${remainingCooldown} dtk tersisa)`
                : 'Siap untuk mencoba menyinkronkan data kembali'}
            </span>

            <button
              onClick={handleRetryClick}
              disabled={isCooldownActive || isRetrying}
              className="nb-btn nb-btn-primary px-5 py-2.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              <span>
                {isRetrying
                  ? 'Menyinkronkan...'
                  : isCooldownActive
                  ? `Coba Lagi (${remainingCooldown}s)`
                  : 'Coba Lagi'}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="p-3.5 sm:p-4 rounded-xl neo:rounded-md bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] text-[#182C25] neo:text-[#292D2B] shadow-xs neo:shadow-[4px_4px_0px_#292D2B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6"
    >
      <div className="flex items-center gap-3">
        <div className="p-2 bg-[#FFEFB3] neo:bg-[#D6AD52] border border-[#D6AD52]/60 neo:border-2 neo:border-[#292D2B] rounded-lg neo:rounded-md text-[#013E37] neo:text-[#292D2B] shrink-0">
          <Database className="w-4 h-4" />
        </div>
        <div className="text-xs space-y-0.5">
          <div className="font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B] flex items-center gap-2">
            <span>{displayTitle}</span>
            <span className="text-[10px] font-bold neo:font-extrabold px-2 py-0.5 rounded neo:rounded-sm bg-[#013E37] neo:bg-[#123D32] text-[#FFEFB3] neo:text-[#D6AD52] border border-[#013E37] neo:border-[#292D2B]">
              Data Tersimpan di Memori
            </span>
          </div>
          <p className="text-[#5C6358] neo:text-[#292D2B]/80 line-clamp-1 sm:line-clamp-none font-medium">
            {displayMessage}
          </p>
        </div>
      </div>

      {onRetry && (
        <button
          onClick={handleRetryClick}
          disabled={isCooldownActive || isRetrying}
          className="shrink-0 nb-btn nb-btn-gold px-3.5 py-1.5 text-xs"
        >
          <RefreshCw className={`w-3 h-3 ${isRetrying ? 'animate-spin' : ''}`} />
          <span>
            {isRetrying
              ? 'Memuat...'
              : isCooldownActive
              ? `Coba Lagi (${remainingCooldown}s)`
              : 'Coba Lagi'}
          </span>
        </button>
      )}
    </div>
  );
};
