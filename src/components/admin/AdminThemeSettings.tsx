import React, { useEffect, useState } from 'react';
import {
  Palette,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  LayoutTemplate,
  ShieldCheck,
  Clock
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_SITE_THEME,
  SITE_THEMES,
  SITE_THEME_LIST
} from '../../utils/themeConfig';
import { SiteThemeId } from '../../types';

const THEME_SWATCHES: Record<SiteThemeId, Array<{ label: string; hex: string; bgClass: string }>> = {
  'elegant-minimalist': [
    { label: 'Canvas Utama', hex: '#FFF3D5', bgClass: 'bg-[#FFF3D5]' },
    { label: 'Kartu Lembut', hex: '#FFFDF7', bgClass: 'bg-[#FFFDF7]' },
    { label: 'Zamrud Utama', hex: '#013E37', bgClass: 'bg-[#013E37]' },
    { label: 'Aksen Kuning', hex: '#FFEFB3', bgClass: 'bg-[#FFEFB3]' },
    { label: 'Aksen Emas', hex: '#D6AD52', bgClass: 'bg-[#D6AD52]' }
  ],
  'neo-brutalist': [
    { label: 'Grid Krem', hex: '#FFF3D5', bgClass: 'bg-[#FFF3D5]' },
    { label: 'Zamrud Hero', hex: '#013E37', bgClass: 'bg-[#013E37]' },
    { label: 'Kuning Aksen', hex: '#FFEFB3', bgClass: 'bg-[#FFEFB3]' },
    { label: 'Hijau Hutan', hex: '#123D32', bgClass: 'bg-[#123D32]' },
    { label: 'Border Tegas', hex: '#171717', bgClass: 'bg-[#171717]' }
  ]
};

export const AdminThemeSettings: React.FC = () => {
  const {
    siteTheme,
    appearanceSettings,
    appearanceLoading,
    appearanceError,
    updateSiteTheme
  } = useTheme();
  const { user, userProfile, showToast } = useAuth();

  const [selectedTheme, setSelectedTheme] = useState<SiteThemeId>(siteTheme || DEFAULT_SITE_THEME);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!saving) {
      setSelectedTheme(siteTheme || DEFAULT_SITE_THEME);
    }
  }, [siteTheme, saving]);

  const activeDefinition = SITE_THEMES[siteTheme || DEFAULT_SITE_THEME];
  const hasPendingChange = selectedTheme !== siteTheme;

  const handleSaveTheme = async (targetTheme: SiteThemeId = selectedTheme) => {
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const saved = await updateSiteTheme(targetTheme, {
        uid: user?.uid || userProfile?.id || '',
        email: user?.email || userProfile?.email || ''
      });
      setSelectedTheme(saved.theme);
      const themeName = SITE_THEMES[saved.theme].name;
      const msg = `Tema global berhasil diubah ke "${themeName}" dan langsung aktif untuk seluruh pengunjung.`;
      setSaveSuccess(msg);
      showToast(msg);
    } catch (err: any) {
      const msg = err?.message || 'Gagal menyimpan pengaturan tampilan ke server.';
      setSaveError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setSelectedTheme(DEFAULT_SITE_THEME);
    if (siteTheme !== DEFAULT_SITE_THEME) {
      handleSaveTheme(DEFAULT_SITE_THEME);
    }
  };

  const formatUpdatedAt = (iso?: string) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in" data-testid="admin-theme-settings">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#013E37] neo:text-[#171717] font-serif-brand flex items-center gap-2.5">
            <span className="p-2 rounded-lg neo:rounded-md bg-[#FFEFB3] neo:bg-[#D6AD52] text-[#013E37] neo:text-[#171717] border border-[#D6AD52]/60 neo:border-2 neo:border-[#171717]">
              <Palette className="w-5 h-5" />
            </span>
            <span>Pengaturan Tampilan Website</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#525855] mt-1 font-medium">
            Pilih tema desain global yang diterapkan untuk seluruh halaman publik, halaman santri, dan dashboard Dars with Osama.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg neo:rounded-md bg-[#FFEFB3]/70 neo:bg-[#FAF7F0] border border-[#D6AD52]/55 neo:border-2 neo:border-[#171717] text-xs font-bold text-[#013E37] neo:text-[#123D32] self-start sm:self-auto shrink-0">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Kontrol Eksklusif Admin</span>
        </div>
      </div>

      {/* Active Global Theme Status Banner */}
      <div
        data-testid="active-theme-status-banner"
        className="nb-card p-4 sm:p-5 bg-[#FFFDF7] neo:bg-[#FAF7F0] flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="p-2.5 rounded-xl neo:rounded-md bg-[#013E37] neo:bg-[#123D32] text-[#FFEFB3] border border-[#123D32] neo:border-2 neo:border-[#171717] shrink-0">
            <LayoutTemplate className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6358] neo:text-[#525855]">
                Tema Aktif Saat Ini:
              </span>
              <span
                data-testid="active-theme-name"
                className="text-sm font-extrabold text-[#013E37] neo:text-[#123D32]"
              >
                {activeDefinition.name}
              </span>
              <span className="px-2 py-0.5 rounded-md neo:rounded-sm text-[10px] font-bold uppercase tracking-wider bg-[#FFEFB3] neo:bg-[#D6AD52] text-[#013E37] neo:text-[#171717] border border-[#D6AD52]/60 neo:border-[#171717]">
                {activeDefinition.badge}
              </span>
            </div>
            <p className="text-xs text-[#5C6358] neo:text-[#525855]">
              {activeDefinition.tagline}
            </p>
            {appearanceSettings?.updatedAt && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5C6358] neo:text-[#525855] pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Terakhir disimpan: {formatUpdatedAt(appearanceSettings.updatedAt)}
                </span>
                {appearanceSettings.updatedByEmail && (
                  <span>oleh {appearanceSettings.updatedByEmail}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {appearanceLoading && (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6358] neo:text-[#525855] shrink-0">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Menyinkronkan tema...</span>
          </div>
        )}
      </div>

      {/* Sync / Error Notice */}
      {appearanceError && (
        <div className="p-3.5 rounded-xl neo:rounded-md bg-[#FFF8EB] border border-[#F59E0B]/40 neo:border-2 neo:border-[#171717] text-xs font-semibold text-[#92400E] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Catatan sinkronisasi: {appearanceError}. Tema lokal aktif tetap digunakan.</span>
        </div>
      )}

      {saveError && (
        <div
          data-testid="theme-save-error"
          className="p-3.5 rounded-xl neo:rounded-md bg-[#FEF3F2] border border-[#F04438]/40 neo:border-2 neo:border-[#171717] text-xs font-bold text-[#B42318] flex items-center gap-2.5 animate-fade-in"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div
          data-testid="theme-save-success"
          className="p-3.5 rounded-xl neo:rounded-md bg-[#ECFDF5] border border-[#10B981]/40 neo:border-2 neo:border-[#171717] text-xs font-bold text-[#065F46] flex items-center gap-2.5 animate-fade-in"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* Dual Theme Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {SITE_THEME_LIST.map((themeDef) => {
          const isSelected = selectedTheme === themeDef.id;
          const isLiveActive = siteTheme === themeDef.id;
          const isElegant = themeDef.id === 'elegant-minimalist';
          const swatches = THEME_SWATCHES[themeDef.id];

          return (
            <button
              key={themeDef.id}
              type="button"
              data-testid={`theme-option-${themeDef.id}`}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedTheme(themeDef.id);
                setSaveSuccess(null);
                setSaveError(null);
              }}
              className={`text-left w-full p-5 rounded-2xl neo:rounded-md transition-all cursor-pointer flex flex-col justify-between gap-4 border ${
                isSelected
                  ? 'bg-[#FFFDF7] border-2 border-[#013E37] neo:border-[#171717] ring-4 ring-[#FFEFB3]/70 neo:ring-0 shadow-md neo:shadow-[6px_6px_0px_#171717]'
                  : 'bg-[#FFFDF7]/85 neo:bg-white border-[#E6DEC8] neo:border-2 neo:border-[#171717]/60 hover:border-[#D6AD52] neo:hover:border-[#171717] shadow-xs neo:shadow-[3px_3px_0px_#171717]'
              }`}
            >
              <div className="space-y-4 w-full">
                {/* Visual Wireframe Preview (Pure Tailwind Classes representing each theme) */}
                {isElegant ? (
                  <div className="w-full p-3.5 rounded-xl bg-[#FFF3D5] border border-[#E6DEC8] space-y-2.5">
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FFFDF7] border border-[#E6DEC8]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-md bg-[#013E37]" />
                        <span className="w-16 h-2 rounded-full bg-[#182C25]/80" />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-8 h-2 rounded-full bg-[#D6AD52]" />
                        <span className="w-5 h-3 rounded bg-[#013E37]" />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#FFFDF7] border border-[#E6DEC8] flex items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <span className="inline-block w-14 h-2 rounded-full bg-[#FFEFB3] border border-[#D6AD52]/50" />
                        <span className="block w-3/4 h-2.5 rounded bg-[#013E37]" />
                        <span className="block w-1/2 h-2 rounded bg-[#5C6358]/40" />
                      </div>
                      <span className="w-14 h-7 rounded-lg bg-[#013E37] shrink-0" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-lg bg-[#FFFDF7] border border-[#E6DEC8] border-t-2 border-t-[#0F3D3A] space-y-1">
                        <span className="block w-6 h-1.5 rounded-full bg-[#0F3D3A]" />
                        <span className="block w-full h-2 rounded bg-[#182C25]/70" />
                      </div>
                      <div className="p-2 rounded-lg bg-[#FFFDF7] border border-[#E6DEC8] border-t-2 border-t-[#6C151E] space-y-1">
                        <span className="block w-6 h-1.5 rounded-full bg-[#6C151E]" />
                        <span className="block w-full h-2 rounded bg-[#182C25]/70" />
                      </div>
                      <div className="p-2 rounded-lg bg-[#FFFDF7] border border-[#E6DEC8] border-t-2 border-t-[#F0BE49] space-y-1">
                        <span className="block w-6 h-1.5 rounded-full bg-[#F0BE49]" />
                        <span className="block w-full h-2 rounded bg-[#182C25]/70" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="w-full p-3.5 rounded-md bg-[#FFF3D5] border-2 border-[#171717] shadow-[3px_3px_0px_#171717] space-y-2.5">
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-sm bg-[#FAF7F0] border-2 border-[#171717]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-xs bg-[#123D32] border border-[#171717]" />
                        <span className="w-16 h-2 rounded-none bg-[#171717]" />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-8 h-2 rounded-none bg-[#D6AD52]" />
                        <span className="w-5 h-3 rounded-xs bg-[#013E37] border border-[#171717]" />
                      </div>
                    </div>
                    <div className="p-3 rounded-sm bg-[#013E37] border-2 border-[#171717] flex items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <span className="inline-block w-14 h-2 rounded-none bg-[#FFEFB3]" />
                        <span className="block w-3/4 h-2.5 rounded-none bg-white" />
                        <span className="block w-1/2 h-2 rounded-none bg-[#FAF7F0]/60" />
                      </div>
                      <span className="w-14 h-7 rounded-xs bg-[#FFEFB3] border-2 border-[#171717] shrink-0" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-sm bg-[#0F3D3A] border-2 border-[#171717] shadow-[2px_2px_0px_#171717] space-y-1">
                        <span className="block w-6 h-1.5 bg-[#F0BE49]" />
                        <span className="block w-full h-2 bg-white/90" />
                      </div>
                      <div className="p-2 rounded-sm bg-[#6C151E] border-2 border-[#171717] shadow-[2px_2px_0px_#171717] space-y-1">
                        <span className="block w-6 h-1.5 bg-[#F5DABF]" />
                        <span className="block w-full h-2 bg-white/90" />
                      </div>
                      <div className="p-2 rounded-sm bg-[#F5DABF] border-2 border-[#171717] shadow-[2px_2px_0px_#171717] space-y-1">
                        <span className="block w-6 h-1.5 bg-[#123D32]" />
                        <span className="block w-full h-2 bg-[#171717]" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Card Title & Selection Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-[#013E37] neo:text-[#171717] font-serif-brand">
                        {themeDef.name}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-md neo:rounded-sm text-[10px] font-bold uppercase tracking-wider border ${
                          isElegant
                            ? 'bg-[#FFEFB3]/80 text-[#013E37] border-[#D6AD52]/60 neo:border-[#171717]'
                            : 'bg-[#FFEFB3] text-[#171717] border-[#D6AD52] neo:border-[#171717]'
                        }`}
                      >
                        {themeDef.badge}
                      </span>
                      {isLiveActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md neo:rounded-sm text-[10px] font-bold uppercase tracking-wider bg-[#ECFDF5] text-[#065F46] border border-[#10B981]/40 neo:border-[#171717]">
                          <Sparkles className="w-3 h-3" />
                          Aktif
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#123D32] neo:text-[#123D32]">
                      {themeDef.tagline}
                    </p>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? 'bg-[#013E37] neo:bg-[#123D32] text-[#FFEFB3] neo:text-white border-[#013E37] neo:border-[#171717]'
                        : 'bg-white text-transparent border-[#D9CEB4] neo:border-[#171717]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-[#5C6358] neo:text-[#525855] leading-relaxed">
                  {themeDef.description}
                </p>

                {/* Key Highlights */}
                <ul className="space-y-1.5">
                  {themeDef.highlights.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-[#182C25] neo:text-[#171717] font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#013E37] neo:text-[#123D32] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Palette Swatches */}
              <div className="pt-3 border-t border-[#E6DEC8] neo:border-[#171717]/20 w-full">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#5C6358] neo:text-[#525855] mb-2">
                  Palet Warna Utama
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {swatches.map((swatch) => (
                    <div
                      key={swatch.hex}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md neo:rounded-sm bg-[#FAF7F0] neo:bg-[#FAF7F0] border border-[#E6DEC8] neo:border-[#171717]/40 text-[10px] font-semibold text-[#182C25] neo:text-[#171717]"
                    >
                      <span
                        className={`w-3 h-3 rounded-full neo:rounded-xs border border-[#D9CEB4] neo:border-[#171717] shrink-0 ${swatch.bgClass}`}
                      />
                      <span>{swatch.label}</span>
                      <span className="font-mono text-[#5C6358] neo:text-[#525855]">{swatch.hex}</span>
                    </div>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Action Bar */}
      <div className="nb-card p-4 sm:p-5 bg-[#FAF7F0] neo:bg-[#FAF7F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-[#5C6358] neo:text-[#525855] font-medium">
          {hasPendingChange ? (
            <span>
              Pratinjau pilihan:{' '}
              <strong className="text-[#013E37] neo:text-[#123D32]">
                {SITE_THEMES[selectedTheme].name}
              </strong>
              . Klik tombol simpan untuk menerapkan tema ke seluruh website secara real-time.
            </span>
          ) : (
            <span>
              Tema{' '}
              <strong className="text-[#013E37] neo:text-[#123D32]">
                {activeDefinition.name}
              </strong>{' '}
              sedang aktif dan tersimpan sebagai tampilan global website.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {(siteTheme !== DEFAULT_SITE_THEME || selectedTheme !== DEFAULT_SITE_THEME) && (
            <button
              type="button"
              data-testid="reset-default-theme-btn"
              disabled={saving}
              onClick={handleResetDefault}
              className="nb-btn nb-btn-secondary text-xs py-2 px-3.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Kembalikan ke Default (Elegant Minimalist)</span>
            </button>
          )}

          <button
            type="button"
            data-testid="save-site-theme-btn"
            disabled={saving || !hasPendingChange}
            onClick={() => handleSaveTheme(selectedTheme)}
            className="nb-btn nb-btn-primary text-xs py-2.5 px-5 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menyimpan Pengaturan...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Pengaturan Tampilan</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
