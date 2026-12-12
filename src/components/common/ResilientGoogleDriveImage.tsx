import React, { useState, useEffect, useMemo } from 'react';
import { ExternalLink, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import {
  isGoogleDriveUrl,
  getGoogleDriveImageCandidates,
  getGoogleDriveViewerUrl,
  extractGoogleDriveFileId
} from '../../utils/googleDriveHelper';

export interface ResilientGoogleDriveImageProps {
  src: string;
  alt: string;
  fallbackSrc?: string;
  className?: string;
  imageClassName?: string;
  isAdmin?: boolean;
  showAdminDiagnostic?: boolean;
  aspectRatioClass?: string;
  overflowClass?: string;
  objectFit?: 'cover' | 'contain';
  loading?: 'lazy' | 'eager';
  dataTestId?: string;
  containerStyle?: React.CSSProperties;
  imageStyle?: React.CSSProperties;
  forceFillParent?: boolean;
  onLoadSuccess?: () => void;
  onAllFailed?: () => void;
  onClick?: () => void;
}

/**
 * Resilient image renderer that automatically handles Google Drive links:
 * 1. Converts Google Drive links into high-res direct thumbnail / CDN candidate URLs.
 * 2. Cascades through fallback endpoints if a candidate encounters an error.
 * 3. If all candidates fail (e.g. file is set to Restricted/Private in Google Drive),
 *    renders an informative diagnostic message with guidance on how to set access permissions,
 *    and a direct button to open the file in Google Drive.
 */
export const ResilientGoogleDriveImage: React.FC<ResilientGoogleDriveImageProps> = ({
  src,
  alt,
  fallbackSrc,
  className = '',
  imageClassName = '',
  isAdmin = false,
  showAdminDiagnostic = false,
  aspectRatioClass = 'aspect-video',
  overflowClass = 'overflow-hidden',
  objectFit = 'cover',
  loading = 'lazy',
  dataTestId,
  containerStyle,
  imageStyle,
  forceFillParent = true,
  onLoadSuccess,
  onAllFailed,
  onClick
}) => {
  const isDrive = useMemo(() => isGoogleDriveUrl(src), [src]);
  const fileId = useMemo(() => extractGoogleDriveFileId(src), [src]);

  const candidates = useMemo(() => {
    const list = getGoogleDriveImageCandidates(src);
    // If fallbackSrc is provided and caller is not asking for admin diagnostic, add fallbackSrc to candidate chain
    if (fallbackSrc && fallbackSrc.trim() && !list.includes(fallbackSrc.trim()) && !showAdminDiagnostic && !isAdmin) {
      list.push(fallbackSrc.trim());
    }
    return list;
  }, [src, fallbackSrc, showAdminDiagnostic, isAdmin]);

  const [candidateIndex, setCandidateIndex] = useState<number>(0);
  const [hasFailedAll, setHasFailedAll] = useState<boolean>(false);
  const [hasLoaded, setHasLoaded] = useState<boolean>(false);

  // Reset state whenever the source URL changes
  useEffect(() => {
    setCandidateIndex(0);
    setHasFailedAll(false);
    setHasLoaded(false);
  }, [src]);

  const currentCandidateUrl = candidates[candidateIndex] || '';

  const handleImageError = () => {
    if (candidateIndex + 1 < candidates.length) {
      // Advance to next candidate URL in fallback order
      setCandidateIndex(prev => prev + 1);
    } else {
      // All candidates exhausted
      setHasFailedAll(true);
      onAllFailed?.();
    }
  };

  const handleImageLoad = () => {
    setHasLoaded(true);
    setHasFailedAll(false);
    onLoadSuccess?.();
  };

  // If completely failed to render the image
  if (hasFailedAll || !currentCandidateUrl) {
    const viewerUrl = fileId ? getGoogleDriveViewerUrl(fileId) : src;
    const shouldShowAdminGuidance = isAdmin || showAdminDiagnostic;

    return (
      <div
        data-testid={dataTestId ? `${dataTestId}-fallback` : 'google-drive-image-fallback'}
        onClick={onClick}
        className={`w-full ${aspectRatioClass} flex flex-col items-center justify-center p-3 text-center bg-[#FAF7F0] border border-dashed border-[#D9CEB4] neo:border-2 neo:border-[#D6AD52]/80 text-[#182C25] neo:text-[#292D2B] select-none ${className}`}
      >
        <div className="w-9 h-9 rounded-full bg-[#FFEFB3] neo:bg-[#D6AD52]/20 border border-[#D6AD52]/60 neo:border-[#D6AD52] flex items-center justify-center text-[#013E37] neo:text-[#D6AD52] mb-1.5 shrink-0">
          {isDrive ? <AlertTriangle className="w-4 h-4 text-[#013E37] neo:text-[#C6A75E]" /> : <ImageIcon className="w-4 h-4 text-[#5C6358] neo:text-[#626A66]" />}
        </div>

        {isDrive ? (
          <div className="space-y-1 max-w-[280px]">
            <p className="text-[11px] font-bold neo:font-extrabold text-[#182C25] neo:text-[#292D2B] leading-tight">
              Gambar Google Drive Tidak Dapat Dimuat
            </p>
            {shouldShowAdminGuidance ? (
              <p className="text-[10px] text-[#5C6358] neo:text-[#626A66] leading-tight">
                Pastikan setelan berbagi di Google Drive diatur ke:{' '}
                <strong className="text-[#013E37] neo:text-[#123D32]">
                  &quot;Siapa saja yang memiliki link&quot;
                </strong>{' '}
                (Anyone with the link).
              </p>
            ) : (
              <p className="text-[10px] text-[#5C6358] neo:text-[#626A66] leading-tight line-clamp-2">
                Akses file dibatasi oleh pemilik di Google Drive.
              </p>
            )}

            <div className="pt-1.5 flex items-center justify-center gap-1.5">
              <a
                href={viewerUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg neo:rounded bg-[#013E37] hover:bg-[#123D32] neo:bg-[#243A56] neo:hover:bg-[#345275] text-white neo:text-[#FAF7F0] border border-[#013E37] neo:border-[#D6AD52] text-[10px] font-bold transition shadow-xs"
              >
                <ExternalLink className="w-3 h-3 text-[#FFEFB3] neo:text-[#D6AD52]" />
                <span>Buka di Google Drive</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-[#5C6358] neo:text-[#626A66]">
              Berkas gambar tidak dapat dimuat
            </p>
            <p className="text-[10px] text-[#5C6358]/80 neo:text-[#626A66]/80">
              Periksa kembali tautan berkas
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      style={containerStyle}
      className={`relative ${aspectRatioClass} ${overflowClass} ${className}`}
    >
      <img
        data-testid={dataTestId}
        src={currentCandidateUrl}
        alt={alt}
        loading={loading}
        style={imageStyle}
        onLoad={handleImageLoad}
        onError={handleImageError}
        className={`${forceFillParent ? 'w-full h-full' : ''} ${
          objectFit === 'contain' ? 'object-contain' : 'object-cover'
        } transition-opacity duration-200 ${
          hasLoaded ? 'opacity-100' : 'opacity-80'
        } ${imageClassName}`}
      />
    </div>
  );
};
