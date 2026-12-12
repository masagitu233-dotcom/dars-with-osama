import {
  collection,
  doc,
  getDocs,
  getDoc,
  getDocFromServer,
  getDocsFromCache,
  getDocFromCache,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  writeBatch,
  onSnapshot,
  increment
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import {
  db,
  storage,
  handleFirestoreError,
  OperationType,
  auth,
  logFirestoreDiagnostic,
  classifyFirestoreError,
  firebaseConfig,
  recordFeatureDataSource,
  clearLatestFirestoreDiagnostic,
  hasActiveFirestoreAuthToken,
  ensureFreshFirestoreAuthToken
} from './config';
import {
  Category,
  Course,
  Session,
  Quiz,
  Enrollment,
  QuizAttempt,
  UserProfile,
  BlogPost,
  Consultation,
  ConsultationFollowup,
  ArticleComment,
  InstructorProfile,
  EmailNotification,
  SystemNotificationSettings,
  NotificationDispatchPayload,
  StudentNotificationPreferences,
  SaveResult,
  DataSyncStatus,
  LibraryBook,
  LibraryBookVolume,
  LibraryVisitStats,
  SiteThemeId,
  SiteAppearanceSettings
} from '../types';
import {
  DEFAULT_SITE_THEME,
  SYSTEM_APPEARANCE_COLLECTION,
  SYSTEM_APPEARANCE_DOC_ID,
  normalizeSiteTheme,
  buildSiteAppearancePayload,
  validateSiteAppearancePayload,
  writeCachedSiteTheme
} from '../utils/themeConfig';
import { SEED_CATEGORIES, SEED_COURSES, SEED_SESSIONS, SEED_QUIZZES } from '../data/seedData';
import { matchesSessionIdentifier, canAccessSessionPublicly } from '../utils/sessionShareHelper';
import { sanitizeRichTextHtml } from '../utils/richTextHelper';
import { normalizeArticleHtmlImages } from '../utils/googleDriveHelper';
import { computeConsultationCounts, ConsultationCounts, sanitizeConsultationForPublic } from '../utils/qaHelper';
import {
  generateLibraryBookSlug,
  normalizeCoverAspectRatio,
  normalizeLibraryCollectionType,
  sortLibraryBookVolumes,
  estimateBookReadingMinutes
} from '../utils/libraryHelper';
import {
  DEFAULT_INSTRUCTOR_PROFILE_ID,
  getDefaultInstructorProfile,
  normalizeProfileSections,
  normalizeSupportingImages,
  sanitizeInstructorProfilePayload
} from '../utils/instructorProfileHelper';
import {
  isDummySeedBlogPost,
  filterProductionBlogPosts,
  mergeCourseSessions
} from '../utils/dataAuditHelper';
import { canCompleteSession, evaluateSessionQuizStatus } from '../utils/quizFlowHelper';
import {
  PRODUCTION_CATEGORIES,
  PRODUCTION_COURSES,
  PRODUCTION_SESSIONS,
  PRODUCTION_QUIZZES,
  PRODUCTION_BLOG_POSTS,
  PRODUCTION_CONSULTATIONS,
  PRODUCTION_COMMENTS,
  PRODUCTION_INSTRUCTOR_PROFILE
} from '../data/productionCache.js';

// Exact string requirement for items awaiting server synchronization
export const MSG_PENDING_SYNC = 'Data tersimpan sementara di perangkat ini dan menunggu sinkronisasi ke cloud.';
export const MSG_SAVED_CLOUD = 'Berhasil disimpan di Cloud Firestore.';

// Fixed initial admin emails (User email from runtime and bootstrap admin)
export const INITIAL_ADMIN_EMAILS = [
  'masagitu233@gmail.com',
  'osamanursamsil@gmail.com'
];
export const INITIAL_ADMIN_EMAIL = 'masagitu233@gmail.com';

export function isPlatformAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return INITIAL_ADMIN_EMAILS.some(adminEmail => adminEmail.toLowerCase() === clean);
}

// ==========================================
// PENDING SYNC TRACKING (Accurate Write Status)
// ==========================================
export const PENDING_SYNC_STORAGE_KEY = 'dars_pending_sync_items_v1';

export function getPendingSyncIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function markItemPendingSync(id: string, reason?: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const set = getPendingSyncIds();
    set.add(id);
    localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(Array.from(set)));
    console.warn(`[SyncStatus] Dokumen "${id}" ditandai MENUNGGU SINKRONISASI: ${reason || 'menunggu konfirmasi server'}`);
  } catch (err) {
    console.warn('[markItemPendingSync] Storage write notice:', err);
  }
}

export function clearItemPendingSync(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const set = getPendingSyncIds();
    if (set.has(id)) {
      set.delete(id);
      localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(Array.from(set)));
      console.log(`[SyncStatus] Dokumen "${id}" dikonfirmasi TERSIMPAN DI CLOUD.`);
    }
  } catch (err) {
    console.warn('[clearItemPendingSync] Storage write notice:', err);
  }
}

export function isItemPendingSync(id?: string | null): boolean {
  if (!id) return false;
  return getPendingSyncIds().has(id);
}

export function logCrudDiagnostic(op: string, path: string, status: 'start' | 'success' | 'failed', error?: any): void {
  const user = auth.currentUser;
  const userEmail = user?.email || 'unauthenticated';
  const dbName = firebaseConfig.firestoreDatabaseId || 'ai-studio-remixdarswithosa-978e37b7-a164-496c-8e6a-39738edc5d93';
  if (status === 'start') {
    console.log(`[CRUD Diagnostic START] Op: ${op} | Path: ${path} | Db: ${dbName} | Auth: ${userEmail}`);
  } else if (status === 'success') {
    console.log(`[CRUD Diagnostic SUCCESS] Op: ${op} | Path: ${path} | Db: ${dbName} | Auth: ${userEmail}`);
  } else {
    const code = error?.code || 'ERR_UNKNOWN';
    const msg = error?.message || String(error);
    console.error(`[CRUD Diagnostic FAILED] Op: ${op} | Path: ${path} | Db: ${dbName} | Code: ${code} | Msg: ${msg} | Auth: ${userEmail}`);
  }
}

async function executeWithFreshAuthRetry<T>(operation: () => Promise<T>): Promise<T> {
  await ensureFreshFirestoreAuthToken(false);
  try {
    return await operation();
  } catch (err: any) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    if (
      code.includes('permission-denied') ||
      code.includes('unauthenticated') ||
      msg.includes('missing or insufficient permissions') ||
      msg.includes('unauthenticated')
    ) {
      await ensureFreshFirestoreAuthToken(true);
      return await operation();
    }
    throw err;
  }
}

// ==========================================
// IN-MEMORY TTL CACHE (High Availability & Read Mitigation)
// ==========================================
const CACHE_TTL_MS = 300_000; // 5 minutes

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

let categoriesCache: CacheEntry<Category[]> | null = null;
let coursesCache: CacheEntry<Course[]> | null = null;
const sessionCountsCache = new Map<boolean, CacheEntry<Record<string, number>>>();
const sessionsByCourseCache = new Map<string, CacheEntry<Session[]>>();
let blogPostsCache: CacheEntry<BlogPost[]> | null = null;
let publicQACache: CacheEntry<Consultation[]> | null = null;
let libraryBooksPublicCache: CacheEntry<LibraryBook[]> | null = null;
let libraryBooksAdminCache: CacheEntry<LibraryBook[]> | null = null;
const libraryBookVolumesCache = new Map<string, CacheEntry<LibraryBookVolume[]>>();

export function invalidateServicesCache(target?: 'categories' | 'courses' | 'sessions' | 'blog' | 'qa' | 'library' | 'all') {
  if (!target || target === 'all') {
    categoriesCache = null;
    coursesCache = null;
    sessionCountsCache.clear();
    sessionsByCourseCache.clear();
    blogPostsCache = null;
    publicQACache = null;
    libraryBooksPublicCache = null;
    libraryBooksAdminCache = null;
    libraryBookVolumesCache.clear();
  } else if (target === 'categories') {
    categoriesCache = null;
  } else if (target === 'courses') {
    coursesCache = null;
    sessionCountsCache.clear();
  } else if (target === 'sessions') {
    coursesCache = null;
    sessionCountsCache.clear();
    sessionsByCourseCache.clear();
  } else if (target === 'blog') {
    blogPostsCache = null;
  } else if (target === 'qa') {
    publicQACache = null;
  } else if (target === 'library') {
    libraryBooksPublicCache = null;
    libraryBooksAdminCache = null;
    libraryBookVolumesCache.clear();
  }
}

// ==========================================
// CATEGORIES (Cloud Firestore with Cache-First Fallback)
// ==========================================
export const LOCAL_CATEGORIES_STORAGE_KEY = 'dars_custom_categories_v1';
export const DELETED_CATEGORIES_STORAGE_KEY = 'dars_deleted_categories_v1';

export function getDeletedCategoryIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(DELETED_CATEGORIES_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function getLocalCustomCategories(): Category[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_CATEGORIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deleted = getDeletedCategoryIds();
    return (Array.isArray(parsed) ? parsed : []).filter(c => c && c.id && !deleted.has(c.id));
  } catch {
    return [];
  }
}

export function saveLocalCustomCategory(category: Category): void {
  if (typeof window === 'undefined' || !window.localStorage || !category || !category.id) return;
  try {
    const existing = getLocalCustomCategories();
    const idx = existing.findIndex((c) => c.id === category.id);
    if (idx >= 0) {
      existing[idx] = category;
    } else {
      existing.unshift(category);
    }
    localStorage.setItem(LOCAL_CATEGORIES_STORAGE_KEY, JSON.stringify(existing));
  } catch (err) {
    console.warn('[saveLocalCustomCategory] Storage write notice:', err);
  }
}

export function removeLocalCustomCategory(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const existing = getLocalCustomCategories();
    const filtered = existing.filter((c) => c.id !== id);
    localStorage.setItem(LOCAL_CATEGORIES_STORAGE_KEY, JSON.stringify(filtered));
    const set = getDeletedCategoryIds();
    set.add(id);
    localStorage.setItem(DELETED_CATEGORIES_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('[removeLocalCustomCategory] Storage write notice:', err);
  }
}

export function mergeCategoriesLists(primary: Category[], secondary: Category[]): Category[] {
  const tombstones = getDeletedCategoryIds();
  const map = new Map<string, Category>();

  for (const c of Array.isArray(secondary) ? secondary : []) {
    if (!c || !c.id || tombstones.has(c.id)) continue;
    map.set(c.id, c);
  }

  for (const c of Array.isArray(primary) ? primary : []) {
    if (!c || !c.id || tombstones.has(c.id)) continue;
    map.set(c.id, c);
  }

  return Array.from(map.values())
    .filter(c => !tombstones.has(c.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

export async function getCategories(forceRefresh = false): Promise<Category[]> {
  const now = Date.now();
  if (!forceRefresh && categoriesCache && now - categoriesCache.timestamp < CACHE_TTL_MS) {
    recordFeatureDataSource('categories', 'memory-cache');
    return categoriesCache.data;
  }

  const localCategories = getLocalCustomCategories();
  const fallbackCategories = mergeCategoriesLists(localCategories, PRODUCTION_CATEGORIES);

  try {
    const q = query(collection(db, 'categories'), orderBy('order', 'asc'));
    let snapshot;
    try {
      snapshot = await getDocs(q);
    } catch (serverErr) {
      // Prioritas 1: Jika kuota Firestore habis, baca dari cache Firestore lokal (IndexedDB)
      try {
        snapshot = await getDocsFromCache(q);
      } catch {
        throw serverErr;
      }
    }

    if (snapshot && !snapshot.empty) {
      const rawList = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Category));
      const list = mergeCategoriesLists(rawList, localCategories);
      list.sort((a, b) => (a.order || 0) - (b.order || 0));
      categoriesCache = { data: list, timestamp: now };
      recordFeatureDataSource(
        'categories',
        snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server'
      );
      return list;
    }

    return fallbackCategories;
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getCategories', collection: 'categories' }, err);
    if (categoriesCache && Array.isArray(categoriesCache.data) && categoriesCache.data.length > 0) {
      recordFeatureDataSource('categories', 'memory-cache', 'Retained in-memory cache');
      return categoriesCache.data;
    }
    recordFeatureDataSource(
      'categories',
      localCategories.length > 0 ? 'local-storage' : 'static-fallback-oct22',
      String((err as any)?.code || err)
    );
    return fallbackCategories;
  }
}

export async function saveCategory(category: Partial<Category> & { name: string; slug: string }): Promise<SaveResult<string>> {
  const id = category.id || `cat-${Date.now()}`;
  const path = `categories/${id}`;
  logCrudDiagnostic('saveCategory', path, 'start');
  try {
    const data: Category = {
      id,
      name: category.name.trim(),
      nameAr: category.nameAr || '',
      slug: category.slug.trim(),
      description: category.description || '',
      order: Number(category.order) || 1,
      createdAt: category.createdAt || new Date().toISOString()
    };
    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'categories', id), data, { merge: true }));
    saveLocalCustomCategory(data);

    let syncStatus: DataSyncStatus = 'synced';
    try {
      const vSnap = await getDocFromServer(doc(db, 'categories', id));
      if (vSnap.exists()) {
        clearItemPendingSync(id);
        logCrudDiagnostic(`saveCategory Server Verification [ID: ${id}]`, path, 'success');
      } else {
        syncStatus = 'pending';
        markItemPendingSync(id, 'Menunggu konfirmasi server Firestore');
      }
    } catch (vErr) {
      syncStatus = 'pending';
      markItemPendingSync(id, 'Verifikasi server tertunda karena batas kuota atau koneksi');
      console.warn('[saveCategory] Server verification deferred (write queued in IndexedDB):', vErr);
    }

    invalidateServicesCache('categories');
    logCrudDiagnostic('saveCategory', path, 'success');
    return {
      id,
      syncStatus,
      message: syncStatus === 'synced' ? MSG_SAVED_CLOUD : MSG_PENDING_SYNC
    };
  } catch (error) {
    logCrudDiagnostic('saveCategory', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCategory(id: string): Promise<void> {
  const path = `categories/${id}`;
  logCrudDiagnostic('deleteCategory', path, 'start');
  try {
    await executeWithFreshAuthRetry(() => deleteDoc(doc(db, 'categories', id)));
    removeLocalCustomCategory(id);
    clearItemPendingSync(id);
    invalidateServicesCache('categories');
    logCrudDiagnostic('deleteCategory', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteCategory', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function seedDefaultCategoriesIfEmpty(): Promise<Category[]> {
  try {
    const snap = await getDocs(collection(db, 'categories'));
    if (!snap.empty) {
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as Category));
    }
    // Only write if authenticated
    if (!auth.currentUser) return PRODUCTION_CATEGORIES;

    console.log('Seeding default categories to Cloud Firestore...');
    for (const cat of SEED_CATEGORIES) {
      await setDoc(doc(db, 'categories', cat.id), cat, { merge: true });
    }
    invalidateServicesCache('categories');
    return await getCategories(true);
  } catch (err) {
    console.warn('seedDefaultCategoriesIfEmpty notice:', err);
    return PRODUCTION_CATEGORIES;
  }
}

// ==========================================
// LOCAL STORAGE KEYS & RESILIENT PERSISTENCE HELPERS
// ==========================================
export const LOCAL_COURSES_STORAGE_KEY = 'dars_custom_courses_v1';
export const DELETED_COURSES_STORAGE_KEY = 'dars_deleted_courses_v1';
export const LOCAL_SESSIONS_STORAGE_KEY = 'dars_custom_sessions_v1';
export const DELETED_SESSIONS_STORAGE_KEY = 'dars_deleted_sessions_v1';

export function getDeletedCourseIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(DELETED_COURSES_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function getLocalCustomCourses(): Course[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_COURSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deleted = getDeletedCourseIds();
    return (Array.isArray(parsed) ? parsed : []).filter(c => c && c.id && !deleted.has(c.id));
  } catch {
    return [];
  }
}

export function saveLocalCustomCourse(course: Course): void {
  if (typeof window === 'undefined' || !window.localStorage || !course || !course.id) return;
  try {
    const existing = getLocalCustomCourses();
    const idx = existing.findIndex((c) => c.id === course.id);
    if (idx >= 0) {
      existing[idx] = course;
    } else {
      existing.unshift(course);
    }
    localStorage.setItem(LOCAL_COURSES_STORAGE_KEY, JSON.stringify(existing));
  } catch (err) {
    console.warn('[saveLocalCustomCourse] Notice writing to local course storage:', err);
  }
}

export function removeLocalCustomCourse(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const existing = getLocalCustomCourses();
    const filtered = existing.filter((c) => c.id !== id);
    localStorage.setItem(LOCAL_COURSES_STORAGE_KEY, JSON.stringify(filtered));
    const set = getDeletedCourseIds();
    set.add(id);
    localStorage.setItem(DELETED_COURSES_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('[removeLocalCustomCourse] Notice removing from local course storage:', err);
  }
}

export function mergeCoursesLists(primary: Course[], secondary: Course[]): Course[] {
  const tombstones = getDeletedCourseIds();
  const map = new Map<string, Course>();

  for (const c of Array.isArray(secondary) ? secondary : []) {
    if (!c || !c.id || tombstones.has(c.id)) continue;
    map.set(c.id, c);
  }

  for (const c of Array.isArray(primary) ? primary : []) {
    if (!c || !c.id || tombstones.has(c.id)) continue;
    const existing = map.get(c.id);
    if (!existing) {
      map.set(c.id, c);
    } else {
      const timePrimary = new Date(c.updatedAt || c.createdAt || 0).getTime() || 0;
      const timeExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime() || 0;
      if (timePrimary >= timeExisting) {
        map.set(c.id, c);
      }
    }
  }

  return Array.from(map.values())
    .filter(c => !tombstones.has(c.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function getDeletedSessionIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(DELETED_SESSIONS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function getLocalCustomSessions(): Session[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deleted = getDeletedSessionIds();
    return (Array.isArray(parsed) ? parsed : []).filter(s => s && s.id && !deleted.has(s.id));
  } catch {
    return [];
  }
}

export function saveLocalCustomSession(session: Session): void {
  if (typeof window === 'undefined' || !window.localStorage || !session || !session.id) return;
  try {
    const existing = getLocalCustomSessions();
    const idx = existing.findIndex((s) => s.id === session.id);
    if (idx >= 0) {
      existing[idx] = session;
    } else {
      existing.unshift(session);
    }
    localStorage.setItem(LOCAL_SESSIONS_STORAGE_KEY, JSON.stringify(existing));
  } catch (err) {
    console.warn('[saveLocalCustomSession] Notice writing to local session storage:', err);
  }
}

export function removeLocalCustomSession(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const existing = getLocalCustomSessions();
    const filtered = existing.filter((s) => s.id !== id);
    localStorage.setItem(LOCAL_SESSIONS_STORAGE_KEY, JSON.stringify(filtered));
    const set = getDeletedSessionIds();
    set.add(id);
    localStorage.setItem(DELETED_SESSIONS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('[removeLocalCustomSession] Notice removing from local session storage:', err);
  }
}

export function mergeSessionsLists(primary: Session[], secondary: Session[]): Session[] {
  const tombstones = getDeletedSessionIds();
  const map = new Map<string, Session>();

  for (const s of Array.isArray(secondary) ? secondary : []) {
    if (!s || !s.id || tombstones.has(s.id)) continue;
    map.set(s.id, s);
  }

  for (const s of Array.isArray(primary) ? primary : []) {
    if (!s || !s.id || tombstones.has(s.id)) continue;
    const existing = map.get(s.id);
    if (!existing) {
      map.set(s.id, s);
    } else {
      const timePrimary = new Date(s.updatedAt || s.createdAt || 0).getTime() || 0;
      const timeExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime() || 0;
      if (timePrimary >= timeExisting) {
        map.set(s.id, s);
      }
    }
  }

  return Array.from(map.values())
    .filter(s => !tombstones.has(s.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

// ==========================================
// COURSES (Cloud Firestore with Production Fallback on Error)
// ==========================================
export async function getSessionCountsByCourse(includeUnpublished = false, forceRefresh = false): Promise<Record<string, number>> {
  const now = Date.now();
  const cached = sessionCountsCache.get(includeUnpublished);
  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const localSessions = getLocalCustomSessions();
  const allAvailableSessions = mergeSessionsLists(localSessions, PRODUCTION_SESSIONS);
  const fallbackCounts: Record<string, number> = {};
  for (const s of allAvailableSessions) {
    if (s.courseId) {
      if (includeUnpublished || s.isPublished !== false) {
        fallbackCounts[s.courseId] = (fallbackCounts[s.courseId] || 0) + 1;
      }
    }
  }

  try {
    const countsMap: Record<string, Set<string>> = {};
    let topScanSucceeded = false;

    // Scan top-level sessions collection first (single collection read to conserve daily read quota)
    try {
      const topSnapshot = await getDocs(collection(db, 'sessions'));
      if (!topSnapshot.empty || !topSnapshot.metadata?.fromCache) {
        topScanSucceeded = true;
        topSnapshot.forEach(d => {
          const data = d.data();
          if (data.courseId) {
            if (!countsMap[data.courseId]) {
              countsMap[data.courseId] = new Set();
            }
            if (includeUnpublished || data.isPublished !== false) {
              countsMap[data.courseId].add(d.id);
            }
          }
        });
      }
    } catch (e) {
      logFirestoreDiagnostic({ operation: 'getSessionCountsByCourse (top-level scan)', collection: 'sessions' }, e);
    }

    if (!topScanSucceeded) {
      // Do NOT cache fallbackCounts into sessionCountsCache so live data can be fetched as soon as quota resets
      return fallbackCounts;
    }

    const result: Record<string, number> = {};
    for (const courseId in countsMap) {
      result[courseId] = countsMap[courseId].size;
    }

    sessionCountsCache.set(includeUnpublished, { data: result, timestamp: now });
    return result;
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getSessionCountsByCourse (fallback)', collection: 'sessions' }, err);
    return fallbackCounts;
  }
}

function attachCourseSessionCount(c: Course, counts: Record<string, number>): Course {
  const actualCount = counts[c.id] ?? c.sessionsCount ?? 0;
  const rawDuration = (c.totalDuration || '').trim();
  const shouldAutoFormatDuration = !rawDuration || /^\d+\s+Sesi$/i.test(rawDuration);
  return {
    ...c,
    sessionsCount: actualCount,
    totalDuration: shouldAutoFormatDuration ? `${actualCount} Sesi` : rawDuration
  };
}

export async function getCourses(includeUnpublished = false, forceRefresh = false): Promise<Course[]> {
  const now = Date.now();
  if (!forceRefresh && coursesCache && now - coursesCache.timestamp < CACHE_TTL_MS) {
    recordFeatureDataSource('courses', 'memory-cache');
    const cached = coursesCache.data;
    return includeUnpublished ? cached : cached.filter(c => c.isPublished);
  }

  const localCourses = getLocalCustomCourses();
  const fallbackCourses = mergeCoursesLists(localCourses, PRODUCTION_COURSES);

  try {
    const colRef = collection(db, 'courses');
    let snapshot;
    try {
      snapshot = await getDocs(colRef);
    } catch (serverErr) {
      // Prioritas 1: Jika kuota Firestore habis, baca dari cache Firestore lokal (IndexedDB)
      try {
        snapshot = await getDocsFromCache(colRef);
      } catch {
        throw serverErr;
      }
    }

    if (snapshot && !snapshot.empty) {
      const rawCourses = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Course));
      let courses = mergeCoursesLists(rawCourses, localCourses);

      // Only run a full sessions count scan if forceRefresh is requested or courses lack sessionsCount
      const needsCountScan = forceRefresh && courses.some(c => typeof c.sessionsCount !== 'number');
      if (needsCountScan) {
        try {
          const counts = await getSessionCountsByCourse(includeUnpublished, false);
          courses = courses.map(c => attachCourseSessionCount(c, counts));
        } catch (e) {
          console.warn('Failed to attach dynamic session counts:', e);
        }
      } else {
        courses = courses.map(c => attachCourseSessionCount(c, {}));
      }

      coursesCache = { data: courses, timestamp: now };
      recordFeatureDataSource(
        'courses',
        snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server'
      );
      clearLatestFirestoreDiagnostic();
      return includeUnpublished ? courses : courses.filter(c => c.isPublished);
    }

    return includeUnpublished ? fallbackCourses : fallbackCourses.filter(c => c.isPublished);
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getCourses', collection: 'courses' }, err);
    if (coursesCache && Array.isArray(coursesCache.data) && coursesCache.data.length > 0) {
      recordFeatureDataSource('courses', 'memory-cache', 'Retained in-memory cache');
      const cached = coursesCache.data;
      return includeUnpublished ? cached : cached.filter(c => c.isPublished);
    }
    const localSessions = getLocalCustomSessions();
    const allAvailableSessions = mergeSessionsLists(localSessions, PRODUCTION_SESSIONS);
    const fallbackCounts: Record<string, number> = {};
    for (const s of allAvailableSessions) {
      if (s.courseId && (includeUnpublished || s.isPublished !== false)) {
        fallbackCounts[s.courseId] = (fallbackCounts[s.courseId] || 0) + 1;
      }
    }
    const enrichedCourses = fallbackCourses.map(c => attachCourseSessionCount(c, fallbackCounts));
    recordFeatureDataSource(
      'courses',
      localCourses.length > 0 ? 'local-storage' : 'static-fallback-oct22',
      String((err as any)?.code || err)
    );
    return includeUnpublished ? enrichedCourses : enrichedCourses.filter(c => c.isPublished);
  }
}

export async function getCourseById(courseId: string): Promise<Course | null> {
  try {
    let d;
    try {
      d = await getDoc(doc(db, 'courses', courseId));
    } catch {
      d = await getDocFromCache(doc(db, 'courses', courseId));
    }
    if (d && d.exists()) {
      return {
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Course;
    }
    const localMatch = getLocalCustomCourses().find(c => c.id === courseId);
    if (localMatch) return localMatch;
    return null;
  } catch (error) {
    console.warn('getCourseById live fetch notice:', error);
    const localMatch = getLocalCustomCourses().find(c => c.id === courseId);
    if (localMatch) return localMatch;
    return PRODUCTION_COURSES.find(c => c.id === courseId) || null;
  }
}

export async function saveCourse(course: Partial<Course> & { title: string; categoryId: string }): Promise<SaveResult<string>> {
  const id = course.id || `course-${Date.now()}`;
  const path = `courses/${id}`;
  logCrudDiagnostic('saveCourse', path, 'start');
  try {
    const courseData: Course = {
      ...course,
      id,
      title: course.title.trim(),
      isPublished: course.isPublished ?? true,
      hasCertificate: course.hasCertificate ?? true,
      passingGrade: course.passingGrade ?? 75,
      order: Number(course.order) || 1,
      updatedAt: new Date().toISOString(),
      createdAt: course.createdAt || new Date().toISOString()
    } as Course;

    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'courses', id), courseData, { merge: true }));
    saveLocalCustomCourse(courseData);

    let syncStatus: DataSyncStatus = 'synced';
    try {
      const vSnap = await getDocFromServer(doc(db, 'courses', id));
      if (vSnap.exists()) {
        clearItemPendingSync(id);
        logCrudDiagnostic(`saveCourse Server Verification [ID: ${id}]`, path, 'success');
      } else {
        syncStatus = 'pending';
        markItemPendingSync(id, 'Menunggu konfirmasi server Firestore');
      }
    } catch (vErr) {
      syncStatus = 'pending';
      markItemPendingSync(id, 'Verifikasi server tertunda karena batas kuota atau koneksi');
      console.warn('[saveCourse] Server verification deferred (write queued in IndexedDB):', vErr);
    }

    invalidateServicesCache('courses');
    logCrudDiagnostic('saveCourse', path, 'success');
    return {
      id,
      syncStatus,
      message: syncStatus === 'synced' ? MSG_SAVED_CLOUD : MSG_PENDING_SYNC
    };
  } catch (error) {
    logCrudDiagnostic('saveCourse', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCourse(courseId: string): Promise<void> {
  const path = `courses/${courseId}`;
  logCrudDiagnostic('deleteCourse', path, 'start');
  try {
    // 1. Delete course document from Cloud Firestore
    await executeWithFreshAuthRetry(() => deleteDoc(doc(db, 'courses', courseId)));
    removeLocalCustomCourse(courseId);
    clearItemPendingSync(courseId);

    // 2. Cascading delete subcollection sessions: courses/{courseId}/sessions
    try {
      const subSessions = await getDocs(collection(db, 'courses', courseId, 'sessions'));
      if (!subSessions.empty) {
        for (const sDoc of subSessions.docs) {
          await deleteDoc(doc(db, 'courses', courseId, 'sessions', sDoc.id)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Subcollection sessions cleanup notice:', e);
    }

    // 3. Cascading delete top-level sessions for this course
    try {
      const topSessions = await getDocs(query(collection(db, 'sessions'), where('courseId', '==', courseId)));
      if (!topSessions.empty) {
        for (const sDoc of topSessions.docs) {
          await deleteDoc(doc(db, 'sessions', sDoc.id)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Top sessions cleanup notice:', e);
    }

    // 4. Cascading delete quizzes for this course
    try {
      const courseQuizzes = await getDocs(query(collection(db, 'quizzes'), where('courseId', '==', courseId)));
      if (!courseQuizzes.empty) {
        for (const qDoc of courseQuizzes.docs) {
          await deleteDoc(doc(db, 'quizzes', qDoc.id)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Quizzes cleanup notice:', e);
    }

    // 5. Cascading delete enrollments for this course
    try {
      const enrollments = await getDocs(query(collection(db, 'enrollments'), where('courseId', '==', courseId)));
      if (!enrollments.empty) {
        for (const eDoc of enrollments.docs) {
          await deleteDoc(doc(db, 'enrollments', eDoc.id)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Enrollments cleanup notice:', e);
    }

    // 6. Cascading delete quizAttempts for this course
    try {
      const attempts = await getDocs(query(collection(db, 'quizAttempts'), where('courseId', '==', courseId)));
      if (!attempts.empty) {
        for (const aDoc of attempts.docs) {
          await deleteDoc(doc(db, 'quizAttempts', aDoc.id)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Attempts cleanup notice:', e);
    }

    invalidateServicesCache('courses');
    invalidateServicesCache('sessions');
    logCrudDiagnostic('deleteCourse', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteCourse', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==========================================
// SESSIONS (Optimized Quota Consumption & Cache-First Fallback)
// ==========================================
export async function getSessionsByCourse(courseId: string, includeUnpublished = false, forceRefresh = false): Promise<Session[]> {
  const now = Date.now();
  const cached = sessionsByCourseCache.get(courseId);
  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    recordFeatureDataSource('sessions', 'memory-cache');
    const list = cached.data;
    return includeUnpublished ? list : list.filter(s => s.isPublished !== false);
  }

  const localSessions = getLocalCustomSessions().filter(s => s.courseId === courseId);
  const fallbackSessions = mergeSessionsLists(
    localSessions,
    PRODUCTION_SESSIONS.filter(s => s.courseId === courseId)
  );

  try {
    const sessions: Session[] = [];
    let querySucceeded = false;

    // 1. Single consistent location to conserve quota: Top-level sessions collection with courseId filter
    const topQ = query(collection(db, 'sessions'), where('courseId', '==', courseId));
    try {
      let topSnapshot;
      try {
        topSnapshot = await getDocs(topQ);
      } catch {
        topSnapshot = await getDocsFromCache(topQ);
      }
      if (topSnapshot && !topSnapshot.empty) {
        querySucceeded = true;
        topSnapshot.forEach(d => {
          sessions.push({
            id: d.id,
            ...d.data(),
            _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
          } as Session);
        });
      }
    } catch (e) {
      // Top-level query notice
    }

    // 2. Only if top-level query returned 0 items, check subcollection courses/{courseId}/sessions for backward compatibility
    if (!querySucceeded || sessions.length === 0) {
      try {
        const subCol = collection(db, 'courses', courseId, 'sessions');
        let subSnapshot;
        try {
          subSnapshot = await getDocs(subCol);
        } catch {
          subSnapshot = await getDocsFromCache(subCol);
        }
        if (subSnapshot && !subSnapshot.empty) {
          querySucceeded = true;
          subSnapshot.forEach(d => {
            sessions.push({
              id: d.id,
              courseId,
              ...d.data(),
              _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
            } as Session);
          });
        }
      } catch (e) {
        // Subcollection notice
      }
    }

    if (!querySucceeded && sessions.length === 0) {
      if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
        recordFeatureDataSource('sessions', 'memory-cache', 'Retained in-memory cache');
        return includeUnpublished ? cached.data : cached.data.filter(s => s.isPublished !== false);
      }
      recordFeatureDataSource(
        'sessions',
        localSessions.length > 0 ? 'local-storage' : 'static-fallback-oct22',
        'Firestore sessions query unavailable'
      );
      return includeUnpublished ? fallbackSessions : fallbackSessions.filter(s => s.isPublished !== false);
    }

    const fullyMerged = mergeSessionsLists(sessions, localSessions);
    sessionsByCourseCache.set(courseId, { data: fullyMerged, timestamp: now });
    recordFeatureDataSource('sessions', 'firestore-server');
    return includeUnpublished ? fullyMerged : fullyMerged.filter(s => s.isPublished !== false);
  } catch (err) {
    logFirestoreDiagnostic(
      { operation: 'getSessionsByCourse', collection: 'sessions', path: `courses/${courseId}/sessions` },
      err
    );
    if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
      recordFeatureDataSource('sessions', 'memory-cache', 'Retained in-memory cache');
      return includeUnpublished ? cached.data : cached.data.filter(s => s.isPublished !== false);
    }
    recordFeatureDataSource(
      'sessions',
      localSessions.length > 0 ? 'local-storage' : 'static-fallback-oct22',
      String((err as any)?.code || err)
    );
    return includeUnpublished ? fallbackSessions : fallbackSessions.filter(s => s.isPublished !== false);
  }
}

export async function getSessionById(courseId: string, sessionId: string): Promise<Session | null> {
  try {
    let topSnap: any = null;
    let anySucceeded = false;

    // Prioritize top-level sessions query
    try {
      topSnap = await getDoc(doc(db, 'sessions', sessionId));
      anySucceeded = true;
    } catch {
      try {
        topSnap = await getDocFromCache(doc(db, 'sessions', sessionId));
        anySucceeded = true;
      } catch {
        // ignore
      }
    }

    if (topSnap && topSnap.exists()) {
      return {
        id: topSnap.id,
        ...topSnap.data(),
        _pendingSync: topSnap.metadata?.hasPendingWrites || isItemPendingSync(topSnap.id)
      } as Session;
    }

    // Fallback to subcollection if top-level does not exist
    try {
      const subSnap = await getDoc(doc(db, 'courses', courseId, 'sessions', sessionId));
      if (subSnap.exists()) {
        return {
          id: subSnap.id,
          courseId,
          ...subSnap.data(),
          _pendingSync: subSnap.metadata?.hasPendingWrites || isItemPendingSync(subSnap.id)
        } as Session;
      }
    } catch {
      // ignore
    }

    if (anySucceeded) {
      return null;
    }
  } catch (err) {
    console.warn('getSessionById live fetch notice:', err);
  }
  const localMatch = getLocalCustomSessions().find(
    s => s.id === sessionId || (s.courseId === courseId && matchesSessionIdentifier(s, sessionId))
  );
  if (localMatch) return localMatch;
  return (
    PRODUCTION_SESSIONS.find(
      s => s.id === sessionId || (s.courseId === courseId && matchesSessionIdentifier(s, sessionId))
    ) || null
  );
}

export async function resolveSessionFromRoute(
  sessionIdentifier?: string | null,
  coursesList?: Course[],
  preferredCourseId?: string | null,
  includeUnpublished = false
): Promise<{
  course: Course;
  session: Session;
  allCourseSessions: Session[];
  isRestricted?: boolean;
} | null> {
  try {
    const allCourses =
      coursesList && coursesList.length > 0 ? coursesList : await getCourses(true);
    if (allCourses.length === 0) return null;

    // Sort courses so preferredCourseId is checked first if provided
    const orderedCourses = [...allCourses].sort((a, b) => {
      if (preferredCourseId) {
        if (a.id === preferredCourseId) return -1;
        if (b.id === preferredCourseId) return 1;
      }
      return (a.order || 0) - (b.order || 0);
    });

    const courseWithSessions = await Promise.all(
      orderedCourses.map(async (course) => {
        const sessions = await getSessionsByCourse(course.id, true);
        return { course, sessions };
      })
    );

    if (sessionIdentifier && sessionIdentifier.trim()) {
      for (const { course, sessions } of courseWithSessions) {
        const match = sessions.find((s) => matchesSessionIdentifier(s, sessionIdentifier));
        if (match) {
          const isPublic = canAccessSessionPublicly(match, course);
          if (!isPublic && !includeUnpublished) {
            return {
              course,
              session: {
                id: match.id,
                courseId: course.id,
                title: 'Sesi Pembelajaran Belum Dipublikasikan',
                titleAr: '',
                description: '',
                order: match.order || 1,
                youtubeUrl: '',
                durationMinutes: 0,
                isPublished: false
              },
              allCourseSessions: [],
              isRestricted: true
            };
          }

          const visibleSessions = sessions.filter(
            (s) => includeUnpublished || s.isPublished
          );
          return {
            course,
            session: match,
            allCourseSessions: visibleSessions,
            isRestricted: false
          };
        }
      }
    }

    // Fallback when no specific sessionIdentifier was given (e.g. ?view=session-view)
    for (const { course, sessions } of courseWithSessions) {
      if (!includeUnpublished && !course.isPublished) continue;
      const visibleSessions = sessions.filter((s) => includeUnpublished || s.isPublished);
      if (visibleSessions.length > 0) {
        return {
          course,
          session: visibleSessions[0],
          allCourseSessions: visibleSessions,
          isRestricted: false
        };
      }
    }

    return null;
  } catch (err) {
    console.warn('resolveSessionFromRoute error:', err);
    return null;
  }
}

export async function saveSession(courseId: string, session: Partial<Session> & { title: string }): Promise<SaveResult<string>> {
  const id = session.id || `session-${Date.now()}`;
  const path = `courses/${courseId}/sessions/${id}`;
  logCrudDiagnostic('saveSession', path, 'start');
  try {
    await ensureFreshFirestoreAuthToken();

    // Check if this session previously belonged to another course so we can clean up its old subcollection document
    let previousCourseId: string | null = null;
    if (session.id) {
      try {
        const existingTopSnap = await getDoc(doc(db, 'sessions', id));
        if (existingTopSnap.exists()) {
          const existingTopData = existingTopSnap.data();
          if (existingTopData?.courseId && existingTopData.courseId !== courseId) {
            previousCourseId = existingTopData.courseId;
          }
        }
      } catch {
        // ignore pre-check notice
      }
    }

    const rawData = {
      id,
      courseId,
      title: session.title ? session.title.trim() : `Sesi ${session.order || 1}`,
      titleAr: session.titleAr || '',
      description: session.description || '',
      descriptionAr: session.descriptionAr || '',
      order: Number(session.order) || 1,
      youtubeUrl: session.youtubeUrl || '',
      pdfUrl: session.pdfUrl || '',
      pdfTitle: session.pdfTitle || (session.pdfUrl ? 'Naskah Pembelajaran PDF' : ''),
      googleDriveUrl: session.googleDriveUrl || '',
      lessonNotes: session.lessonNotes || '',
      durationMinutes: Number(session.durationMinutes) || 45,
      isPublished: session.isPublished ?? true,
      quizId: session.quizId || '',
      updatedAt: new Date().toISOString(),
      createdAt: session.createdAt || new Date().toISOString()
    };

    // Sanitize any undefined properties & validate string size before writing to Firestore
    const sessionData: Record<string, any> = {};
    for (const [key, value] of Object.entries(rawData)) {
      if (value !== undefined) {
        if (typeof value === 'string' && value.startsWith('data:') && value.length > 500000) {
          throw new Error(`Data "${key}" berisi berkas lokal terlalu besar (${Math.round(value.length / 1024)} KB) untuk disimpan langsung di Firestore (Batas maksimal dokumen Firestore adalah 1 MB). Harap gunakan Tautan Google Drive PDF atau unggah berkas yang lebih kecil.`);
        }
        sessionData[key] = value;
      }
    }

    const serializedSize = JSON.stringify(sessionData).length;
    if (serializedSize > 950000) {
      throw new Error(
        `Ukuran dokumen sesi (${Math.round(serializedSize / 1024)} KB) melebihi batas aman 1 MB Cloud Firestore. Harap kurangi ukuran gambar inline di dalam catatan materi atau gunakan tautan berkas eksternal.`
      );
    }

    await executeWithFreshAuthRetry(async () => {
      // 1. Save to subcollection for clean hierarchy
      await setDoc(doc(db, 'courses', courseId, 'sessions', id), sessionData, { merge: true });
      // 2. Also save to top-level sessions for flat queries
      await setDoc(doc(db, 'sessions', id), sessionData, { merge: true });
    });
    saveLocalCustomSession(sessionData as Session);

    // 2b. If moved from a different course, remove orphaned subcollection document from old course
    if (previousCourseId && previousCourseId !== courseId) {
      try {
        await deleteDoc(doc(db, 'courses', previousCourseId, 'sessions', id));
        const oldCourseRef = doc(db, 'courses', previousCourseId);
        const oldCourseDoc = await getDoc(oldCourseRef);
        if (oldCourseDoc.exists()) {
          const oldSubSnap = await getDocs(collection(db, 'courses', previousCourseId, 'sessions'));
          await updateDoc(oldCourseRef, {
            sessionsCount: oldSubSnap.size,
            updatedAt: new Date().toISOString()
          }).catch(() => {});
        }
      } catch (cleanupErr) {
        console.warn('Old course subcollection session cleanup notice:', cleanupErr);
      }
    }

    // 3. Update parent course sessionsCount
    try {
      const courseRef = doc(db, 'courses', courseId);
      const courseDoc = await getDoc(courseRef);
      if (courseDoc.exists()) {
        const subSnap = await getDocs(collection(db, 'courses', courseId, 'sessions'));
        await updateDoc(courseRef, {
          sessionsCount: subSnap.size,
          updatedAt: new Date().toISOString()
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Update course sessionsCount notice:', e);
    }

    // Verify server persistence
    let syncStatus: DataSyncStatus = 'synced';
    try {
      const vSnap = await getDocFromServer(doc(db, 'sessions', id));
      if (vSnap.exists()) {
        clearItemPendingSync(id);
        logCrudDiagnostic(`saveSession Server Verification [ID: ${id}]`, path, 'success');
      } else {
        syncStatus = 'pending';
        markItemPendingSync(id, 'Menunggu konfirmasi server Firestore');
      }
    } catch (vErr) {
      syncStatus = 'pending';
      markItemPendingSync(id, 'Verifikasi server tertunda karena batas kuota atau koneksi');
      console.warn('[saveSession] Server verification deferred (write queued in IndexedDB):', vErr);
    }

    invalidateServicesCache('sessions');
    invalidateServicesCache('courses');
    logCrudDiagnostic('saveSession', path, 'success');
    return {
      id,
      syncStatus,
      message: syncStatus === 'synced' ? MSG_SAVED_CLOUD : MSG_PENDING_SYNC
    };
  } catch (error) {
    logCrudDiagnostic('saveSession', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteSession(courseId: string, sessionId: string): Promise<void> {
  const path = `courses/${courseId}/sessions/${sessionId}`;
  logCrudDiagnostic('deleteSession', path, 'start');
  try {
    await executeWithFreshAuthRetry(async () => {
      // 1. Delete from subcollection
      await deleteDoc(doc(db, 'courses', courseId, 'sessions', sessionId));
      // 2. Delete from top-level sessions
      await deleteDoc(doc(db, 'sessions', sessionId));
    });
    removeLocalCustomSession(sessionId);
    clearItemPendingSync(sessionId);

    // 3. Unlink from any quizzes that reference this sessionId
    try {
      const quizzes = await getDocs(query(collection(db, 'quizzes'), where('sessionId', '==', sessionId)));
      if (!quizzes.empty) {
        for (const qDoc of quizzes.docs) {
          await updateDoc(doc(db, 'quizzes', qDoc.id), { sessionId: '' }).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Quiz unlink notice:', e);
    }

    // 4. Update parent course sessionsCount
    try {
      const courseRef = doc(db, 'courses', courseId);
      const courseDoc = await getDoc(courseRef);
      if (courseDoc.exists()) {
        const subSnap = await getDocs(collection(db, 'courses', courseId, 'sessions'));
        await updateDoc(courseRef, {
          sessionsCount: subSnap.size,
          updatedAt: new Date().toISOString()
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Update course sessionsCount on delete notice:', e);
    }

    invalidateServicesCache('sessions');
    invalidateServicesCache('courses');
    logCrudDiagnostic('deleteSession', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteSession', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==========================================
// QUIZZES (Cloud Firestore with Cache-First Fallback)
// ==========================================
export const LOCAL_QUIZZES_STORAGE_KEY = 'dars_custom_quizzes_v1';
export const DELETED_QUIZZES_STORAGE_KEY = 'dars_deleted_quizzes_v1';

export function getDeletedQuizIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(DELETED_QUIZZES_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function getLocalCustomQuizzes(): Quiz[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_QUIZZES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deleted = getDeletedQuizIds();
    return (Array.isArray(parsed) ? parsed : []).filter(q => q && q.id && !deleted.has(q.id));
  } catch {
    return [];
  }
}

export function saveLocalCustomQuiz(quiz: Quiz): void {
  if (typeof window === 'undefined' || !window.localStorage || !quiz || !quiz.id) return;
  try {
    const existing = getLocalCustomQuizzes();
    const idx = existing.findIndex((q) => q.id === quiz.id);
    if (idx >= 0) {
      existing[idx] = quiz;
    } else {
      existing.unshift(quiz);
    }
    localStorage.setItem(LOCAL_QUIZZES_STORAGE_KEY, JSON.stringify(existing));
  } catch (err) {
    console.warn('[saveLocalCustomQuiz] Storage write notice:', err);
  }
}

export function removeLocalCustomQuiz(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const existing = getLocalCustomQuizzes();
    const filtered = existing.filter((q) => q.id !== id);
    localStorage.setItem(LOCAL_QUIZZES_STORAGE_KEY, JSON.stringify(filtered));
    const set = getDeletedQuizIds();
    set.add(id);
    localStorage.setItem(DELETED_QUIZZES_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('[removeLocalCustomQuiz] Storage write notice:', err);
  }
}

export function mergeQuizzesLists(primary: Quiz[], secondary: Quiz[]): Quiz[] {
  const tombstones = getDeletedQuizIds();
  const map = new Map<string, Quiz>();

  for (const q of Array.isArray(secondary) ? secondary : []) {
    if (!q || !q.id || tombstones.has(q.id)) continue;
    map.set(q.id, q);
  }

  for (const q of Array.isArray(primary) ? primary : []) {
    if (!q || !q.id || tombstones.has(q.id)) continue;
    map.set(q.id, q);
  }

  return Array.from(map.values()).filter(q => !tombstones.has(q.id));
}

export async function getQuizById(quizId: string): Promise<Quiz | null> {
  try {
    let d;
    try {
      d = await getDoc(doc(db, 'quizzes', quizId));
    } catch {
      d = await getDocFromCache(doc(db, 'quizzes', quizId));
    }
    if (d && d.exists()) {
      recordFeatureDataSource('quizzes', d.metadata?.fromCache ? 'memory-cache' : 'firestore-server');
      return {
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Quiz;
    }
    const localMatch = getLocalCustomQuizzes().find(q => q.id === quizId);
    if (localMatch) return localMatch;
    return null;
  } catch (error) {
    console.warn('getQuizById live fetch notice:', error);
    recordFeatureDataSource('quizzes', 'static-fallback-oct22', String((error as any)?.code || error));
    const localMatch = getLocalCustomQuizzes().find(q => q.id === quizId);
    if (localMatch) return localMatch;
    return PRODUCTION_QUIZZES.find(q => q.id === quizId) || null;
  }
}

export async function getQuizzesByCourse(courseId: string): Promise<Quiz[]> {
  const localQuizzes = getLocalCustomQuizzes().filter(q => q.courseId === courseId);
  const fallbackQuizzes = mergeQuizzesLists(localQuizzes, PRODUCTION_QUIZZES.filter(q => q.courseId === courseId));

  try {
    const q = query(collection(db, 'quizzes'), where('courseId', '==', courseId));
    let snapshot;
    try {
      snapshot = await getDocs(q);
    } catch {
      snapshot = await getDocsFromCache(q);
    }
    if (snapshot && !snapshot.empty) {
      const list = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Quiz));
      recordFeatureDataSource('quizzes', snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server');
      return mergeQuizzesLists(list, localQuizzes);
    }
    return fallbackQuizzes;
  } catch (err) {
    console.warn('getQuizzesByCourse live fetch notice:', err);
    recordFeatureDataSource('quizzes', 'static-fallback-oct22', String((err as any)?.code || err));
    return fallbackQuizzes;
  }
}

export async function getAllQuizzes(): Promise<Quiz[]> {
  const localQuizzes = getLocalCustomQuizzes();
  const fallbackQuizzes = mergeQuizzesLists(localQuizzes, PRODUCTION_QUIZZES);

  try {
    const colRef = collection(db, 'quizzes');
    let snapshot;
    try {
      snapshot = await getDocs(colRef);
    } catch {
      snapshot = await getDocsFromCache(colRef);
    }
    if (snapshot && !snapshot.empty) {
      const list = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
        _pendingSync: d.metadata?.hasPendingWrites || isItemPendingSync(d.id)
      } as Quiz));
      recordFeatureDataSource('quizzes', snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server');
      return mergeQuizzesLists(list, localQuizzes);
    }
    return fallbackQuizzes;
  } catch (err) {
    console.warn('getAllQuizzes live fetch notice:', err);
    recordFeatureDataSource('quizzes', 'static-fallback-oct22', String((err as any)?.code || err));
    return fallbackQuizzes;
  }
}

export async function saveQuiz(quiz: Partial<Quiz> & { title: string; courseId: string; questions: any[] }): Promise<SaveResult<string>> {
  const id = quiz.id || `quiz-${Date.now()}`;
  const path = `quizzes/${id}`;
  logCrudDiagnostic('saveQuiz', path, 'start');
  try {
    const quizData = {
      ...quiz,
      id,
      title: quiz.title.trim(),
      passingScore: quiz.passingScore ?? 75,
      timeLimitMinutes: quiz.timeLimitMinutes ?? 0,
      maxAttempts: quiz.maxAttempts ?? 3,
      showAnswersAfterSubmit: quiz.showAnswersAfterSubmit ?? true,
      isPublished: quiz.isPublished ?? true,
      updatedAt: new Date().toISOString(),
      createdAt: quiz.createdAt || new Date().toISOString()
    };
    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'quizzes', id), quizData, { merge: true }));
    saveLocalCustomQuiz(quizData as Quiz);

    // Server verification read-back
    let syncStatus: DataSyncStatus = 'synced';
    try {
      const vSnap = await getDocFromServer(doc(db, 'quizzes', id));
      if (vSnap.exists()) {
        clearItemPendingSync(id);
        logCrudDiagnostic(`saveQuiz Server Verification [ID: ${id}]`, path, 'success');
      } else {
        syncStatus = 'pending';
        markItemPendingSync(id, 'Menunggu konfirmasi server Firestore');
      }
    } catch (vErr) {
      syncStatus = 'pending';
      markItemPendingSync(id, 'Verifikasi server tertunda karena batas kuota atau koneksi');
      console.warn('[saveQuiz] Server verification deferred (write queued in IndexedDB):', vErr);
    }

    // If quiz has sessionId, update that session's quizId
    if (quiz.sessionId && quiz.courseId) {
      await updateDoc(doc(db, 'courses', quiz.courseId, 'sessions', quiz.sessionId), { quizId: id }).catch(() => {});
      await updateDoc(doc(db, 'sessions', quiz.sessionId), { quizId: id }).catch(() => {});
      invalidateServicesCache('sessions');
    }

    logCrudDiagnostic('saveQuiz', path, 'success');
    return {
      id,
      syncStatus,
      message: syncStatus === 'synced' ? MSG_SAVED_CLOUD : MSG_PENDING_SYNC
    };
  } catch (error) {
    logCrudDiagnostic('saveQuiz', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteQuiz(quizId: string): Promise<void> {
  const path = `quizzes/${quizId}`;
  logCrudDiagnostic('deleteQuiz', path, 'start');
  try {
    await executeWithFreshAuthRetry(() => deleteDoc(doc(db, 'quizzes', quizId)));
    removeLocalCustomQuiz(quizId);
    clearItemPendingSync(quizId);

    // Clear quizId from any sessions
    const sessions = await getDocs(query(collection(db, 'sessions'), where('quizId', '==', quizId))).catch(() => null);
    if (sessions && !sessions.empty) {
      for (const sDoc of sessions.docs) {
        await updateDoc(doc(db, 'sessions', sDoc.id), { quizId: '' }).catch(() => {});
        const sessionData = sDoc.data();
        if (sessionData.courseId) {
          await updateDoc(doc(db, 'courses', sessionData.courseId, 'sessions', sDoc.id), { quizId: '' }).catch(() => {});
        }
      }
    }
    invalidateServicesCache('sessions');
    logCrudDiagnostic('deleteQuiz', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteQuiz', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==========================================
// ENROLLMENTS & LEARNING PROGRESS
// ==========================================
export async function getEnrollment(userId: string, courseId: string): Promise<Enrollment | null> {
  const enrollmentId = `${userId}_${courseId}`;
  try {
    const d = await getDoc(doc(db, 'enrollments', enrollmentId));
    if (d.exists()) {
      return { id: d.id, ...d.data() } as Enrollment;
    }
    return null;
  } catch (error) {
    console.warn('Could not fetch enrollment:', error);
    return null;
  }
}

export async function getUserEnrollments(userId: string): Promise<Enrollment[]> {
  try {
    const q = query(collection(db, 'enrollments'), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Enrollment));
  } catch (error) {
    console.warn('Could not fetch user enrollments:', error);
    return [];
  }
}

export async function enrollUser(userId: string, courseId: string): Promise<Enrollment> {
  const enrollmentId = `${userId}_${courseId}`;
  const path = `enrollments/${enrollmentId}`;
  try {
    const newEnrollment: Enrollment = {
      id: enrollmentId,
      userId,
      courseId,
      enrolledAt: new Date().toISOString(),
      completedSessionIds: [],
      progressPercent: 0,
      isCompleted: false
    };
    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'enrollments', enrollmentId), newEnrollment, { merge: true }));
    return newEnrollment;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function isSessionQuizSatisfied(
  userId: string,
  courseId: string,
  sessionId: string
): Promise<{ satisfied: boolean; reason?: string; quiz?: Quiz | null }> {
  try {
    const session = await getSessionById(sessionId, courseId);
    if (!session) {
      return { satisfied: true };
    }

    const attempts = await getUserQuizAttempts(userId);

    // 1. Strict sequential validation: verify all preceding sessions in this course have satisfied quizzes
    try {
      const courseSessions = await getSessionsByCourse(courseId);
      if (courseSessions && courseSessions.length > 0) {
        const sorted = [...courseSessions].sort((a, b) => (a.order || 0) - (b.order || 0));
        const targetIdx = sorted.findIndex(s => s.id === sessionId);
        if (targetIdx > 0) {
          const preceding = sorted.slice(0, targetIdx);
          for (const prev of preceding) {
            if (typeof prev.quizId === 'string' && prev.quizId.trim().length > 0) {
              const prevQuiz = await getQuizById(prev.quizId.trim());
              if (prevQuiz && prevQuiz.isPublished !== false) {
                const prevCheck = canCompleteSession(prev, prevQuiz, attempts);
                if (!prevCheck.allowed) {
                  return {
                    satisfied: false,
                    reason: `Kuis pada sesi sebelumnya (${prev.title}) belum diselesaikan atau belum lulus. Pembelajaran harus diselesaikan secara berurutan.`,
                    quiz: prevQuiz
                  };
                }
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('Preceding session quiz validation check skipped:', e);
    }

    // 2. Validate current session quiz
    if (typeof session.quizId === 'string' && session.quizId.trim().length > 0) {
      const quiz = await getQuizById(session.quizId.trim());
      if (quiz && quiz.isPublished !== false) {
        const check = canCompleteSession(session, quiz, attempts);
        return {
          satisfied: check.allowed,
          reason: check.reason,
          quiz
        };
      }
    }

    return { satisfied: true };
  } catch (err) {
    console.warn('isSessionQuizSatisfied verification notice:', err);
    return { satisfied: true };
  }
}

export async function markSessionCompleted(
  userId: string,
  courseId: string,
  sessionId: string,
  totalSessionsCount: number
): Promise<Enrollment> {
  const enrollmentId = `${userId}_${courseId}`;
  const path = `enrollments/${enrollmentId}`;

  // Strict validation: Verify whether the session requires a quiz and whether the user has passed
  const quizCheck = await isSessionQuizSatisfied(userId, courseId, sessionId);
  if (!quizCheck.satisfied) {
    const err = new Error(quizCheck.reason || 'Silakan kerjakan kuis sesi ini terlebih dahulu sebelum menyelesaikan pembelajaran.');
    (err as any).code = 'QUIZ_REQUIRED';
    (err as any).quiz = quizCheck.quiz;
    throw err;
  }

  try {
    const existing = await getEnrollment(userId, courseId);
    let completed = existing ? [...(existing.completedSessionIds || [])] : [];
    if (!completed.includes(sessionId)) {
      completed.push(sessionId);
    }
    const progressPercent = totalSessionsCount > 0 
      ? Math.min(100, Math.round((completed.length / totalSessionsCount) * 100))
      : 100;
    const isCompleted = progressPercent >= 100;

    const data: Partial<Enrollment> = {
      id: enrollmentId,
      userId,
      courseId,
      lastSessionId: sessionId,
      completedSessionIds: completed,
      progressPercent,
      isCompleted,
      ...(isCompleted && !existing?.isCompleted ? { completedAt: new Date().toISOString() } : {})
    };

    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'enrollments', enrollmentId), data, { merge: true }));
    return {
      ...(existing || { enrolledAt: new Date().toISOString() }),
      ...data
    } as Enrollment;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// QUIZ ATTEMPTS & GRADING
// ==========================================
export async function saveQuizAttempt(attempt: Omit<QuizAttempt, 'id'>): Promise<string> {
  const attemptId = `${attempt.userId}_${attempt.quizId}_${Date.now()}`;
  const path = `quizAttempts/${attemptId}`;
  try {
    const fullAttempt: QuizAttempt = {
      ...attempt,
      id: attemptId
    };
    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'quizAttempts', attemptId), fullAttempt));

    // Persist to local cache for instant UI availability & offline resilience
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const key = `dars_quiz_attempts_${attempt.userId}`;
        const raw = localStorage.getItem(key);
        const existingList: QuizAttempt[] = raw ? JSON.parse(raw) : [];
        const deduped = [fullAttempt, ...existingList.filter(a => a.id !== attemptId)];
        localStorage.setItem(key, JSON.stringify(deduped.slice(0, 100)));
      } catch {}
    }

    return attemptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getUserQuizAttempts(userId: string): Promise<QuizAttempt[]> {
  try {
    const q = query(collection(db, 'quizAttempts'), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    const serverAttempts = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QuizAttempt));

    // Cache locally
    if (typeof window !== 'undefined' && window.localStorage && serverAttempts.length > 0) {
      try {
        localStorage.setItem(`dars_quiz_attempts_${userId}`, JSON.stringify(serverAttempts));
      } catch {}
    }

    // Merge with any freshly saved local attempts not yet synced
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem(`dars_quiz_attempts_${userId}`);
        if (raw) {
          const localList: QuizAttempt[] = JSON.parse(raw);
          const serverIds = new Set(serverAttempts.map(a => a.id));
          for (const localAttempt of localList) {
            if (!serverIds.has(localAttempt.id)) {
              serverAttempts.push(localAttempt);
            }
          }
        }
      } catch {}
    }

    return serverAttempts;
  } catch (error) {
    console.warn('Could not fetch user quiz attempts from Firestore, using local cache:', error);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem(`dars_quiz_attempts_${userId}`);
        if (raw) {
          return JSON.parse(raw);
        }
      } catch {}
    }
    return [];
  }
}


export async function getAllQuizAttempts(): Promise<QuizAttempt[]> {
  try {
    const snapshot = await getDocs(collection(db, 'quizAttempts'));
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as QuizAttempt));
  } catch (error) {
    console.warn('Could not fetch all quiz attempts:', error);
    return [];
  }
}

// ==========================================
// USER PROFILES & ADMIN ROLE
// ==========================================
const USER_PROFILE_CACHE_PREFIX = 'dars_user_profile_v1_';

function readCachedUserProfile(userId: string): UserProfile | null {
  if (typeof window === 'undefined' || !window.localStorage || !userId) return null;
  try {
    const raw = localStorage.getItem(`${USER_PROFILE_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id === userId) {
      return parsed as UserProfile;
    }
  } catch {
    // Ignore localStorage parse errors
  }
  return null;
}

function writeCachedUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined' || !window.localStorage || !profile?.id) return;
  try {
    localStorage.setItem(`${USER_PROFILE_CACHE_PREFIX}${profile.id}`, JSON.stringify(profile));
  } catch {
    // Ignore localStorage write errors
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const cached = readCachedUserProfile(userId);
  if (!hasActiveFirestoreAuthToken()) {
    return cached;
  }
  try {
    const d = await getDoc(doc(db, 'users', userId));
    if (d.exists()) {
      const profile = { id: d.id, ...d.data() } as UserProfile;
      writeCachedUserProfile(profile);
      return profile;
    }
    return cached;
  } catch (error) {
    console.warn('Could not fetch user profile:', error);
    return cached;
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const path = `users/${profile.id}`;
  const cleanProfile = Object.fromEntries(
    Object.entries(profile).filter(([, val]) => val !== undefined)
  ) as unknown as UserProfile;

  // Always persist to local cache immediately
  writeCachedUserProfile(cleanProfile);

  // Do not send an unauthenticated write to Firestore if the auth token is expired/unavailable
  if (!hasActiveFirestoreAuthToken()) {
    return;
  }

  try {
    await setDoc(doc(db, 'users', profile.id), cleanProfile, { merge: true });
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'saveUserProfile', path }, error);
  }
}

export async function checkIsAdmin(userId: string, email?: string | null): Promise<boolean> {
  if (isPlatformAdminEmail(email)) {
    return true;
  }
  const cached = readCachedUserProfile(userId);
  if (!hasActiveFirestoreAuthToken()) {
    return cached?.role === 'admin';
  }
  try {
    const adminDoc = await getDoc(doc(db, 'admins', userId));
    if (adminDoc.exists()) {
      return true;
    }
    const userDoc = await getDoc(doc(db, 'users', userId));
    if (userDoc.exists() && userDoc.data()?.role === 'admin') {
      return true;
    }
  } catch {
    // If not readable or doesn't exist, check cached role
  }
  return cached?.role === 'admin';
}

export async function bootstrapAdmin(userId: string, email: string): Promise<void> {
  if (!hasActiveFirestoreAuthToken()) {
    return;
  }
  try {
    await setDoc(doc(db, 'admins', userId), {
      id: userId,
      email,
      role: 'admin',
      addedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.warn('Admin bootstrap notice:', err);
  }
}

export async function getAllUsers(): Promise<UserProfile[]> {
  try {
    const snapshot = await getDocs(collection(db, 'users'));
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as UserProfile));
  } catch (error) {
    console.warn('Could not fetch users list:', error);
    return [];
  }
}

// ==========================================
// FILE STORAGE UPLOAD WITH FALLBACK
// ==========================================
async function compressImageForUpload(file: File, maxDim = 500): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  return new Promise((resolve) => {
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve(file);
      }
    }, 3000);

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          if (!resolved) {
            resolved = true;
            clearTimeout(timeout);
            resolve(file);
          }
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!resolved) {
              resolved = true;
              clearTimeout(timeout);
              if (!blob) {
                resolve(file);
                return;
              }
              const compressed = new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.jpg', {
                type: 'image/jpeg',
                lastModified: Date.now()
              });
              resolve(compressed);
            }
          },
          'image/jpeg',
          0.70
        );
      };
      img.onerror = () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeout);
          resolve(file);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve(file);
      }
    };
    reader.readAsDataURL(file);
  });
}

function readAsDataURLFallback(file: File, onProgress?: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    // STRICT CHECK: Cloud Firestore has a 1,048,576 bytes (1 MB) document limit.
    // If a raw file is > 450 KB, converting to Base64 data URL yields > 600 KB string which risks exceeding Firestore document limit.
    if (file.size > 450 * 1024) {
      reject(new Error(`Ukuran berkas (${(file.size / (1024 * 1024)).toFixed(1)} MB) terlalu besar untuk disimpan langsung sebagai Data URL di Firestore (Batas maksimal dokumen Firestore adalah 1 MB). Harap pastikan koneksi internet Anda stabil untuk mengunggah ke Firebase Storage, atau gunakan Tautan Google Drive PDF.`));
      return;
    }

    if (onProgress) onProgress(40);
    const reader = new FileReader();
    reader.onload = () => {
      if (onProgress) onProgress(100);
      if (typeof reader.result === 'string') {
        if (reader.result.length > 550000) {
          reject(new Error(`Teks data URL berkas terlalu panjang (${Math.round(reader.result.length / 1024)} KB). Harap gunakan Tautan Google Drive PDF.`));
          return;
        }
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas lokal.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas lokal.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadFileToStorage(
  file: File,
  folder: 'covers' | 'pdfs' | 'documents' | 'avatars' | 'blog_covers' | 'blog_images' | 'article_audio' | 'instructor_profile' | 'library_covers',
  onProgress?: (percent: number) => void
): Promise<string> {
  const targetFile = file.type.startsWith('image/')
    ? await compressImageForUpload(file, folder === 'avatars' ? 400 : 800)
    : file;

  console.log(`[Storage Upload] Starting upload for ${targetFile.name} (${targetFile.size} bytes, type: ${targetFile.type}) to folder /${folder}`);
  if (onProgress) onProgress(10);

  return new Promise<string>((resolve, reject) => {
    let completed = false;
    let uploadTask: any = null;

    // Timeout duration: Images get 20s, PDFs get 90s to complete upload to Firebase Storage
    const maxTimeoutMs = targetFile.size > 1000000 ? 90000 : 20000;
    let timeoutTimer: any = null;

    const resetTimeout = () => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      timeoutTimer = setTimeout(() => {
        if (!completed) {
          completed = true;
          console.warn(`[Storage Upload] Firebase Storage upload timed out after ${maxTimeoutMs / 1000}s without completion.`);
          try {
            if (uploadTask && typeof uploadTask.cancel === 'function') {
              uploadTask.cancel();
            }
          } catch (e) {
            // Ignore
          }
          readAsDataURLFallback(targetFile, onProgress).then(resolve).catch(reject);
        }
      }, maxTimeoutMs);
    };

    resetTimeout();

    try {
      const fileExt = targetFile.name.split('.').pop() || 'jpg';
      const cleanFileName = targetFile.name.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 30);
      const storageRef = ref(storage, `${folder}/${Date.now()}_${cleanFileName}.${fileExt}`);

      uploadTask = uploadBytesResumable(storageRef, targetFile);

      uploadTask.on(
        'state_changed',
        (snapshot: any) => {
          if (completed) return;
          resetTimeout(); // Keep extending timeout as long as progress is happening
          const total = snapshot.totalBytes || targetFile.size || 1;
          const transferred = snapshot.bytesTransferred || 0;
          const pct = Math.min(99, Math.max(10, Math.round((transferred / total) * 100)));

          if (onProgress) onProgress(pct);
          console.log(`[Storage Upload] Task progress: ${pct}% (${transferred}/${total} bytes), state: ${snapshot.state}`);
        },
        (error: any) => {
          if (completed) return;
          completed = true;
          if (timeoutTimer) clearTimeout(timeoutTimer);
          console.warn('[Storage Upload] Firebase Storage task error:', error?.code || error?.message || error);
          readAsDataURLFallback(targetFile, onProgress).then(resolve).catch(reject);
        },
        async () => {
          if (completed) return;
          completed = true;
          if (timeoutTimer) clearTimeout(timeoutTimer);
          try {
            const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
            console.log('[Storage Upload] Upload succeeded! Download URL generated successfully.');
            if (onProgress) onProgress(100);
            resolve(downloadUrl);
          } catch (err) {
            console.warn('[Storage Upload] getDownloadURL failed, switching to Data URL fallback:', err);
            readAsDataURLFallback(targetFile, onProgress).then(resolve).catch(reject);
          }
        }
      );
    } catch (err) {
      if (!completed) {
        completed = true;
        if (timeoutTimer) clearTimeout(timeoutTimer);
        console.warn('[Storage Upload] Exception initializing uploadTask:', err);
        readAsDataURLFallback(targetFile, onProgress).then(resolve).catch(reject);
      }
    }
  });
}

// ==========================================
// EXPLICIT DATABASE SEEDING (Admin Triggered)
// ==========================================
export async function seedInitialDatabase(): Promise<{ categories: number; courses: number; sessions: number; quizzes: number }> {
  let catCount = 0;
  let courseCount = 0;
  let sessionCount = 0;
  let quizCount = 0;

  try {
    // 1. Categories
    for (const cat of SEED_CATEGORIES) {
      await setDoc(doc(db, 'categories', cat.id), cat, { merge: true });
      catCount++;
    }

    // 2. Courses
    for (const crs of SEED_COURSES) {
      await setDoc(doc(db, 'courses', crs.id), crs, { merge: true });
      courseCount++;
    }

    // 3. Sessions
    for (const ses of SEED_SESSIONS) {
      await setDoc(doc(db, 'courses', ses.courseId, 'sessions', ses.id), ses, { merge: true });
      await setDoc(doc(db, 'sessions', ses.id), ses, { merge: true });
      sessionCount++;
    }

    // 4. Quizzes
    for (const qz of SEED_QUIZZES) {
      await setDoc(doc(db, 'quizzes', qz.id), qz, { merge: true });
      quizCount++;
    }

    // Set initialization marker
    await setDoc(doc(db, 'system', 'initialized'), {
      initialized: true,
      seededAt: new Date().toISOString(),
      version: '1.0'
    }, { merge: true });

    return { categories: catCount, courses: courseCount, sessions: sessionCount, quizzes: quizCount };
  } catch (error) {
    console.error('Error during database seed:', error);
    throw error;
  }
}

// ==========================================
// CLEANUP SEED/DUMMY DATA FROM FIRESTORE
// ==========================================
export async function deleteSeedDummyDataFromFirestore(): Promise<{ deletedCourses: number; deletedCategories: number; deletedQuizzes: number }> {
  let deletedCourses = 0;
  let deletedCategories = 0;
  let deletedQuizzes = 0;

  try {
    // Delete seed courses
    for (const crs of SEED_COURSES) {
      const d = await getDoc(doc(db, 'courses', crs.id)).catch(() => null);
      if (d && d.exists()) {
        await deleteCourse(crs.id);
        deletedCourses++;
      }
    }

    // Delete seed categories if requested
    for (const cat of SEED_CATEGORIES) {
      const d = await getDoc(doc(db, 'categories', cat.id)).catch(() => null);
      if (d && d.exists()) {
        await deleteCategory(cat.id);
        deletedCategories++;
      }
    }

    // Delete seed quizzes
    for (const qz of SEED_QUIZZES) {
      const d = await getDoc(doc(db, 'quizzes', qz.id)).catch(() => null);
      if (d && d.exists()) {
        await deleteQuiz(qz.id);
        deletedQuizzes++;
      }
    }

    // Also delete dummy seed blog posts if present
    await deleteDummyBlogPostsFromFirestore().catch(() => 0);

    return { deletedCourses, deletedCategories, deletedQuizzes };
  } catch (error) {
    console.error('Error deleting seed dummy data:', error);
    throw error;
  }
}

// ==========================================
// BLOG POSTS (Cloud Firestore)
// ==========================================

export const INITIAL_BLOG_POSTS: BlogPost[] = [
  {
    id: 'post-1',
    title: "Menuntut Ilmu Syar'i: Keutamaan, Niat, dan Adab Para Penuntut Ilmu",
    titleAr: "طَلَبُ العِلْمِ الشَّرْعِيِّ: فَضْلُهُ وَنِيَّتُهُ وَآدَابُهُ",
    slug: 'menuntut-ilmu-syari-keutamaan-niat-dan-adab',
    excerpt: "Memahami betapa tingginya kedudukan ilmu agama dalam Islam serta pentingnya meluruskan niat dan menjaga adab dalam majelis ilmu.",
    content: `
      <h2>Keutamaan Menuntut Ilmu Agama dalam Al-Qur'an dan As-Sunnah</h2>
      <p>Ilmu syar'i adalah lentera penerang jalan seorang hamba menuju keridhaan Allah Subhanahu wa Ta'ala. Dalam Al-Qur'an, Allah menegaskan kedudukan mulia orang-orang yang berilmu:</p>
      <blockquote class="my-4 border-l-4 border-emerald-600 pl-4 italic text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-900/60 p-3 rounded-r-xl">
        "Niscaya Allah akan meninggikan orang-orang yang beriman di antaramu dan orang-orang yang diberi ilmu pengetahuan beberapa derajat." (QS. Al-Mujadilah: 11)
      </blockquote>
      <p>Rasulullah صلى الله عليه وسلم juga bersabda dalam hadits shahih riwayat Muslim:</p>
      <div class="my-4 p-4 bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-right font-amiri text-xl text-emerald-800 dark:text-emerald-300" dir="rtl">
        مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا، سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ
      </div>
      <p class="text-xs text-stone-500 mb-4">"Barangsiapa menempuh suatu jalan untuk mencari ilmu, maka Allah akan memudahkan baginya jalan menuju surga." (HR. Muslim)</p>
      
      <h2>3 Adab Utama Penuntut Ilmu</h2>
      <ol class="list-decimal pl-6 space-y-2 my-3">
        <li><strong>Ikhlas Niat Karena Allah:</strong> Membersihkan niat dari mencari pujian, kedudukan, atau popularitas duniawi.</li>
        <li><strong>Menghormati Guru & Majelis:</strong> Mendengarkan dengan khusyuk dan mencatat faedah ilmu dengan cermat.</li>
        <li><strong>Mengamalkan Ilmu:</strong> Buah dari ilmu adalah amal shalih dan akhlak yang mulia.</li>
      </ol>
    `,
    coverImageUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?q=80&w=1200&auto=format&fit=crop',
    coverImageCaption: 'Kitab-kitab turats dan naskah klasik keilmuan Islam',
    category: 'Adab & Akhlak',
    tags: ['Ilmu Syar\'i', 'Adab', 'Keutamaan Ilmu', 'Tazkiyah'],
    status: 'published',
    isFeatured: true,
    authorName: 'Osama',
    authorRole: 'Pengasuh Dars with Osama',
    readingTimeMinutes: 4,
    viewsCount: 142,
    publishedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 3).toISOString()
  },
  {
    id: 'post-2',
    title: "Panduan Tadabbur Al-Qur'an: Memahami Makna dan Meresapi Renungan Ayat",
    titleAr: "دَلِيلُ تَدَبُّرِ القُرْآنِ الكَرِيمِ",
    slug: 'panduan-tadabbur-al-quran-memahami-makna-dan-renungan',
    excerpt: "Langkah-langkah praktis bagi setiap muslim untuk menyelami keindahan serta hikmah Al-Qur'an dalam kehidupan sehari-hari.",
    content: `
      <h2>Apa itu Tadabbur Al-Qur'an?</h2>
      <p>Tadabbur adalah merenungkan makna ayat-ayat Al-Qur'an secara mendalam hingga pesan Allah meresap ke dalam jiwa dan menggerakkan anggota badan untuk beramal.</p>
      <h2>Langkah Praktis Bertadabbur</h2>
      <ul class="list-disc pl-6 space-y-2 my-3">
        <li>Membaca dengan tartil dan perlahan.</li>
        <li>Merujuk kitab tafsir mu'tabar seperti Tafsir Ibn Katsir atau Tafsir As-Sa'di.</li>
        <li>Menghubungkan pesan ayat dengan kondisi diri dan berdoa memohon taufik.</li>
      </ul>
    `,
    coverImageUrl: 'https://images.unsplash.com/photo-1609599006353-e629aaabfeae?q=80&w=1200&auto=format&fit=crop',
    coverImageCaption: 'Membaca Al-Qur\'an dengan khusyuk dan tadabbur',
    category: 'Tafsir & Al-Qur\'an',
    tags: ['Al-Qur\'an', 'Tadabbur', 'Tafsir', 'Ibadah'],
    status: 'published',
    isFeatured: false,
    authorName: 'Osama',
    authorRole: 'Pengasuh Dars with Osama',
    readingTimeMinutes: 5,
    viewsCount: 98,
    publishedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 7).toISOString()
  }
];

// Helper functions for persistent client-side blog post storage
const LOCAL_BLOG_STORAGE_KEY = 'dars_custom_blog_posts_v1';
const DELETED_BLOG_POSTS_STORAGE_KEY = 'dars_deleted_blog_post_ids_v1';

export function getDeletedBlogPostIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = localStorage.getItem(DELETED_BLOG_POSTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch (err) {
    console.warn('[getDeletedBlogPostIds] Notice reading deleted posts storage:', err);
    return new Set();
  }
}

export function addDeletedBlogPostId(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const set = getDeletedBlogPostIds();
    set.add(id);
    localStorage.setItem(DELETED_BLOG_POSTS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('[addDeletedBlogPostId] Notice writing deleted post storage:', err);
  }
}

export function getLocalCustomBlogPosts(): BlogPost[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_BLOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deleted = getDeletedBlogPostIds();
    return (Array.isArray(parsed) ? parsed : []).filter(p => p && p.id && !deleted.has(p.id));
  } catch (err) {
    console.warn('[getLocalCustomBlogPosts] Notice parsing local blog storage:', err);
    return [];
  }
}

export function saveLocalCustomBlogPost(post: BlogPost): void {
  if (typeof window === 'undefined' || !window.localStorage || !post || !post.id) return;
  try {
    const existing = getLocalCustomBlogPosts();
    const idx = existing.findIndex((p) => p.id === post.id || (p.slug && p.slug === post.slug));
    if (idx >= 0) {
      existing[idx] = post;
    } else {
      existing.unshift(post);
    }
    localStorage.setItem(LOCAL_BLOG_STORAGE_KEY, JSON.stringify(existing));
  } catch (err) {
    // NEVER delete LOCAL_BLOG_STORAGE_KEY on write error — protect existing local articles
    console.warn('[saveLocalCustomBlogPost] Notice writing to local blog storage:', err);
  }
}

export function removeLocalCustomBlogPost(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !id) return;
  try {
    const existing = getLocalCustomBlogPosts();
    const filtered = existing.filter((p) => p.id !== id);
    localStorage.setItem(LOCAL_BLOG_STORAGE_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.warn('[removeLocalCustomBlogPost] Notice removing from local blog storage:', err);
  }
}

export function mergeBlogPostsLists(primary: BlogPost[], secondary: BlogPost[], explicitDeletedIds?: Set<string>): BlogPost[] {
  const tombstones = explicitDeletedIds || getDeletedBlogPostIds();
  const map = new Map<string, BlogPost>();

  for (const p of Array.isArray(secondary) ? secondary : []) {
    if (!p || !p.id || tombstones.has(p.id)) continue;
    map.set(p.id, p);
  }

  for (const p of Array.isArray(primary) ? primary : []) {
    if (!p || !p.id || tombstones.has(p.id)) continue;
    const existing = map.get(p.id);
    if (!existing) {
      map.set(p.id, p);
    } else {
      const timePrimary = new Date(p.updatedAt || p.createdAt || 0).getTime() || 0;
      const timeExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime() || 0;
      if (timePrimary >= timeExisting) {
        map.set(p.id, p);
      }
    }
  }

  return Array.from(map.values()).filter(p => !tombstones.has(p.id));
}

export async function getBlogPosts(includeDrafts = false, forceRefresh = false): Promise<BlogPost[]> {
  const now = Date.now();

  if (!forceRefresh && blogPostsCache && now - blogPostsCache.timestamp < CACHE_TTL_MS) {
    recordFeatureDataSource('blogPosts', 'memory-cache');
    return filterProductionBlogPosts(blogPostsCache.data, includeDrafts);
  }

  try {
    const snapshot = await getDocs(collection(db, 'blogPosts'));
    if (snapshot.empty && snapshot.metadata?.fromCache) {
      throw new Error('Client is offline and local cache is empty for blogPosts');
    }
    const rawPosts = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as BlogPost));
    // Preserve and merge any locally backed-up custom blog posts (NEVER delete localStorage!)
    const localPosts = getLocalCustomBlogPosts();
    const mergedPosts = mergeBlogPostsLists(rawPosts, localPosts);
    const filtered = filterProductionBlogPosts(mergedPosts, true);

    blogPostsCache = { data: filtered, timestamp: now };
    recordFeatureDataSource(
      'blogPosts',
      snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server'
    );
    return filterProductionBlogPosts(filtered, includeDrafts);
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getBlogPosts', collection: 'blogPosts' }, err);
    if (blogPostsCache && Array.isArray(blogPostsCache.data) && blogPostsCache.data.length > 0) {
      recordFeatureDataSource('blogPosts', 'memory-cache', 'Retained in-memory cache');
      return filterProductionBlogPosts(blogPostsCache.data, includeDrafts);
    }
    const localPosts = getLocalCustomBlogPosts();
    const mergedFallback = mergeBlogPostsLists(localPosts, PRODUCTION_BLOG_POSTS);
    recordFeatureDataSource(
      'blogPosts',
      localPosts.length > 0 ? 'local-storage' : 'static-fallback-oct22',
      String((err as any)?.code || err)
    );
    return filterProductionBlogPosts(mergedFallback, includeDrafts);
  }
}

export async function deleteDummyBlogPostsFromFirestore(): Promise<number> {
  let count = 0;
  for (const post of INITIAL_BLOG_POSTS) {
    try {
      await deleteDoc(doc(db, 'blogPosts', post.id));
      count++;
    } catch (err) {
      // ignore if not exists
    }
  }
  invalidateServicesCache('blog');
  return count;
}

export async function getBlogPostBySlug(slug: string, forceRefresh = false): Promise<BlogPost | null> {
  const cleanSlug = (slug || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  // 1. Check in-memory cache if valid and not forced
  if (!forceRefresh && blogPostsCache && Date.now() - blogPostsCache.timestamp < CACHE_TTL_MS && Array.isArray(blogPostsCache.data)) {
    const found = blogPostsCache.data.find(
      p => (p.slug || '').toLowerCase() === cleanSlug || p.id === slug
    );
    if (found && !isDummySeedBlogPost(found)) return found;
  }

  // 2. Live query Cloud Firestore directly (Authoritative Source of Truth)
  try {
    const q = query(collection(db, 'blogPosts'), where('slug', '==', cleanSlug));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const docSnap = snapshot.docs[0];
      const post = { id: docSnap.id, ...docSnap.data() } as BlogPost;
      if (!isDummySeedBlogPost(post)) {
        return post;
      }
      return null;
    }

    // Also check if slug passed is actually a document ID
    const directDoc = await getDoc(doc(db, 'blogPosts', slug));
    if (directDoc.exists()) {
      const post = { id: directDoc.id, ...directDoc.data() } as BlogPost;
      if (!isDummySeedBlogPost(post)) {
        return post;
      }
    }
    return null;
  } catch (error) {
    console.warn('getBlogPostBySlug live fetch notice:', error);
    // 3. Fallback to production cache only when Firestore query fails
    const prodMatch = PRODUCTION_BLOG_POSTS.find(
      p => (p.slug || '').toLowerCase() === cleanSlug || p.id === slug
    );
    return prodMatch || null;
  }
}

export async function getBlogPostById(id: string, forceRefresh = false): Promise<BlogPost | null> {
  if (!id) return null;

  // 1. Check in-memory cache if valid and not forced
  if (!forceRefresh && blogPostsCache && Date.now() - blogPostsCache.timestamp < CACHE_TTL_MS && Array.isArray(blogPostsCache.data)) {
    const found = blogPostsCache.data.find(p => p.id === id);
    if (found && !isDummySeedBlogPost(found)) return found;
  }

  // 2. Live query Cloud Firestore directly (Authoritative Source of Truth)
  try {
    const d = await getDoc(doc(db, 'blogPosts', id));
    if (d.exists()) {
      const post = { id: d.id, ...d.data() } as BlogPost;
      if (!isDummySeedBlogPost(post)) {
        return post;
      }
    }
    return null;
  } catch (error) {
    console.warn('getBlogPostById live fetch notice:', error);
    // 3. Fallback to production cache only when Firestore query fails
    const prodMatch = PRODUCTION_BLOG_POSTS.find(p => p.id === id);
    return prodMatch || null;
  }
}

export async function saveBlogPost(post: Partial<BlogPost> & { title: string }): Promise<string> {
  const id = post.id || `post-${Date.now()}`;
  const path = `blogPosts/${id}`;
  logCrudDiagnostic('saveBlogPost', path, 'start');

  let baseSlug = (post.slug || post.title)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  if (!baseSlug) baseSlug = `artikel-${Date.now()}`;

  let finalSlug = baseSlug;
  try {
    const existingWithSlug = await getBlogPostBySlug(finalSlug, true);
    if (existingWithSlug && existingWithSlug.id !== id) {
      finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }
  } catch (err) {
    // ignore
  }

  const sanitizedContent = sanitizeRichTextHtml(post.content || '');
  const normalizedContent = normalizeArticleHtmlImages(sanitizedContent);
  const wordCount = normalizedContent.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 180));

  const now = new Date().toISOString();
  const status: 'published' | 'draft' = post.status === 'draft' ? 'draft' : 'published';

  // Manage publishedAt date based on status
  let publishedAt = post.publishedAt || '';
  if (status === 'published') {
    if (!publishedAt) publishedAt = now;
  } else {
    // For drafts, retain existing publishedAt if present or keep empty
    publishedAt = post.publishedAt || '';
  }

  const data: Record<string, any> = {
    id,
    title: post.title.trim(),
    titleAr: post.titleAr || '',
    slug: finalSlug,
    excerpt: post.excerpt || '',
    content: normalizedContent,
    contentAr: post.contentAr || '',
    coverImageUrl: post.coverImageUrl || '',
    coverImageCaption: post.coverImageCaption || '',
    category: post.category || 'Kajian Umum',
    tags: Array.isArray(post.tags) ? post.tags : [],
    status,
    isFeatured: Boolean(post.isFeatured),
    authorName: post.authorName || 'Osama',
    authorPhoto: post.authorPhoto || '',
    authorRole: post.authorRole || 'Pengasuh Dars with Osama',
    readingTimeMinutes,
    viewsCount: Number(post.viewsCount) || 0,
    publishedAt,
    createdAt: post.createdAt || now,
    updatedAt: now,
    isCustomPost: true,
    isUserModified: true
  };

  if (post.audioConfig) {
    data.audioConfig = {
      enabled: Boolean(post.audioConfig.enabled),
      mode: post.audioConfig.mode || 'speech',
      speechRate: Number(post.audioConfig.speechRate) || 1.0,
      speechVoiceName: post.audioConfig.speechVoiceName || '',
      customAudioUrl: post.audioConfig.customAudioUrl || ''
    };
  }

  const serializedSize = JSON.stringify(data).length;
  if (serializedSize > 950000) {
    throw new Error(
      `Ukuran dokumen artikel (${Math.round(serializedSize / 1024)} KB) melebihi batas aman 1 MB Cloud Firestore. Harap kurangi ukuran gambar inline di dalam artikel atau gunakan gambar yang lebih terkompresi.`
    );
  }

  try {
    // 1. Write document to Cloud Firestore and await server completion
    await executeWithFreshAuthRetry(() => setDoc(doc(db, 'blogPosts', id), data, { merge: true }));

    // 2. Also keep a protective local backup in localStorage
    saveLocalCustomBlogPost(data as BlogPost);

    // 3. Perform server verification read-back from Firestore
    try {
      const verifySnap = await getDocFromServer(doc(db, 'blogPosts', id));
      if (verifySnap.exists()) {
        logCrudDiagnostic(`saveBlogPost Server Verification [ID: ${id}, Status: ${status}, Title: "${post.title}"]`, path, 'success');
      }
    } catch (vErr) {
      console.warn('[saveBlogPost] Server verification read-back notice:', vErr);
    }

    // 4. Invalidate in-memory blog cache so subsequent reads fetch authoritative server state
    invalidateServicesCache('blog');

    logCrudDiagnostic('saveBlogPost', path, 'success');
    return id;
  } catch (error) {
    logCrudDiagnostic('saveBlogPost', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteBlogPost(id: string): Promise<void> {
  const path = `blogPosts/${id}`;
  logCrudDiagnostic('deleteBlogPost', path, 'start');

  try {
    await executeWithFreshAuthRetry(() => deleteDoc(doc(db, 'blogPosts', id)));
    removeLocalCustomBlogPost(id);
    invalidateServicesCache('blog');
    logCrudDiagnostic('deleteBlogPost', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteBlogPost', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function incrementBlogPostViews(id: string): Promise<void> {
  try {
    const postRef = doc(db, 'blogPosts', id);
    const snap = await getDoc(postRef);
    if (snap.exists()) {
      const currentViews = snap.data().viewsCount || 0;
      await updateDoc(postRef, { viewsCount: currentViews + 1 });
    }
  } catch (err) {
    // ignore
  }
}

export async function seedDefaultBlogPostsIfEmpty(): Promise<BlogPost[]> {
  try {
    const snap = await getDocs(collection(db, 'blogPosts'));
    if (!snap.empty) {
      const posts = snap.docs.map(d => ({ id: d.id, ...d.data() } as BlogPost));
      return posts;
    }

    if (!auth.currentUser) return [];

    console.log('Seeding default blog posts to Cloud Firestore...');
    for (const post of INITIAL_BLOG_POSTS) {
      await setDoc(doc(db, 'blogPosts', post.id), post, { merge: true });
    }
    invalidateServicesCache('blog');
    return await getBlogPosts(true, true);
  } catch (err) {
    console.warn('seedDefaultBlogPostsIfEmpty notice:', err);
    return [];
  }
}

// ==========================================
// CONSULTATION SERVICES (Ruang Konsultasi)
// ==========================================

export async function createConsultation(data: {
  title: string;
  content: string;
  category: 'learning' | 'private';
  whatsappNumber?: string;
}): Promise<string> {
  if (!auth.currentUser) {
    throw new Error('Harus login terlebih dahulu untuk mengajukan pertanyaan konsultasi.');
  }

  const newRef = doc(collection(db, 'consultations'));
  const now = new Date().toISOString();
  
  const payload: Record<string, any> = {
    id: newRef.id,
    studentId: auth.currentUser.uid,
    studentName: auth.currentUser.displayName || 'Santri',
    studentEmail: auth.currentUser.email || '',
    title: data.title.trim(),
    content: data.content.trim(),
    category: data.category,
    status: 'pending',
    isPublished: false,
    createdAt: now,
    updatedAt: now
  };

  const cleanWa = data.whatsappNumber ? data.whatsappNumber.trim() : '';
  if (cleanWa) {
    payload.whatsappNumber = cleanWa;
  }

  const path = `consultations/${newRef.id}`;
  try {
    await executeWithFreshAuthRetry(() => setDoc(newRef, payload));
    invalidateServicesCache('qa');
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function getStudentConsultations(studentId: string): Promise<Consultation[]> {
  try {
    const q = query(collection(db, 'consultations'), where('studentId', '==', studentId));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Consultation));
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  } catch (error) {
    console.warn('getStudentConsultations live fetch notice:', error);
    return PRODUCTION_CONSULTATIONS.filter(c => c.studentId === studentId);
  }
}

export async function getConsultationById(
  consultationId: string,
  currentUserId?: string,
  isAdminUser = false,
  forceServer = false
): Promise<Consultation | null> {
  if (!consultationId) return null;

  try {
    const docRef = doc(db, 'consultations', consultationId);
    let snap;
    if (forceServer) {
      try {
        snap = await getDocFromServer(docRef);
      } catch {
        snap = await getDoc(docRef);
      }
    } else {
      snap = await getDoc(docRef);
    }

    if (snap.exists()) {
      const data = { id: snap.id, ...snap.data() } as Consultation;

      // Public access if published
      if (data.isPublished) {
        return sanitizeConsultationForPublic(data);
      }

      // Owner or Admin access for private consultations
      if (isAdminUser || (currentUserId && data.studentId === currentUserId)) {
        return data;
      }

      // Explicitly reject unauthorized access to other people's private consultations
      throw new Error('Akses ditolak: Konsultasi ini bersifat pribadi dan hanya dapat dibaca oleh penanya atau admin.');
    }

    // Fallback lookup in production consultations if Firestore doc not yet created
    const fallback = PRODUCTION_CONSULTATIONS.find(c => c.id === consultationId);
    if (!fallback) return null;

    if (fallback.isPublished) {
      return sanitizeConsultationForPublic(fallback);
    }

    if (isAdminUser || (currentUserId && fallback.studentId === currentUserId)) {
      return fallback;
    }

    throw new Error('Akses ditolak: Konsultasi ini bersifat pribadi dan hanya dapat dibaca oleh penanya atau admin.');
  } catch (error: any) {
    if (error?.message && error.message.includes('Akses ditolak')) {
      throw error;
    }
    console.warn('getConsultationById live fetch notice:', error);
    const fallback = PRODUCTION_CONSULTATIONS.find(c => c.id === consultationId);
    if (fallback) {
      if (fallback.isPublished) return sanitizeConsultationForPublic(fallback);
      if (isAdminUser || (currentUserId && fallback.studentId === currentUserId)) return fallback;
      throw new Error('Akses ditolak: Konsultasi ini bersifat pribadi dan hanya dapat dibaca oleh penanya atau admin.');
    }
    return null;
  }
}

export async function getAllConsultationsForAdmin(): Promise<Consultation[]> {
  try {
    const snapshot = await getDocs(collection(db, 'consultations'));
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Consultation));
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  } catch (error) {
    console.warn('getAllConsultationsForAdmin live fetch notice:', error);
    return [...PRODUCTION_CONSULTATIONS].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

/**
 * Real-time or polled subscription to consultation stats for admin menu indicators.
 * Provides live updates for unanswered (Merah) and answered (Hijau) counts.
 */
export function subscribeToConsultationsStats(
  callback: (counts: ConsultationCounts) => void
): () => void {
  try {
    const collRef = collection(db, 'consultations');
    const unsubscribe = onSnapshot(
      collRef,
      (snapshot) => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Consultation));
        callback(computeConsultationCounts(list));
      },
      (error) => {
        console.warn('subscribeToConsultationsStats snapshot notice:', error);
        getAllConsultationsForAdmin()
          .then(list => callback(computeConsultationCounts(list)))
          .catch(() => {});
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('onSnapshot not available, using single fetch fallback:', err);
    getAllConsultationsForAdmin()
      .then(list => callback(computeConsultationCounts(list)))
      .catch(() => {});
    return () => {};
  }
}

export async function getPublishedPublicQA(forceRefresh = false): Promise<Consultation[]> {
  const now = Date.now();
  if (!forceRefresh && publicQACache && now - publicQACache.timestamp < CACHE_TTL_MS) {
    recordFeatureDataSource('consultations', 'memory-cache');
    return publicQACache.data;
  }

  const fallbackQA = PRODUCTION_CONSULTATIONS
    .filter(c => c.isPublished)
    .map(c => sanitizeConsultationForPublic(c))
    .sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime());

  try {
    // 1. PRIMARY DYNAMIC QUERY: Query all published Q&As directly from Cloud Firestore
    const q = query(
      collection(db, 'consultations'),
      where('isPublished', '==', true)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty && snapshot.metadata?.fromCache) {
      throw new Error('Client is offline and local cache is empty for consultations');
    }

    const list = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() } as Consultation))
      .map(c => sanitizeConsultationForPublic(c));

    list.sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime());

    // Update memory cache with authentic dynamic server result
    publicQACache = { data: list, timestamp: now };
    recordFeatureDataSource('consultations', snapshot.metadata?.fromCache ? 'memory-cache' : 'firestore-server');

    return list;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getPublishedPublicQA', collection: 'consultations' }, error);

    // If verified live server data is already retained in memory cache, preserve it
    if (publicQACache && Array.isArray(publicQACache.data) && publicQACache.data.length > 0) {
      recordFeatureDataSource('consultations', 'memory-cache', 'Retained live server data');
      return publicQACache.data;
    }

    // Record explicit diagnostic source indicating fallback due to error
    recordFeatureDataSource('consultations', 'static-fallback-oct22', String((error as any)?.code || error));
    return fallbackQA;
  }
}

export async function replyConsultation(
  consultationId: string,
  replyContent: string,
  newStatus: 'answered' | 'closed' = 'answered'
): Promise<void> {
  const path = `consultations/${consultationId}`;
  const now = new Date().toISOString();
  logCrudDiagnostic('replyConsultation', path, 'start');
  
  try {
    const docRef = doc(db, 'consultations', consultationId);
    await executeWithFreshAuthRetry(() =>
      updateDoc(docRef, {
        replyContent: replyContent.trim(),
        repliedAt: now,
        repliedBy: 'Ustaz / Admin',
        status: newStatus,
        updatedAt: now
      })
    );
    invalidateServicesCache('qa');
    logCrudDiagnostic('replyConsultation', path, 'success');
  } catch (error) {
    logCrudDiagnostic('replyConsultation', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function togglePublishConsultation(
  consultationId: string,
  isPublished: boolean,
  withConsent: boolean = false
): Promise<void> {
  const path = `consultations/${consultationId}`;
  const now = new Date().toISOString();
  logCrudDiagnostic('togglePublishConsultation', path, 'start');

  try {
    const docRef = doc(db, 'consultations', consultationId);
    await ensureFreshFirestoreAuthToken();
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as Consultation;
      // Requirement: "Publikasi harus mencakup pertanyaan dan jawaban admin agar pembaca memahami konteks pembahasannya."
      if (isPublished && (!data.replyContent || !data.replyContent.trim())) {
        throw new Error('Pertanyaan harus memiliki balasan/jawaban admin terlebih dahulu agar pembaca memahami konteks pembahasannya sebelum dipublikasikan.');
      }
    }

    const updatePayload: Partial<Consultation> = {
      isPublished,
      publishedAt: isPublished ? now : null,
      updatedAt: now
    };

    if (isPublished && withConsent) {
      updatePayload.publishedWithConsent = true;
      updatePayload.publishedWithConsentAt = now;
    }

    await executeWithFreshAuthRetry(() =>
      updateDoc(docRef, updatePayload)
    );
    invalidateServicesCache('qa');
    logCrudDiagnostic('togglePublishConsultation', path, 'success');
  } catch (error) {
    logCrudDiagnostic('togglePublishConsultation', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function updateConsultationStatus(
  consultationId: string,
  status: 'pending' | 'answered' | 'closed'
): Promise<void> {
  const path = `consultations/${consultationId}`;
  const now = new Date().toISOString();
  logCrudDiagnostic('updateConsultationStatus', path, 'start');

  try {
    const docRef = doc(db, 'consultations', consultationId);
    await executeWithFreshAuthRetry(() =>
      updateDoc(docRef, {
        status,
        updatedAt: now
      })
    );
    invalidateServicesCache('qa');
    logCrudDiagnostic('updateConsultationStatus', path, 'success');
  } catch (error) {
    logCrudDiagnostic('updateConsultationStatus', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Permanently deletes a main consultation document and ALL related subcollection follow-up discussion threads in a single atomic batch.
 */
export async function deleteConsultation(
  consultationId: string,
  currentUserId?: string,
  isAdminUser = false
): Promise<void> {
  const path = `consultations/${consultationId}`;
  logCrudDiagnostic('deleteConsultation', path, 'start');

  try {
    const mainRef = doc(db, 'consultations', consultationId);
    await ensureFreshFirestoreAuthToken();
    const snap = await getDoc(mainRef);

    if (snap.exists()) {
      const data = snap.data() as Consultation;
      if (!isAdminUser && (!currentUserId || data.studentId !== currentUserId)) {
        throw new Error('Akses ditolak: Anda tidak memiliki wewenang untuk menghapus pertanyaan konsultasi ini.');
      }
    }

    // Query all subcollection followups to delete entire thread
    const followupsSnapshot = await getDocs(collection(db, 'consultations', consultationId, 'followups'));
    const batch = writeBatch(db);

    followupsSnapshot.docs.forEach((fDoc) => {
      batch.delete(fDoc.ref);
    });

    batch.delete(mainRef);
    await executeWithFreshAuthRetry(() => batch.commit());

    invalidateServicesCache('qa');
    logCrudDiagnostic('deleteConsultation', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteConsultation', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

/**
 * Creates a follow-up discussion question under an existing parent consultation thread.
 */
export async function createConsultationFollowup(data: {
  consultationId: string;
  content: string;
}): Promise<string> {
  if (!auth.currentUser) {
    throw new Error('Harus login terlebih dahulu untuk mengajukan pertanyaan lanjutan.');
  }

  const cleanContent = data.content.trim();
  if (!cleanContent || cleanContent.length < 5 || cleanContent.length > 5000) {
    throw new Error('Isi pertanyaan lanjutan harus antara 5 hingga 5000 karakter.');
  }

  const newRef = doc(collection(db, 'consultations', data.consultationId, 'followups'));
  const now = new Date().toISOString();

  const payload: ConsultationFollowup = {
    id: newRef.id,
    consultationId: data.consultationId,
    studentId: auth.currentUser.uid,
    studentName: auth.currentUser.displayName || 'Santri',
    content: cleanContent,
    createdAt: now,
    updatedAt: now
  };

  const path = `consultations/${data.consultationId}/followups/${newRef.id}`;
  try {
    await executeWithFreshAuthRetry(() => setDoc(newRef, payload));
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Fetches all follow-up discussion items under a parent consultation.
 */
export async function getConsultationFollowups(consultationId: string): Promise<ConsultationFollowup[]> {
  const path = `consultations/${consultationId}/followups`;
  try {
    const q = query(
      collection(db, 'consultations', consultationId, 'followups')
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ConsultationFollowup));
    list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return list;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getConsultationFollowups', collection: 'followups', path }, error);
    return [];
  }
}

/**
 * Admin replies to a specific follow-up question in a consultation discussion thread.
 */
export async function replyConsultationFollowup(
  consultationId: string,
  followupId: string,
  replyContent: string
): Promise<void> {
  const path = `consultations/${consultationId}/followups/${followupId}`;
  const now = new Date().toISOString();
  logCrudDiagnostic('replyConsultationFollowup', path, 'start');

  try {
    const docRef = doc(db, 'consultations', consultationId, 'followups', followupId);
    await executeWithFreshAuthRetry(() =>
      updateDoc(docRef, {
        replyContent: replyContent.trim(),
        repliedAt: now,
        repliedBy: 'Ustaz / Admin',
        updatedAt: now
      })
    );
    logCrudDiagnostic('replyConsultationFollowup', path, 'success');
  } catch (error) {
    logCrudDiagnostic('replyConsultationFollowup', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ==========================================
// ARTICLE COMMENTS SERVICES (Komentar Pembaca)
// ==========================================

export async function createArticleComment(data: {
  articleId: string;
  authorName: string;
  content: string;
  userId?: string;
  isAdminReply?: boolean;
}): Promise<string> {
  const cleanName = data.authorName.trim();
  const cleanContent = data.content.trim();

  if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
    throw new Error('Nama pembaca harus antara 2 hingga 100 karakter.');
  }

  if (!cleanContent || cleanContent.length < 5 || cleanContent.length > 1000) {
    throw new Error('Isi komentar harus antara 5 hingga 1000 karakter.');
  }

  const newRef = doc(collection(db, 'articleComments'));
  const now = new Date().toISOString();

  const payload: ArticleComment = {
    id: newRef.id,
    articleId: data.articleId,
    authorName: cleanName,
    content: cleanContent,
    status: data.isAdminReply ? 'approved' : 'pending',
    createdAt: now,
    updatedAt: now,
    ...(data.isAdminReply ? { isAdminReply: true } : {}),
    ...(data.userId ? { userId: data.userId } : {})
  };

  const path = `articleComments/${newRef.id}`;
  try {
    await setDoc(newRef, payload);
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function createArticleCommentReply(data: {
  articleId: string;
  parentCommentId: string;
  content: string;
  authorName?: string;
  userId?: string;
  replyToAuthorName?: string;
  isAdmin?: boolean;
  isAdminReply?: boolean;
}): Promise<string> {
  const cleanContent = data.content.trim();
  const cleanName = (data.authorName || 'Ustaz / Admin').trim();
  const isAdm = Boolean(data.isAdmin || data.isAdminReply);

  if (!cleanContent || cleanContent.length < 3 || cleanContent.length > 1000) {
    throw new Error('Isi balasan komentar harus antara 3 hingga 1000 karakter.');
  }

  const newRef = doc(collection(db, 'articleComments'));
  const now = new Date().toISOString();

  const payload: ArticleComment = {
    id: newRef.id,
    articleId: data.articleId,
    parentCommentId: data.parentCommentId,
    authorName: cleanName,
    content: cleanContent,
    status: isAdm ? 'approved' : 'pending',
    isAdminReply: isAdm,
    createdAt: now,
    updatedAt: now,
    ...(data.userId ? { userId: data.userId } : {}),
    ...(data.replyToAuthorName ? { replyToAuthorName: data.replyToAuthorName } : {})
  };

  const path = `articleComments/${newRef.id}`;
  try {
    await executeWithFreshAuthRetry(() => setDoc(newRef, payload));
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function getApprovedArticleComments(articleId: string): Promise<ArticleComment[]> {
  const path = `articleComments`;
  try {
    const q = query(
      collection(db, 'articleComments'),
      where('articleId', '==', articleId),
      where('status', '==', 'approved')
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ArticleComment));
    list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return list;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getApprovedArticleComments', collection: 'articleComments', path }, error);
    return (PRODUCTION_COMMENTS || [])
      .filter(c => c.articleId === articleId && c.status === 'approved')
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }
}

export async function getAllArticleCommentsForAdmin(articleId?: string): Promise<ArticleComment[]> {
  const path = `articleComments`;
  try {
    let q;
    if (articleId) {
      q = query(collection(db, 'articleComments'), where('articleId', '==', articleId));
    } else {
      q = query(collection(db, 'articleComments'));
    }
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ArticleComment));
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getAllArticleCommentsForAdmin', collection: 'articleComments', path }, error);
    return (PRODUCTION_COMMENTS || [])
      .filter(c => !articleId || c.articleId === articleId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}

export async function moderateArticleComment(
  commentId: string,
  newStatus: 'approved' | 'rejected',
  moderatedBy = 'Admin'
): Promise<void> {
  const path = `articleComments/${commentId}`;
  const now = new Date().toISOString();
  logCrudDiagnostic('moderateArticleComment', path, 'start');

  try {
    const docRef = doc(db, 'articleComments', commentId);
    await executeWithFreshAuthRetry(() =>
      updateDoc(docRef, {
        status: newStatus,
        moderatedAt: now,
        moderatedBy,
        updatedAt: now
      })
    );
    logCrudDiagnostic('moderateArticleComment', path, 'success');
  } catch (error) {
    logCrudDiagnostic('moderateArticleComment', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteArticleComment(commentId: string): Promise<void> {
  return deleteArticleCommentWithReplies(commentId, undefined, true);
}

export async function deleteArticleCommentWithReplies(
  commentId: string,
  currentUserId?: string,
  isAdminUser = false
): Promise<void> {
  const path = `articleComments/${commentId}`;
  logCrudDiagnostic('deleteArticleCommentWithReplies', path, 'start');

  try {
    const mainRef = doc(db, 'articleComments', commentId);
    await ensureFreshFirestoreAuthToken();
    const snap = await getDoc(mainRef);

    if (snap.exists()) {
      const data = snap.data() as ArticleComment;
      const isOwner = currentUserId && data.userId === currentUserId;
      let isParentOwner = false;
      if (!isOwner && data.parentCommentId && currentUserId) {
        const parentSnap = await getDoc(doc(db, 'articleComments', data.parentCommentId));
        if (parentSnap.exists() && parentSnap.data().userId === currentUserId) {
          isParentOwner = true;
        }
      }

      if (!isAdminUser && !isOwner && !isParentOwner) {
        throw new Error('Akses ditolak: Anda tidak memiliki izin untuk menghapus komentar ini.');
      }
    }

    // Query child replies if this is a parent comment
    const repliesQuery = query(
      collection(db, 'articleComments'),
      where('parentCommentId', '==', commentId)
    );
    const repliesSnapshot = await getDocs(repliesQuery);

    const batch = writeBatch(db);
    repliesSnapshot.docs.forEach((rDoc) => {
      batch.delete(rDoc.ref);
    });

    batch.delete(mainRef);
    await executeWithFreshAuthRetry(() => batch.commit());

    logCrudDiagnostic('deleteArticleCommentWithReplies', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteArticleCommentWithReplies', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==========================================
// INSTRUCTOR PROFILE SERVICES (Profil Pengajar)
// ==========================================

const INSTRUCTOR_PROFILE_CACHE_KEY = 'dars_instructor_profile_v1';

function readCachedInstructorProfile(): InstructorProfile | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(INSTRUCTOR_PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InstructorProfile;
    if (parsed && parsed.name && parsed.role) {
      return {
        ...getDefaultInstructorProfile(),
        ...parsed,
        supportingImages: normalizeSupportingImages(parsed.supportingImages),
        sections: normalizeProfileSections(parsed.sections)
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedInstructorProfile(profile: InstructorProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(INSTRUCTOR_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota or storage errors
  }
}

function mapFirestoreDocToInstructorProfile(
  docId: string,
  data: Partial<InstructorProfile>
): InstructorProfile {
  const defaults = getDefaultInstructorProfile();
  return {
    id: docId,
    name: (data.name ?? defaults.name).trim() || defaults.name,
    role: (data.role ?? defaults.role).trim() || defaults.role,
    title: (data.title ?? defaults.title).trim() || defaults.title,
    biography: sanitizeRichTextHtml(data.biography ?? defaults.biography),
    mainContent: sanitizeRichTextHtml(data.mainContent ?? defaults.mainContent),
    photoUrl: data.photoUrl || '',
    photoCaption: data.photoCaption || '',
    supportingImages: normalizeSupportingImages(data.supportingImages),
    sections: normalizeProfileSections(data.sections),
    updatedAt: data.updatedAt || defaults.updatedAt,
    ...(data.updatedBy ? { updatedBy: data.updatedBy } : {})
  };
}

export async function getInstructorProfile(forceServer = false): Promise<InstructorProfile> {
  const docId = DEFAULT_INSTRUCTOR_PROFILE_ID;
  const docRef = doc(db, 'instructorProfiles', docId);
  try {
    let snap;
    try {
      snap = await getDocFromServer(docRef);
    } catch (serverErr) {
      if (forceServer) {
        throw serverErr;
      }
      snap = await getDoc(docRef);
    }

    if (snap.exists()) {
      const data = snap.data() as Partial<InstructorProfile>;
      const merged = mapFirestoreDocToInstructorProfile(docId, data);
      writeCachedInstructorProfile(merged);
      recordFeatureDataSource('instructorProfile', snap.metadata?.fromCache ? 'memory-cache' : 'firestore-server');
      return merged;
    }
    // Document does not exist on server: return authentic production profile
    if (PRODUCTION_INSTRUCTOR_PROFILE) {
      recordFeatureDataSource('instructorProfile', 'static-fallback-oct22');
      return PRODUCTION_INSTRUCTOR_PROFILE;
    }
    return getDefaultInstructorProfile();
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getInstructorProfile', collection: 'instructorProfiles' }, err);
    // Use local cache or authentic production profile only when network is offline or quota is exhausted
    const cached = readCachedInstructorProfile();
    if (cached) {
      recordFeatureDataSource('instructorProfile', 'local-storage', 'Loaded from dars_instructor_profile_v1');
      return cached;
    }
    recordFeatureDataSource('instructorProfile', 'static-fallback-oct22', String((err as any)?.code || err));
    if (PRODUCTION_INSTRUCTOR_PROFILE) {
      return PRODUCTION_INSTRUCTOR_PROFILE;
    }
    return getDefaultInstructorProfile();
  }
}

export async function saveInstructorProfile(
  input: Partial<InstructorProfile>
): Promise<InstructorProfile> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Akses ditolak: Anda harus login sebagai administrator untuk menyimpan Profil Pengajar.');
  }

  // Ensure Firestore has a valid, non-expired Firebase Auth ID token before writing
  await ensureFreshFirestoreAuthToken();

  const activeUser = auth.currentUser || currentUser;
  const isVerifiedAdmin = await checkIsAdmin(activeUser.uid, activeUser.email);
  if (!isVerifiedAdmin) {
    throw new Error('Akses ditolak: Hanya administrator terautentikasi yang berhak mengubah Profil Pengajar.');
  }

  const sanitizedProfile = sanitizeInstructorProfilePayload(
    input,
    activeUser.email || activeUser.uid
  );

  // Guard against oversized inline Base64 data URLs exceeding Firestore 1MB document limit
  const serializedSize = JSON.stringify(sanitizedProfile).length;
  if (serializedSize > 900000) {
    throw new Error(
      `Ukuran data profil (${Math.round(serializedSize / 1024)} KB) mendekati batas 1 MB dokumen Cloud Firestore. Harap kurangi ukuran gambar pendukung atau gunakan URL gambar terkompresi.`
    );
  }

  const docId = DEFAULT_INSTRUCTOR_PROFILE_ID;
  const path = `instructorProfiles/${docId}`;
  const docRef = doc(db, 'instructorProfiles', docId);
  logCrudDiagnostic('saveInstructorProfile', path, 'start');

  try {
    await executeWithFreshAuthRetry(() => setDoc(docRef, sanitizedProfile, { merge: true }));

    // Read-back verification directly from Cloud Firestore server
    const vSnap = await getDocFromServer(docRef);
    if (!vSnap.exists()) {
      throw new Error(
        `Verifikasi penyimpanan gagal: Dokumen "${path}" tidak ditemukan di server Cloud Firestore setelah operasi setDoc.`
      );
    }

    const serverData = vSnap.data() as Partial<InstructorProfile>;
    if (
      serverData.updatedAt !== sanitizedProfile.updatedAt ||
      (serverData.name ?? '').trim() !== sanitizedProfile.name
    ) {
      throw new Error(
        `Verifikasi penyimpanan gagal: Data di server Cloud Firestore (${serverData.updatedAt || 'unknown'}) tidak sesuai dengan data terbaru yang dikirim (${sanitizedProfile.updatedAt}).`
      );
    }

    const verifiedProfile = mapFirestoreDocToInstructorProfile(docId, serverData);
    writeCachedInstructorProfile(verifiedProfile);
    recordFeatureDataSource('instructorProfile', 'firestore-server');
    clearLatestFirestoreDiagnostic();

    logCrudDiagnostic(`saveInstructorProfile Server Verification [ID: ${docId}]`, path, 'success');
    logCrudDiagnostic('saveInstructorProfile', path, 'success');
    return verifiedProfile;
  } catch (error) {
    logCrudDiagnostic('saveInstructorProfile', path, 'failed', error);
    if (error instanceof Error && error.message.startsWith('Verifikasi penyimpanan gagal:')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// EMAIL NOTIFICATION & SYSTEM SETTINGS SERVICES
// ==========================================

export const DEFAULT_SYSTEM_NOTIFICATION_SETTINGS: SystemNotificationSettings = {
  id: 'notifications',
  enabled: true,
  coursesEnabled: true,
  articlesEnabled: true,
  qaEnabled: true,
  announcementsEnabled: true,
  senderName: 'Dars with Osama',
  senderEmail: 'notifikasi@darswithosama.com'
};

export async function getSystemNotificationSettings(): Promise<SystemNotificationSettings> {
  const path = 'systemSettings/notifications';
  try {
    const snap = await getDoc(doc(db, 'systemSettings', 'notifications'));
    if (snap.exists()) {
      return { ...DEFAULT_SYSTEM_NOTIFICATION_SETTINGS, ...snap.data() } as SystemNotificationSettings;
    }
    return DEFAULT_SYSTEM_NOTIFICATION_SETTINGS;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getSystemNotificationSettings', path }, error);
    return DEFAULT_SYSTEM_NOTIFICATION_SETTINGS;
  }
}

export async function saveSystemNotificationSettings(
  settings: Partial<SystemNotificationSettings>
): Promise<SystemNotificationSettings> {
  const path = 'systemSettings/notifications';
  const currentUser = auth.currentUser;
  const merged: SystemNotificationSettings = {
    ...DEFAULT_SYSTEM_NOTIFICATION_SETTINGS,
    ...settings,
    id: 'notifications',
    updatedAt: new Date().toISOString(),
    ...(currentUser?.email ? { updatedBy: currentUser.email } : {})
  };

  try {
    await executeWithFreshAuthRetry(() =>
      setDoc(doc(db, 'systemSettings', 'notifications'), merged, { merge: true })
    );
    return merged;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'saveSystemNotificationSettings', path }, error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function getEmailNotificationLogs(): Promise<EmailNotification[]> {
  const path = 'emailLogs';
  try {
    const q = query(collection(db, 'emailLogs'), orderBy('sentAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as EmailNotification));
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'getEmailNotificationLogs', path }, error);
    return [];
  }
}

export async function saveEmailNotificationLog(
  log: Omit<EmailNotification, 'id'> & { id?: string }
): Promise<string> {
  const id = log.id || `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const path = `emailLogs/${id}`;
  const record: EmailNotification = {
    ...log,
    id
  };

  try {
    await setDoc(doc(db, 'emailLogs', id), record, { merge: true });
    return id;
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'saveEmailNotificationLog', path }, error);
    return id;
  }
}

export async function isIdempotencyKeyProcessed(idempotencyKey: string): Promise<boolean> {
  if (!idempotencyKey) return false;
  try {
    const q = query(collection(db, 'emailLogs'), where('idempotencyKey', '==', idempotencyKey));
    const snap = await getDocs(q);
    return !snap.empty;
  } catch {
    return false;
  }
}

export async function dispatchNotificationEmail(
  payload: NotificationDispatchPayload
): Promise<{
  success: boolean;
  totalRecipients: number;
  successCount: number;
  failureCount: number;
  status: string;
  provider: string;
  idempotencyKey: string;
  message?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/send-notification-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Gagal mengirimkan notifikasi email melalui server backend.');
    }
    return data;
  } catch (err: any) {
    console.error('dispatchNotificationEmail error:', err);
    return {
      success: false,
      totalRecipients: 0,
      successCount: 0,
      failureCount: 0,
      status: 'failed',
      provider: 'none',
      idempotencyKey: payload.idempotencyKey || '',
      error: err?.message || String(err)
    };
  }
}

export async function updateStudentNotificationPreferences(
  userId: string,
  preferences: StudentNotificationPreferences
): Promise<void> {
  const path = `users/${userId}`;
  const now = new Date().toISOString();
  const updatedPrefs: StudentNotificationPreferences = {
    ...preferences,
    updatedAt: now
  };

  try {
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, { notificationPreferences: updatedPrefs }, { merge: true });
  } catch (error) {
    logFirestoreDiagnostic({ operation: 'updateStudentNotificationPreferences', path }, error);
  }
}

// ==========================================
// LIBRARY DIGITAL (KOLEKSI BUKU & STATISTIK KUNJUNGAN)
// ==========================================
const LIBRARY_BOOKS_COLLECTION = 'libraryBooks';
const LIBRARY_VOLUMES_SUBCOLLECTION = 'volumes';
const LIBRARY_STATS_COLLECTION = 'libraryStats';
const LIBRARY_STATS_OVERVIEW_ID = 'overview';

function sortLibraryBooks(list: LibraryBook[]): LibraryBook[] {
  return [...list].sort((a, b) => {
    const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return timeB - timeA;
  });
}

function normalizeLibraryBookDoc(id: string, raw: Record<string, any>): LibraryBook {
  const collectionType = normalizeLibraryCollectionType(raw.collectionType);
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    titleAr: typeof raw.titleAr === 'string' ? raw.titleAr : '',
    slug: typeof raw.slug === 'string' && raw.slug ? raw.slug : id,
    category: typeof raw.category === 'string' ? raw.category.trim() : '',
    author: typeof raw.author === 'string' ? raw.author : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    coverImageUrl: typeof raw.coverImageUrl === 'string' ? raw.coverImageUrl : '',
    coverAspectRatio: normalizeCoverAspectRatio(raw.coverAspectRatio),
    collectionType,
    sourceType: raw.sourceType === 'google_drive' ? 'google_drive' : 'internal',
    googleDriveUrl: typeof raw.googleDriveUrl === 'string' ? raw.googleDriveUrl : '',
    pdfDriveUrl: typeof raw.pdfDriveUrl === 'string' ? raw.pdfDriveUrl.trim() : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    status: raw.status === 'draft' ? 'draft' : 'published',
    readingTimeMinutes: Number(raw.readingTimeMinutes) || 1,
    volumesCount: typeof raw.volumesCount === 'number' ? raw.volumesCount : undefined,
    publishedVolumesCount: typeof raw.publishedVolumesCount === 'number' ? raw.publishedVolumesCount : undefined,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  };
}

function normalizeLibraryBookVolumeDoc(
  bookId: string,
  id: string,
  raw: Record<string, any>
): LibraryBookVolume {
  const orderVal = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : Number(raw.volumeNumber) || 1;
  const volNum = typeof raw.volumeNumber === 'number' && Number.isFinite(raw.volumeNumber) ? raw.volumeNumber : orderVal;
  return {
    id,
    bookId: typeof raw.bookId === 'string' && raw.bookId ? raw.bookId : bookId,
    volumeNumber: volNum,
    order: orderVal,
    title: typeof raw.title === 'string' ? raw.title : '',
    titleAr: typeof raw.titleAr === 'string' ? raw.titleAr : '',
    sourceType: raw.sourceType === 'google_drive' ? 'google_drive' : 'internal',
    googleDriveUrl: typeof raw.googleDriveUrl === 'string' ? raw.googleDriveUrl : '',
    pdfDriveUrl: typeof raw.pdfDriveUrl === 'string' ? raw.pdfDriveUrl.trim() : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    status: raw.status === 'draft' ? 'draft' : 'published',
    readingTimeMinutes: Number(raw.readingTimeMinutes) || 1,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  };
}

/**
 * Fetches Library Digital books from dedicated Firestore collection `libraryBooks`.
 * - Public (`includeDrafts = false`): queries ONLY `status == 'published'` so Firestore Security Rules
 *   allow anonymous & non-admin list queries without ever leaking drafts.
 *   Never swallows permission/network errors into an empty array `[]` (avoids disguising failures as an empty library).
 * - Admin (`includeDrafts = true`): fetches all documents including drafts.
 */
export async function getLibraryBooks(includeDrafts = false, forceRefresh = false): Promise<LibraryBook[]> {
  const now = Date.now();

  if (includeDrafts) {
    if (!forceRefresh && libraryBooksAdminCache && now - libraryBooksAdminCache.timestamp < CACHE_TTL_MS) {
      return libraryBooksAdminCache.data;
    }
    try {
      const snapshot = await executeWithFreshAuthRetry(() =>
        getDocs(collection(db, LIBRARY_BOOKS_COLLECTION))
      );
      const list = sortLibraryBooks(
        snapshot.docs.map(d => normalizeLibraryBookDoc(d.id, d.data() as Record<string, any>))
      );
      libraryBooksAdminCache = { data: list, timestamp: now };
      libraryBooksPublicCache = {
        data: list.filter(b => b.status === 'published'),
        timestamp: now
      };
      recordFeatureDataSource('libraryBooks', 'firestore-server');
      return list;
    } catch (err) {
      logFirestoreDiagnostic({ operation: 'getLibraryBooks(admin)', collection: LIBRARY_BOOKS_COLLECTION }, err);
      if (!forceRefresh && libraryBooksAdminCache && libraryBooksAdminCache.data.length > 0) {
        recordFeatureDataSource('libraryBooks', 'memory-cache', 'fallback-after-error');
        return libraryBooksAdminCache.data;
      }
      throw err;
    }
  }

  // Public query (published only — works without any authentication)
  if (!forceRefresh && libraryBooksPublicCache && now - libraryBooksPublicCache.timestamp < CACHE_TTL_MS) {
    return libraryBooksPublicCache.data;
  }

  try {
    const q = query(
      collection(db, LIBRARY_BOOKS_COLLECTION),
      where('status', '==', 'published')
    );
    const snapshot = await getDocs(q);
    const list = sortLibraryBooks(
      snapshot.docs.map(d => normalizeLibraryBookDoc(d.id, d.data() as Record<string, any>))
    );
    libraryBooksPublicCache = { data: list, timestamp: now };
    recordFeatureDataSource('libraryBooks', 'firestore-server');
    return list;
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getLibraryBooks(public)', collection: LIBRARY_BOOKS_COLLECTION }, err);
    if (!forceRefresh && libraryBooksPublicCache && libraryBooksPublicCache.data.length > 0) {
      recordFeatureDataSource('libraryBooks', 'memory-cache', 'fallback-after-error');
      return libraryBooksPublicCache.data;
    }
    throw err;
  }
}

/**
 * Resolves a single Library Digital book by slug or document ID directly from Firestore.
 * - Works for both anonymous visitors (published books only) and admins (including drafts).
 * - Distinguishes genuine "not found / unpublished" (`null`) from Firestore permission/network failures (throws error).
 */
export async function getLibraryBookBySlugOrId(
  identifier: string,
  includeDrafts = false
): Promise<LibraryBook | null> {
  let cleanId = (identifier || '').trim();
  if (!cleanId) return null;
  try {
    cleanId = decodeURIComponent(cleanId).trim();
  } catch {
    // Keep original identifier if URI decoding fails
  }
  const cleanSlug = cleanId.toLowerCase();

  // Check in-memory cache first
  const cachedList = includeDrafts ? libraryBooksAdminCache?.data : libraryBooksPublicCache?.data;
  if (cachedList && cachedList.length > 0) {
    const found = cachedList.find(
      b => b.id === cleanId || (b.slug || '').trim().toLowerCase() === cleanSlug
    );
    if (found && (found.status === 'published' || includeDrafts)) {
      return found;
    }
  }

  let slugQuerySucceeded = false;
  let slugQueryError: unknown = null;

  // 1. Lookup by slug (public queries MUST include status == 'published' for Security Rules compliance)
  try {
    const slugQuery = includeDrafts
      ? query(collection(db, LIBRARY_BOOKS_COLLECTION), where('slug', '==', cleanSlug))
      : query(
          collection(db, LIBRARY_BOOKS_COLLECTION),
          where('slug', '==', cleanSlug),
          where('status', '==', 'published')
        );
    const slugSnap = await getDocs(slugQuery);
    slugQuerySucceeded = true;
    if (!slugSnap.empty) {
      const docSnap = slugSnap.docs[0];
      const book = normalizeLibraryBookDoc(docSnap.id, docSnap.data() as Record<string, any>);
      if (book.status === 'published' || includeDrafts) {
        return book;
      }
    }
  } catch (err) {
    slugQueryError = err;
    logFirestoreDiagnostic({ operation: 'getLibraryBookBySlugOrId(slug)', collection: LIBRARY_BOOKS_COLLECTION }, err);
  }

  // 2. Direct document ID lookup (works for /library/:id links even if slug lookup missed or needed an index)
  let directLookupError: unknown = null;
  try {
    const directSnap = await getDoc(doc(db, LIBRARY_BOOKS_COLLECTION, cleanId));
    if (directSnap.exists()) {
      const book = normalizeLibraryBookDoc(directSnap.id, directSnap.data() as Record<string, any>);
      if (book.status === 'published' || includeDrafts) {
        return book;
      }
      return null;
    }
    // Document genuinely does not exist and read was permitted
    if (slugQuerySucceeded) {
      return null;
    }
  } catch (err) {
    directLookupError = err;
    // Note: Under `allow get: if (resource != null && resource.data.status == 'published') || isAdmin()`,
    // requesting a non-existent or draft document ID returns permission-denied.
    // If `slugQuerySucceeded` is already true, public read access IS working -> treat as not found/draft.
    const errCode = String((err as any)?.code || '').toLowerCase();
    if (slugQuerySucceeded && errCode.includes('permission-denied')) {
      return null;
    }
    logFirestoreDiagnostic({ operation: 'getLibraryBookBySlugOrId(id)', path: `${LIBRARY_BOOKS_COLLECTION}/${cleanId}` }, err);
  }

  // 3. Fallback via single-field published list query (handles case where compound slug+status query
  //    hits failed-precondition or slug casing differs in legacy documents)
  if (slugQueryError) {
    const slugErrCode = String((slugQueryError as any)?.code || '').toLowerCase();
    const slugErrMsg = String((slugQueryError as any)?.message || '').toLowerCase();
    const isPrecondition = slugErrCode.includes('failed-precondition') || slugErrMsg.includes('requires an index');

    if (isPrecondition) {
      const allBooks = await getLibraryBooks(includeDrafts, false);
      const matched = allBooks.find(
        b => b.id === cleanId || (b.slug || '').trim().toLowerCase() === cleanSlug
      );
      if (matched && (matched.status === 'published' || includeDrafts)) {
        return matched;
      }
      return null;
    }

    // Re-throw real permission-denied / network / quota error so caller distinguishes error vs not-found
    throw slugQueryError;
  }

  if (directLookupError && !slugQuerySucceeded) {
    throw directLookupError;
  }

  return null;
}

export async function saveLibraryBook(
  book: Partial<LibraryBook> & { title: string }
): Promise<string> {
  const id = book.id || `book-${Date.now()}`;
  const path = `${LIBRARY_BOOKS_COLLECTION}/${id}`;
  logCrudDiagnostic('saveLibraryBook', path, 'start');

  const baseSlug = generateLibraryBookSlug(book.title, book.slug);
  let finalSlug = baseSlug;
  try {
    const existing = await getLibraryBookBySlugOrId(finalSlug, true);
    if (existing && existing.id !== id) {
      finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }
  } catch {
    // non-fatal slug collision check
  }

  const collectionType = normalizeLibraryCollectionType(book.collectionType);
  const sourceType =
    collectionType === 'multi_volume'
      ? 'internal'
      : book.sourceType === 'google_drive'
      ? 'google_drive'
      : 'internal';
  const coverAspectRatio = normalizeCoverAspectRatio(book.coverAspectRatio);
  const status: 'published' | 'draft' = book.status === 'draft' ? 'draft' : 'published';
  const now = new Date().toISOString();

  let sanitizedContent = '';
  let readingTimeMinutes = 1;
  if (collectionType === 'single' && sourceType === 'internal') {
    const sanitized = sanitizeRichTextHtml(book.content || '');
    sanitizedContent = normalizeArticleHtmlImages(sanitized);
    readingTimeMinutes = estimateBookReadingMinutes(sanitizedContent);
  } else if (collectionType === 'multi_volume') {
    readingTimeMinutes = 0;
  }

  const data: Record<string, any> = {
    id,
    title: book.title.trim(),
    titleAr: (book.titleAr || '').trim(),
    slug: finalSlug,
    category: (book.category || '').trim().slice(0, 150),
    author: (book.author || '').trim(),
    description: (book.description || '').trim(),
    coverImageUrl: (book.coverImageUrl || '').trim(),
    coverAspectRatio,
    collectionType,
    sourceType,
    googleDriveUrl:
      collectionType === 'single' && sourceType === 'google_drive'
        ? (book.googleDriveUrl || '').trim()
        : '',
    pdfDriveUrl:
      collectionType === 'single' && sourceType === 'internal'
        ? (book.pdfDriveUrl || '').trim().slice(0, 2000)
        : '',
    content: collectionType === 'single' && sourceType === 'internal' ? sanitizedContent : '',
    status,
    readingTimeMinutes,
    publishedAt: status === 'published' ? (book.publishedAt || now) : (book.publishedAt || ''),
    createdAt: book.createdAt || now,
    updatedAt: now
  };

  if (collectionType === 'multi_volume') {
    if (typeof book.volumesCount === 'number') {
      data.volumesCount = book.volumesCount;
    } else if (!book.id) {
      data.volumesCount = 0;
    }
    if (typeof book.publishedVolumesCount === 'number') {
      data.publishedVolumesCount = book.publishedVolumesCount;
    } else if (!book.id) {
      data.publishedVolumesCount = 0;
    }
  }

  const serializedSize = JSON.stringify(data).length;
  if (serializedSize > 950000) {
    throw new Error(
      `Ukuran dokumen buku (${Math.round(serializedSize / 1024)} KB) melebihi batas aman 1 MB Cloud Firestore. Gunakan tautan gambar yang terkompresi atau tautan eksternal.`
    );
  }

  try {
    await executeWithFreshAuthRetry(() =>
      setDoc(doc(db, LIBRARY_BOOKS_COLLECTION, id), data, { merge: true })
    );

    // Authoritative server verification read-back
    try {
      const verifySnap = await getDocFromServer(doc(db, LIBRARY_BOOKS_COLLECTION, id));
      if (verifySnap.exists()) {
        logCrudDiagnostic(
          `saveLibraryBook Server Verification [ID: ${id}, Status: ${status}, Collection: ${collectionType}, Type: ${sourceType}]`,
          path,
          'success'
        );
      }
    } catch (vErr) {
      console.warn('[saveLibraryBook] Server verification read-back notice:', vErr);
    }

    invalidateServicesCache('library');
    logCrudDiagnostic('saveLibraryBook', path, 'success');
    return id;
  } catch (error) {
    logCrudDiagnostic('saveLibraryBook', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteLibraryBook(id: string): Promise<void> {
  const path = `${LIBRARY_BOOKS_COLLECTION}/${id}`;
  logCrudDiagnostic('deleteLibraryBook', path, 'start');

  try {
    // Clean up any child volume documents so no orphaned volumes remain
    try {
      const volumesSnap = await executeWithFreshAuthRetry(() =>
        getDocs(collection(db, LIBRARY_BOOKS_COLLECTION, id, LIBRARY_VOLUMES_SUBCOLLECTION))
      );
      if (!volumesSnap.empty) {
        const batch = writeBatch(db);
        volumesSnap.docs.forEach((volDoc) => {
          batch.delete(volDoc.ref);
        });
        await executeWithFreshAuthRetry(() => batch.commit());
      }
    } catch (volCleanupErr) {
      console.warn('[deleteLibraryBook] Volume subcollection cleanup notice:', volCleanupErr);
    }

    await executeWithFreshAuthRetry(() => deleteDoc(doc(db, LIBRARY_BOOKS_COLLECTION, id)));
    invalidateServicesCache('library');
    logCrudDiagnostic('deleteLibraryBook', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteLibraryBook', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==========================================
// LIBRARY DIGITAL — MULTI-VOLUME (JILID) SERVICES
// Subcollection: /libraryBooks/{bookId}/volumes/{volumeId}
// ==========================================

async function syncParentBookVolumeCounts(bookId: string): Promise<{ total: number; published: number }> {
  const volumesCol = collection(db, LIBRARY_BOOKS_COLLECTION, bookId, LIBRARY_VOLUMES_SUBCOLLECTION);
  const snap = await executeWithFreshAuthRetry(() => getDocs(volumesCol));
  const total = snap.docs.length;
  const published = snap.docs.filter(d => (d.data() as Record<string, any>)?.status === 'published').length;
  const now = new Date().toISOString();

  await executeWithFreshAuthRetry(() =>
    updateDoc(doc(db, LIBRARY_BOOKS_COLLECTION, bookId), {
      volumesCount: total,
      publishedVolumesCount: published,
      updatedAt: now
    })
  );

  return { total, published };
}

/**
 * Fetches volumes for a specific multi-volume Library book from `/libraryBooks/{bookId}/volumes`.
 * - Public (`includeDrafts = false`): queries ONLY `status == 'published'` to comply with Firestore Security Rules.
 * - Admin (`includeDrafts = true`): fetches all volumes including drafts.
 */
export async function getLibraryBookVolumes(
  bookId: string,
  includeDrafts = false,
  forceRefresh = false
): Promise<LibraryBookVolume[]> {
  const cleanBookId = (bookId || '').trim();
  if (!cleanBookId) return [];

  const cacheKey = `${cleanBookId}:${includeDrafts ? 'admin' : 'public'}`;
  const now = Date.now();
  const cached = libraryBookVolumesCache.get(cacheKey);
  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const volumesCol = collection(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION);

  if (includeDrafts) {
    try {
      const snap = await executeWithFreshAuthRetry(() => getDocs(volumesCol));
      const list = sortLibraryBookVolumes(
        snap.docs.map(d => normalizeLibraryBookVolumeDoc(cleanBookId, d.id, d.data() as Record<string, any>))
      );
      libraryBookVolumesCache.set(cacheKey, { data: list, timestamp: now });
      return list;
    } catch (err) {
      logFirestoreDiagnostic(
        { operation: 'getLibraryBookVolumes(admin)', path: `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}` },
        err
      );
      if (!forceRefresh && cached && cached.data.length > 0) {
        return cached.data;
      }
      throw err;
    }
  }

  try {
    const q = query(volumesCol, where('status', '==', 'published'));
    const snap = await getDocs(q);
    const list = sortLibraryBookVolumes(
      snap.docs.map(d => normalizeLibraryBookVolumeDoc(cleanBookId, d.id, d.data() as Record<string, any>))
    );
    libraryBookVolumesCache.set(cacheKey, { data: list, timestamp: now });
    return list;
  } catch (err) {
    logFirestoreDiagnostic(
      { operation: 'getLibraryBookVolumes(public)', path: `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}` },
      err
    );
    if (!forceRefresh && cached && cached.data.length > 0) {
      return cached.data;
    }
    throw err;
  }
}

/**
 * Fetches a single volume document by ID from `/libraryBooks/{bookId}/volumes/{volumeId}`.
 * Returns `null` when volume does not exist or is an unpublished draft for a public visitor.
 */
export async function getLibraryBookVolumeById(
  bookId: string,
  volumeId: string,
  includeDrafts = false
): Promise<LibraryBookVolume | null> {
  const cleanBookId = (bookId || '').trim();
  const cleanVolId = (volumeId || '').trim();
  if (!cleanBookId || !cleanVolId) return null;

  const cacheKey = `${cleanBookId}:${includeDrafts ? 'admin' : 'public'}`;
  const now = Date.now();
  const cached = libraryBookVolumesCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS && cached.data.length > 0) {
    const match = cached.data.find(v => v.id === cleanVolId);
    if (match && (match.status === 'published' || includeDrafts)) {
      return match;
    }
  }

  const volPath = `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}/${cleanVolId}`;
  try {
    const snap = includeDrafts
      ? await executeWithFreshAuthRetry(() =>
          getDoc(doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION, cleanVolId))
        )
      : await getDoc(doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION, cleanVolId));

    if (!snap.exists()) return null;
    const volume = normalizeLibraryBookVolumeDoc(cleanBookId, snap.id, snap.data() as Record<string, any>);
    if (volume.status === 'published' || includeDrafts) {
      return volume;
    }
    return null;
  } catch (err) {
    const errCode = String((err as any)?.code || '').toLowerCase();
    // Under Master Gate rules, reading a draft/non-existent volume as a public user throws permission-denied.
    // Force a live server check via published list query (bypassing memory cache) to distinguish:
    // - If public list succeeds -> public rules ARE active, so this volume is either draft or not found (return null) or matched if published.
    // - If public list also throws permission-denied -> real rules/permission denial on subcollection -> re-throw original error!
    if (!includeDrafts && errCode.includes('permission-denied')) {
      try {
        const pubVolumes = await getLibraryBookVolumes(cleanBookId, false, true);
        const found = pubVolumes.find(v => v.id === cleanVolId);
        return found || null;
      } catch {
        // Real permission issue on subcollection -> surface original error
      }
    }
    logFirestoreDiagnostic({ operation: 'getLibraryBookVolumeById', path: volPath }, err);
    throw err;
  }
}

/**
 * Creates or updates a single volume independently under `/libraryBooks/{bookId}/volumes/{volumeId}`.
 * Never overwrites sibling volumes.
 */
export async function saveLibraryBookVolume(
  bookId: string,
  volume: Partial<LibraryBookVolume> & { title: string }
): Promise<string> {
  const cleanBookId = (bookId || '').trim();
  if (!cleanBookId) {
    throw new Error('ID kitab induk wajib tersedia saat menyimpan jilid.');
  }

  const id = volume.id || `vol-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}/${id}`;
  logCrudDiagnostic('saveLibraryBookVolume', path, 'start');

  const sourceType = volume.sourceType === 'google_drive' ? 'google_drive' : 'internal';
  const status: 'published' | 'draft' = volume.status === 'draft' ? 'draft' : 'published';
  const volumeNumber = Math.max(1, Math.floor(Number(volume.volumeNumber) || 1));
  const order = Math.max(1, Math.floor(Number(volume.order) || volumeNumber));
  const now = new Date().toISOString();

  let sanitizedContent = '';
  let readingTimeMinutes = 1;
  if (sourceType === 'internal') {
    const sanitized = sanitizeRichTextHtml(volume.content || '');
    sanitizedContent = normalizeArticleHtmlImages(sanitized);
    readingTimeMinutes = estimateBookReadingMinutes(sanitizedContent);
  }

  const data: Record<string, any> = {
    id,
    bookId: cleanBookId,
    volumeNumber,
    order,
    title: volume.title.trim(),
    titleAr: (volume.titleAr || '').trim(),
    sourceType,
    googleDriveUrl: sourceType === 'google_drive' ? (volume.googleDriveUrl || '').trim() : '',
    pdfDriveUrl: sourceType === 'internal' ? (volume.pdfDriveUrl || '').trim().slice(0, 2000) : '',
    content: sourceType === 'internal' ? sanitizedContent : '',
    status,
    readingTimeMinutes,
    publishedAt: status === 'published' ? (volume.publishedAt || now) : (volume.publishedAt || ''),
    createdAt: volume.createdAt || now,
    updatedAt: now
  };

  const serializedSize = JSON.stringify(data).length;
  if (serializedSize > 950000) {
    throw new Error(
      `Ukuran dokumen jilid (${Math.round(serializedSize / 1024)} KB) melebihi batas aman 1 MB Cloud Firestore. Gunakan tautan gambar yang terkompresi atau tautan eksternal.`
    );
  }

  try {
    const volRef = doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION, id);
    await executeWithFreshAuthRetry(() => setDoc(volRef, data, { merge: true }));

    try {
      const verifySnap = await getDocFromServer(volRef);
      if (verifySnap.exists()) {
        logCrudDiagnostic(
          `saveLibraryBookVolume Server Verification [Book: ${cleanBookId}, Vol: ${id}, Status: ${status}, Type: ${sourceType}]`,
          path,
          'success'
        );
      }
    } catch (vErr) {
      console.warn('[saveLibraryBookVolume] Server verification read-back notice:', vErr);
    }

    try {
      await syncParentBookVolumeCounts(cleanBookId);
    } catch (syncErr) {
      console.warn('[saveLibraryBookVolume] Parent count sync notice:', syncErr);
    }

    invalidateServicesCache('library');
    logCrudDiagnostic('saveLibraryBookVolume', path, 'success');
    return id;
  } catch (error) {
    logCrudDiagnostic('saveLibraryBookVolume', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Deletes a single volume independently without modifying any other volume's content.
 */
export async function deleteLibraryBookVolume(bookId: string, volumeId: string): Promise<void> {
  const cleanBookId = (bookId || '').trim();
  const cleanVolId = (volumeId || '').trim();
  const path = `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}/${cleanVolId}`;
  logCrudDiagnostic('deleteLibraryBookVolume', path, 'start');

  try {
    await executeWithFreshAuthRetry(() =>
      deleteDoc(doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION, cleanVolId))
    );

    try {
      await syncParentBookVolumeCounts(cleanBookId);
    } catch (syncErr) {
      console.warn('[deleteLibraryBookVolume] Parent count sync notice:', syncErr);
    }

    invalidateServicesCache('library');
    logCrudDiagnostic('deleteLibraryBookVolume', path, 'success');
  } catch (error) {
    logCrudDiagnostic('deleteLibraryBookVolume', path, 'failed', error);
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

/**
 * Atomically persists a reordered list of volumes for a multi-volume book via writeBatch.
 * Updates only `order`, `volumeNumber`, and `updatedAt` so no volume's content/URL is ever overwritten.
 */
export async function reorderLibraryBookVolumes(
  bookId: string,
  orderedVolumes: Array<Pick<LibraryBookVolume, 'id' | 'order' | 'volumeNumber'>>
): Promise<void> {
  const cleanBookId = (bookId || '').trim();
  const path = `${LIBRARY_BOOKS_COLLECTION}/${cleanBookId}/${LIBRARY_VOLUMES_SUBCOLLECTION}`;
  logCrudDiagnostic('reorderLibraryBookVolumes', path, 'start');

  try {
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    orderedVolumes.forEach((vol, idx) => {
      const volRef = doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId, LIBRARY_VOLUMES_SUBCOLLECTION, vol.id);
      batch.update(volRef, {
        order: idx + 1,
        volumeNumber: idx + 1,
        updatedAt: now
      });
    });

    batch.update(doc(db, LIBRARY_BOOKS_COLLECTION, cleanBookId), {
      updatedAt: now
    });

    await executeWithFreshAuthRetry(() => batch.commit());
    invalidateServicesCache('library');
    logCrudDiagnostic('reorderLibraryBookVolumes', path, 'success');
  } catch (error) {
    logCrudDiagnostic('reorderLibraryBookVolumes', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Records a public visit to the main Library Digital page in Firestore (`libraryStats/overview`).
 * Uses atomic `updateDoc(increment(1))` first so public visitors NEVER need read access to stats,
 * falling back to `setDoc({ totalVisits: 1 })` only if the overview document does not exist yet.
 * Non-blocking: silently catches errors so visitors are never delayed or disrupted.
 */
export async function recordLibraryVisit(): Promise<boolean> {
  const statsRef = doc(db, LIBRARY_STATS_COLLECTION, LIBRARY_STATS_OVERVIEW_ID);
  const now = new Date().toISOString();

  try {
    await updateDoc(statsRef, {
      totalVisits: increment(1),
      updatedAt: now
    });
    return true;
  } catch (err: any) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    if (code.includes('not-found') || msg.includes('no document to update')) {
      try {
        await setDoc(statsRef, {
          totalVisits: 1,
          updatedAt: now
        });
        return true;
      } catch (createErr) {
        console.warn('[recordLibraryVisit] Create overview doc notice:', createErr);
        return false;
      }
    }
    console.warn('[recordLibraryVisit] Non-blocking visit stat notice:', err);
    return false;
  }
}

/**
 * Admin-only read of Library Digital visit statistics from `libraryStats/overview`.
 */
export async function getLibraryVisitStats(): Promise<LibraryVisitStats> {
  const statsRef = doc(db, LIBRARY_STATS_COLLECTION, LIBRARY_STATS_OVERVIEW_ID);
  try {
    const snap = await executeWithFreshAuthRetry(() => getDoc(statsRef));
    if (snap.exists()) {
      const data = snap.data() as Record<string, any>;
      return {
        id: snap.id,
        totalVisits: typeof data.totalVisits === 'number' ? data.totalVisits : 0,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
      };
    }
    return {
      id: LIBRARY_STATS_OVERVIEW_ID,
      totalVisits: 0,
      updatedAt: ''
    };
  } catch (err) {
    logFirestoreDiagnostic({ operation: 'getLibraryVisitStats', collection: LIBRARY_STATS_COLLECTION }, err);
    return {
      id: LIBRARY_STATS_OVERVIEW_ID,
      totalVisits: 0,
      updatedAt: ''
    };
  }
}

// ==========================================
// GLOBAL SITE APPEARANCE (DUAL THEME SYSTEM)
// ==========================================

export async function getSiteAppearanceSettings(): Promise<SiteAppearanceSettings> {
  const appearanceRef = doc(db, SYSTEM_APPEARANCE_COLLECTION, SYSTEM_APPEARANCE_DOC_ID);
  try {
    const snap = await getDoc(appearanceRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, any>;
      const theme = normalizeSiteTheme(data.theme);
      writeCachedSiteTheme(theme);
      return {
        id: snap.id,
        theme,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        updatedByEmail: typeof data.updatedByEmail === 'string' ? data.updatedByEmail : undefined
      };
    }
    return {
      id: SYSTEM_APPEARANCE_DOC_ID,
      theme: DEFAULT_SITE_THEME,
      updatedAt: ''
    };
  } catch (err) {
    logFirestoreDiagnostic(
      {
        operation: 'getSiteAppearanceSettings',
        path: `${SYSTEM_APPEARANCE_COLLECTION}/${SYSTEM_APPEARANCE_DOC_ID}`
      },
      err
    );
    return {
      id: SYSTEM_APPEARANCE_DOC_ID,
      theme: DEFAULT_SITE_THEME,
      updatedAt: ''
    };
  }
}

export function subscribeToSiteAppearance(
  onUpdate: (settings: SiteAppearanceSettings) => void,
  onError?: (err: unknown) => void
): () => void {
  const appearanceRef = doc(db, SYSTEM_APPEARANCE_COLLECTION, SYSTEM_APPEARANCE_DOC_ID);
  return onSnapshot(
    appearanceRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Record<string, any>;
        const theme = normalizeSiteTheme(data.theme);
        writeCachedSiteTheme(theme);
        onUpdate({
          id: snap.id,
          theme,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          updatedByEmail: typeof data.updatedByEmail === 'string' ? data.updatedByEmail : undefined
        });
      } else {
        writeCachedSiteTheme(DEFAULT_SITE_THEME);
        onUpdate({
          id: SYSTEM_APPEARANCE_DOC_ID,
          theme: DEFAULT_SITE_THEME,
          updatedAt: ''
        });
      }
    },
    (err) => {
      logFirestoreDiagnostic(
        {
          operation: 'subscribeToSiteAppearance',
          path: `${SYSTEM_APPEARANCE_COLLECTION}/${SYSTEM_APPEARANCE_DOC_ID}`
        },
        err
      );
      if (onError) onError(err);
    }
  );
}

export async function saveSiteAppearanceSettings(
  theme: SiteThemeId,
  adminMeta?: { uid?: string | null; email?: string | null }
): Promise<SiteAppearanceSettings> {
  const path = `${SYSTEM_APPEARANCE_COLLECTION}/${SYSTEM_APPEARANCE_DOC_ID}`;
  const appearanceRef = doc(db, SYSTEM_APPEARANCE_COLLECTION, SYSTEM_APPEARANCE_DOC_ID);
  const currentUser = auth.currentUser;
  const payload = buildSiteAppearancePayload(theme, {
    uid: adminMeta?.uid ?? currentUser?.uid ?? '',
    email: adminMeta?.email ?? currentUser?.email ?? ''
  });

  const validation = validateSiteAppearancePayload(payload);
  if (!validation.isValid) {
    throw new Error(validation.error || 'Pengaturan tema tidak valid.');
  }

  try {
    await executeWithFreshAuthRetry(() => setDoc(appearanceRef, payload));
    writeCachedSiteTheme(payload.theme);
    logCrudDiagnostic('saveSiteAppearanceSettings', path, 'success');
    return payload;
  } catch (error) {
    logCrudDiagnostic('saveSiteAppearanceSettings', path, 'failed', error);
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}






