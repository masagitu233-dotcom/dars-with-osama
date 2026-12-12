import { SiteAppearanceSettings, SiteThemeId } from '../types';

export const DEFAULT_SITE_THEME: SiteThemeId = 'elegant-minimalist';
export const SITE_THEME_STORAGE_KEY = 'dars_site_theme_cache_v1';
export const SYSTEM_APPEARANCE_COLLECTION = 'system';
export const SYSTEM_APPEARANCE_DOC_ID = 'appearance';

export interface SiteThemePalettePreview {
  background: string;
  secondaryBackground: string;
  surface: string;
  primary: string;
  secondary: string;
  accent: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
}

export interface SiteThemeDefinition {
  id: SiteThemeId;
  name: string;
  badge: string;
  tagline: string;
  description: string;
  highlights: string[];
  palette: SiteThemePalettePreview;
}

export const SITE_THEMES: Record<SiteThemeId, SiteThemeDefinition> = {
  'elegant-minimalist': {
    id: 'elegant-minimalist',
    name: 'Elegant Minimalist',
    badge: 'Tema Default',
    tagline: 'Minimalis Elegan — Krem Hangat, Zamrud & Emas',
    description:
      'Tampilan minimalis elegan dengan identitas warna khas Dars with Osama: latar krem hangat #FFF3D5 tanpa pola grid, kartu #FFFDF7 berbingkai tipis, hijau zamrud #013E37, aksen kuning #FFEFB3 & emas #D6AD52, serta penanda warna rubrik yang proporsional.',
    highlights: [
      'Latar belakang krem hangat #FFF3D5 tanpa grid dengan permukaan bersih #FFFDF7',
      'Hijau zamrud #013E37 & #123D32 dengan aksen #FFEFB3 & emas #D6AD52',
      'Border tipis lembut (#E6DEC8), bayangan halus, serta identitas warna tiap rubrik'
    ],
    palette: {
      background: '#FFF3D5',
      secondaryBackground: '#FAF7F0',
      surface: '#FFFDF7',
      primary: '#013E37',
      secondary: '#123D32',
      accent: '#FFEFB3',
      accentSoft: '#D6AD52',
      textPrimary: '#182C25',
      textSecondary: '#5C6358',
      border: '#E6DEC8'
    }
  },
  'neo-brutalist': {
    id: 'neo-brutalist',
    name: 'Neo-Brutalist',
    badge: 'Alternatif Klasik',
    tagline: 'Klasik Dars — Tegas, Grid Kertas & Identitas Warna',
    description:
      'Mempertahankan karakter asli Dars with Osama dengan latar grid kertas krem hangat, garis tepi tegas 2px, bayangan blok terarah, serta identitas warna khas pada kartu Pembelajaran, Artikel, Library, dan Tanya Jawab.',
    highlights: [
      'Latar grid krem hangat (#FFF3D5) dengan identitas warna tiap rubrik',
      'Garis tepi tegas 2px (#171717) & bayangan blok geometris yang kuat',
      'Hero hijau zamrud (#013E37) dengan aksen kuning mentega (#FFEFB3)'
    ],
    palette: {
      background: '#FFF3D5',
      secondaryBackground: '#FAF7F0',
      surface: '#FFFFFF',
      primary: '#123D32',
      secondary: '#0F3D3A',
      accent: '#D6AD52',
      accentSoft: '#FFEFB3',
      textPrimary: '#171717',
      textSecondary: '#525856',
      border: '#171717'
    }
  }
};

export const SITE_THEME_LIST: SiteThemeDefinition[] = [
  SITE_THEMES['elegant-minimalist'],
  SITE_THEMES['neo-brutalist']
];

export function isValidSiteTheme(value: unknown): value is SiteThemeId {
  return value === 'elegant-minimalist' || value === 'neo-brutalist';
}

export function normalizeSiteTheme(value: unknown): SiteThemeId {
  return isValidSiteTheme(value) ? value : DEFAULT_SITE_THEME;
}

export function readCachedSiteTheme(storage?: Pick<Storage, 'getItem'> | null): SiteThemeId {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return DEFAULT_SITE_THEME;
    const raw = store.getItem(SITE_THEME_STORAGE_KEY);
    return normalizeSiteTheme(raw);
  } catch {
    return DEFAULT_SITE_THEME;
  }
}

export function writeCachedSiteTheme(
  theme: SiteThemeId,
  storage?: Pick<Storage, 'setItem'> | null
): SiteThemeId {
  const safeTheme = normalizeSiteTheme(theme);
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (store) {
      store.setItem(SITE_THEME_STORAGE_KEY, safeTheme);
    }
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return safeTheme;
}

export function applySiteThemeToDocument(theme: SiteThemeId, doc?: Document | null): SiteThemeId {
  const safeTheme = normalizeSiteTheme(theme);
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc || !targetDoc.documentElement) return safeTheme;

  const root = targetDoc.documentElement;
  root.setAttribute('data-site-theme', safeTheme);
  root.classList.remove('theme-elegant-minimalist', 'theme-neo-brutalist');
  root.classList.add(`theme-${safeTheme}`);
  // Preserve light color scheme globally
  root.classList.remove('dark');
  root.classList.add('light');
  root.setAttribute('data-theme', 'light');
  root.style.colorScheme = 'light';

  if (targetDoc.body) {
    targetDoc.body.setAttribute('data-site-theme', safeTheme);
    targetDoc.body.classList.remove('dark', 'theme-elegant-minimalist', 'theme-neo-brutalist');
    targetDoc.body.classList.add('light', `theme-${safeTheme}`);
  }

  return safeTheme;
}

export function buildSiteAppearancePayload(
  theme: SiteThemeId,
  adminMeta?: { uid?: string | null; email?: string | null },
  nowIso?: string
): SiteAppearanceSettings {
  const safeTheme = normalizeSiteTheme(theme);
  const updatedAt = (nowIso || new Date().toISOString()).slice(0, 100);
  const updatedBy = (adminMeta?.uid || '').trim().slice(0, 128);
  const updatedByEmail = (adminMeta?.email || '').trim().slice(0, 200);

  return {
    id: SYSTEM_APPEARANCE_DOC_ID,
    theme: safeTheme,
    updatedAt,
    updatedBy,
    updatedByEmail
  };
}

export function validateSiteAppearancePayload(payload: unknown): {
  isValid: boolean;
  error?: string;
} {
  if (!payload || typeof payload !== 'object') {
    return { isValid: false, error: 'Payload pengaturan tampilan harus berupa objek.' };
  }
  const obj = payload as Record<string, unknown>;
  if (obj.id !== SYSTEM_APPEARANCE_DOC_ID) {
    return { isValid: false, error: 'ID dokumen pengaturan tampilan tidak valid.' };
  }
  if (!isValidSiteTheme(obj.theme)) {
    return { isValid: false, error: 'Tema harus berupa "elegant-minimalist" atau "neo-brutalist".' };
  }
  if (typeof obj.updatedAt !== 'string' || obj.updatedAt.length === 0 || obj.updatedAt.length > 100) {
    return { isValid: false, error: 'Timestamp updatedAt tidak valid.' };
  }
  if (typeof obj.updatedBy !== 'string' || obj.updatedBy.length > 128) {
    return { isValid: false, error: 'Field updatedBy melebihi batas panjang.' };
  }
  if (typeof obj.updatedByEmail !== 'string' || obj.updatedByEmail.length > 200) {
    return { isValid: false, error: 'Field updatedByEmail melebihi batas panjang.' };
  }
  return { isValid: true };
}
