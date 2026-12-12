import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { SiteAppearanceSettings, SiteThemeId } from '../types';
import {
  DEFAULT_SITE_THEME,
  applySiteThemeToDocument,
  normalizeSiteTheme,
  readCachedSiteTheme,
  writeCachedSiteTheme
} from '../utils/themeConfig';
import {
  getSiteAppearanceSettings,
  saveSiteAppearanceSettings,
  subscribeToSiteAppearance
} from '../firebase/services';

export type ThemeMode = 'light';

interface ThemeContextType {
  theme: 'light';
  effectiveTheme: 'light';
  setTheme: (mode: any) => void;
  toggleTheme: () => void;
  siteTheme: SiteThemeId;
  appearanceSettings: SiteAppearanceSettings | null;
  appearanceLoading: boolean;
  appearanceError: string | null;
  updateSiteTheme: (
    nextTheme: SiteThemeId,
    adminMeta?: { uid?: string | null; email?: string | null }
  ) => Promise<SiteAppearanceSettings>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'dars_theme_preference';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [siteTheme, setSiteThemeState] = useState<SiteThemeId>(() => {
    const initial = readCachedSiteTheme();
    if (typeof document !== 'undefined') {
      applySiteThemeToDocument(initial);
    }
    return initial;
  });
  const [appearanceSettings, setAppearanceSettings] = useState<SiteAppearanceSettings | null>(null);
  const [appearanceLoading, setAppearanceLoading] = useState<boolean>(true);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        localStorage.setItem(LOCAL_STORAGE_KEY, 'light');
      } catch {
        // Ignore storage errors
      }
    }
    applySiteThemeToDocument(siteTheme);
  }, [siteTheme]);

  useEffect(() => {
    let active = true;

    // 1. Initial fetch from Firestore
    getSiteAppearanceSettings()
      .then((settings) => {
        if (!active) return;
        const resolved = normalizeSiteTheme(settings.theme);
        setAppearanceSettings(settings);
        setSiteThemeState(resolved);
        writeCachedSiteTheme(resolved);
        applySiteThemeToDocument(resolved);
        setAppearanceError(null);
      })
      .catch((err: any) => {
        if (!active) return;
        setAppearanceError(err?.message || 'Gagal memuat pengaturan tema.');
      })
      .finally(() => {
        if (active) setAppearanceLoading(false);
      });

    // 2. Real-time listener so all visitors & admins stay synchronized
    const unsubscribe = subscribeToSiteAppearance(
      (settings) => {
        if (!active) return;
        const resolved = normalizeSiteTheme(settings.theme);
        setAppearanceSettings(settings);
        setSiteThemeState(resolved);
        writeCachedSiteTheme(resolved);
        applySiteThemeToDocument(resolved);
        setAppearanceError(null);
        setAppearanceLoading(false);
      },
      () => {
        if (!active) return;
        // Keep current cached/default theme gracefully on offline/quota notices
        setAppearanceLoading(false);
      }
    );

    // 3. Sync across tabs in the same browser
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'dars_site_theme_cache_v1' && e.newValue) {
        const next = normalizeSiteTheme(e.newValue);
        setSiteThemeState(next);
        applySiteThemeToDocument(next);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageSync);
    }

    return () => {
      active = false;
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageSync);
      }
    };
  }, []);

  const updateSiteTheme = useCallback(
    async (
      nextTheme: SiteThemeId,
      adminMeta?: { uid?: string | null; email?: string | null }
    ): Promise<SiteAppearanceSettings> => {
      const normalized = normalizeSiteTheme(nextTheme);
      const saved = await saveSiteAppearanceSettings(normalized, adminMeta);
      setAppearanceSettings(saved);
      setSiteThemeState(saved.theme);
      writeCachedSiteTheme(saved.theme);
      applySiteThemeToDocument(saved.theme);
      setAppearanceError(null);
      return saved;
    },
    []
  );

  const theme: 'light' = 'light';
  const effectiveTheme: 'light' = 'light';
  const setTheme = (_mode: any) => {};
  const toggleTheme = () => {};

  return (
    <ThemeContext.Provider
      value={{
        theme,
        effectiveTheme,
        setTheme,
        toggleTheme,
        siteTheme: siteTheme || DEFAULT_SITE_THEME,
        appearanceSettings,
        appearanceLoading,
        appearanceError,
        updateSiteTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
