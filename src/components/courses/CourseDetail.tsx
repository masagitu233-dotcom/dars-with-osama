import React, { useState } from 'react';
import {
  ArrowLeft,
  Video,
  FileText,
  Clock,
  CheckCircle2,
  PlayCircle,
  HelpCircle,
  Share2,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  ChevronRight
} from 'lucide-react';
import { Course, Session, Category, Enrollment, Quiz, QuizAttempt } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { enrollUser, getQuizById, getUserQuizAttempts } from '../../firebase/services';
import { SessionShareModal } from './SessionShareModal';
import { CourseShareModal } from './CourseShareModal';
import { buildSessionShareUrl } from '../../utils/sessionShareHelper';
import { buildCourseShareUrl, copyCourseUrlToClipboard } from '../../utils/courseShareHelper';
import {
  evaluateSessionQuizStatus,
  findFirstUncompletedPrecedingQuizSession,
  extractValidQuizId,
  SessionQuizStatus
} from '../../utils/quizFlowHelper';
import { QuizRequiredModal } from './QuizRequiredModal';
import { getAosDelay } from '../../utils/aosManager';

interface CourseDetailProps {
  course: Course;
  category?: Category;
  sessions: Session[];
  enrollment?: Enrollment | null;
  onBack: () => void;
  onSelectSession: (session: Session) => void;
  onOpenCertificate: (course: Course) => void;
  onRefreshEnrollment: () => void;
  onStartQuiz?: (quiz: Quiz, session?: Session) => void;
}

export const CourseDetail: React.FC<CourseDetailProps> = ({
  course,
  category,
  sessions,
  enrollment,
  onBack,
  onSelectSession,
  onRefreshEnrollment,
  onStartQuiz
}) => {
  const { user, isAdmin, loading: authLoading, openGuestModal } = useAuth();
  useLanguage();
  const [enrolling, setEnrolling] = useState(false);
  const [copiedSessionId, setCopiedSessionId] = useState<string | null>(null);
  const [sharingSession, setSharingSession] = useState<Session | null>(null);
  const [courseShareModalOpen, setCourseShareModalOpen] = useState<boolean>(false);
  const [copiedCourseUrl, setCopiedCourseUrl] = useState<boolean>(false);
  const [userAttempts, setUserAttempts] = useState<QuizAttempt[]>([]);
  const [quizzesMap, setQuizzesMap] = useState<Record<string, Quiz>>({});
  const [quizWarningModalOpen, setQuizWarningModalOpen] = useState(false);
  const [blockingSessionForModal, setBlockingSessionForModal] = useState<Session | null>(null);
  const [blockingQuizForModal, setBlockingQuizForModal] = useState<Quiz | null>(null);
  const [blockingQuizStatusForModal, setBlockingQuizStatusForModal] = useState<SessionQuizStatus | null>(null);

  React.useEffect(() => {
    if (!user) {
      setUserAttempts([]);
      return;
    }
    getUserQuizAttempts(user.uid).then(attempts => {
      setUserAttempts(attempts);
    });
  }, [user, enrollment]);

  React.useEffect(() => {
    const quizIds = sessions
      .map(s => extractValidQuizId(s.quizId))
      .filter((id): id is string => Boolean(id));

    if (quizIds.length === 0) return;

    Promise.all(
      quizIds.map(async id => getQuizById(id))
    ).then(fetched => {
      const map: Record<string, Quiz> = {};
      fetched.forEach(q => {
        if (q) map[q.id] = q;
      });
      setQuizzesMap(map);
    });
  }, [sessions]);

  const handleStartQuizForSession = async (e: React.MouseEvent, targetSession: Session) => {
    e.stopPropagation();
    const qId = extractValidQuizId(targetSession.quizId);
    if (!qId) return;

    if (!user) {
      openGuestModal(course, {
        type: 'quiz',
        courseId: course.id,
        sessionId: targetSession.id,
        quizId: qId,
        onSuccess: async () => {
          const q = quizzesMap[qId] || (await getQuizById(qId));
          if (q && onStartQuiz) {
            onStartQuiz(q, targetSession);
          } else {
            onSelectSession(targetSession);
          }
        }
      });
      return;
    }

    // Verify preceding sessions in this course do not have uncompleted quizzes (bypassed for verified admins)
    const blockCheck = findFirstUncompletedPrecedingQuizSession(
      sessions,
      targetSession,
      userAttempts,
      quizzesMap,
      { isAdmin }
    );
    if (blockCheck.hasBlockingQuiz && blockCheck.blockingSession) {
      setBlockingSessionForModal(blockCheck.blockingSession);
      setBlockingQuizForModal(blockCheck.blockingQuiz || null);
      setBlockingQuizStatusForModal(blockCheck.status || null);
      setQuizWarningModalOpen(true);
      return;
    }

    let q: Quiz | null = quizzesMap[qId] || null;
    if (!q) {
      q = await getQuizById(qId);
    }
    if (q && onStartQuiz) {
      onStartQuiz(q, targetSession);
    } else {
      onSelectSession(targetSession);
    }
  };

  const handleCopySessionUrl = (e: React.MouseEvent, session: Session) => {
    e.stopPropagation();
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://darswithosama.com';
    const url = buildSessionShareUrl(session, origin);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedSessionId(session.id);
      setTimeout(() => {
        setCopiedSessionId(prev => (prev === session.id ? null : prev));
      }, 3000);
    } catch (err) {
      console.error('Failed to copy session link:', err);
    }
  };

  const handleOpenShareModal = (e: React.MouseEvent, session: Session) => {
    e.stopPropagation();
    setSharingSession(session);
  };

  const handleEnrollClick = async () => {
    if (authLoading) return;
    if (!user) {
      openGuestModal(course, {
        type: 'enroll',
        courseId: course.id,
        onSuccess: async () => {
          onRefreshEnrollment();
        }
      });
      return;
    }

    try {
      setEnrolling(true);
      await enrollUser(user.uid, course.id);
      onRefreshEnrollment();
    } catch (err) {
      console.error('Enrollment error:', err);
    } finally {
      setEnrolling(false);
    }
  };

  const handleShareCourse = async () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://darswithosama.com';
    const url = buildCourseShareUrl(course, origin);

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${course.title} - Dars with Osama`,
          text: `Yuk, pelajari kurikulum "${course.title}" bersama ${course.instructor} di platform Dars with Osama:`,
          url
        });
        return;
      } catch {
        // Fallback to clipboard copy + modal
      }
    }

    const success = await copyCourseUrlToClipboard(url);
    if (success) {
      setCopiedCourseUrl(true);
      setTimeout(() => setCopiedCourseUrl(false), 3000);
    }
    setCourseShareModalOpen(true);
  };

  const handleSessionItemClick = (targetSession: Session) => {
    // Authenticated students and visitors are permitted to watch videos across all sessions
    onSelectSession(targetSession);
  };

  const handleGoToBlockingQuiz = async () => {
    const target = blockingSessionForModal;
    const preQuiz = blockingQuizForModal;
    setQuizWarningModalOpen(false);
    setBlockingSessionForModal(null);
    setBlockingQuizForModal(null);
    setBlockingQuizStatusForModal(null);

    if (!target) return;
    const qId = target.quizId;
    if (!qId) {
      onSelectSession(target);
      return;
    }
    let q: Quiz | null = preQuiz || (quizzesMap[qId] ?? null);
    if (!q) {
      q = await getQuizById(qId);
    }
    if (q && onStartQuiz) {
      onStartQuiz(q, target);
    } else {
      onSelectSession(target);
    }
  };

  const handleDismissQuizWarning = () => {
    setQuizWarningModalOpen(false);
    setBlockingSessionForModal(null);
    setBlockingQuizForModal(null);
    setBlockingQuizStatusForModal(null);
  };

  const handleStartOrContinue = () => {
    if (authLoading) return;
    if (!user) {
      openGuestModal(course, {
        type: 'enroll',
        courseId: course.id,
        onSuccess: () => {
          if (sessions.length > 0) {
            handleSessionItemClick(sessions[0]);
          }
        }
      });
      return;
    }
    if (sessions.length === 0) return;
    if (enrollment?.lastSessionId) {
      const last = sessions.find(s => s.id === enrollment.lastSessionId);
      if (last) {
        handleSessionItemClick(last);
        return;
      }
    }
    handleSessionItemClick(sessions[0]);
  };

  const completedIds = new Set(enrollment?.completedSessionIds || []);

  return (
    <div className="max-w-[1200px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Back Button */}
      <button
        onClick={onBack}
        data-aos="fade-up"
        className="px-3.5 py-2 text-xs flex items-center gap-2 font-semibold rounded-lg border border-[#E6DEC8] bg-[#FFFDF7] text-[#013E37] hover:bg-[#FFEFB3]/60 hover:border-[#D6AD52] shadow-2xs neo:nb-btn neo:border-2 neo:border-[#F5DABF] neo:text-[#F5DABF] neo:bg-transparent neo:hover:bg-[#F5DABF] neo:hover:text-[#0F3D3A] neo:font-bold neo:shadow-[3px_3px_0px_#171717] cursor-pointer transition"
      >
        <ArrowLeft className="w-4 h-4 text-[#013E37] neo:text-[#F5DABF]" />
        <span>Kembali ke Katalog Kursus</span>
      </button>

      {/* Hero Header Card */}
      <div
        data-aos="fade-up"
        className="nb-card overflow-hidden relative bg-[#FFFDF7] border border-[#E6DEC8] shadow-[0_4px_20px_-4px_rgba(1,62,55,0.07)] text-[#182C25] neo:bg-[#FFF5E9] neo:border-2 neo:border-[#171717] neo:shadow-[5px_5px_0px_#171717] neo:text-[#0F3D3A]"
      >
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-0 relative">
          {/* 1. Thumbnail Cover Image */}
          <div className="order-1 lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-1 relative aspect-[16/10] lg:aspect-auto lg:h-56 w-full overflow-hidden border-b border-[#E6DEC8] lg:border-l neo:border-b-2 neo:lg:border-b-2 neo:lg:border-l-2 neo:border-[#171717]">
            <img
              src={course.coverImageUrl || 'https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format&fit=crop&w=1200&q=80'}
              alt={course.title}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format&fit=crop&w=1200&q=80';
              }}
            />
          </div>

          {/* 2. Left Details */}
          <div className="order-2 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-span-2 p-5 sm:p-6 md:p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              {/* Category & Level Badges */}
              <div className="flex flex-wrap items-center gap-2">
                {category && (
                  <span className="nb-badge bg-[#0F3D3A] text-white border-[#0F3D3A] neo:bg-[#0F3D3A] neo:text-[#F5DABF] neo:border-[#171717]">
                    {category.name}
                  </span>
                )}
                <span className="nb-badge bg-[#0F3D3A]/10 text-[#0F3D3A] border-[#0F3D3A]/20 neo:bg-[#FAF7F0] neo:text-[#0F3D3A] neo:border-[#171717] capitalize">
                  Level: {course.level}
                </span>
              </div>

              {/* Course Titles */}
              <h1 className="dars-page-title font-bold neo:font-extrabold text-[#013E37] neo:text-[#0F3D3A] font-serif-brand leading-tight">
                {course.title}
              </h1>

              {course.titleAr && (
                <p className="font-amiri text-lg sm:text-xl font-bold text-[#123D32] neo:text-[#6C151E] leading-[1.9]" dir="rtl">
                  {course.titleAr}
                </p>
              )}

              {/* Description */}
              <p className="text-[#5C6358] neo:text-[#171717]/80 text-xs sm:text-sm leading-relaxed">
                {course.description}
              </p>

              {/* Instructor Box */}
              <div className="p-3.5 bg-[#FAF7F0] border border-[#E6DEC8] rounded-xl neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:rounded-lg flex items-center justify-between text-xs sm:text-sm text-[#182C25] neo:text-[#0F3D3A]">
                <div>
                  <p className="text-[#5C6358] neo:text-[#0F3D3A]/70 text-[11px] font-semibold neo:font-bold uppercase tracking-wider">Pensyarah / Pengajar:</p>
                  <p className="font-bold neo:font-extrabold text-[#013E37] neo:text-[#0F3D3A] text-sm mt-0.5">{course.instructor}</p>
                  {course.instructorTitle && (
                    <p className="text-[#5C6358] neo:text-[#0F3D3A]/80 text-xs font-medium neo:font-semibold">{course.instructorTitle}</p>
                  )}
                </div>
                {course.instructorAr && (
                  <p className="font-amiri text-base font-bold text-[#013E37] neo:text-[#6C151E] text-right leading-[1.8]" dir="rtl">
                    {course.instructorAr}
                  </p>
                )}
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-3.5 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717] flex flex-wrap items-center gap-3">
              {enrollment ? (
                <button
                  onClick={handleStartOrContinue}
                  className="nb-btn nb-btn-primary neo:nb-btn-gold px-5 py-2.5 text-xs sm:text-sm"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Lanjutkan Belajar ({enrollment.progressPercent}%)</span>
                </button>
              ) : (
                <button
                  onClick={handleEnrollClick}
                  disabled={enrolling}
                  className="nb-btn nb-btn-primary px-5 py-2.5 text-xs sm:text-sm disabled:opacity-50"
                >
                  {enrolling ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{enrolling ? 'Mendaftar...' : 'Mulai Belajar Kursus Ini'}</span>
                </button>
              )}

              {/* Bagikan Pembelajaran Button */}
              <button
                type="button"
                onClick={handleShareCourse}
                className="nb-btn nb-btn-secondary px-4 py-2.5 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                title="Bagikan tautan permanen kurikulum pembelajaran ini"
              >
                {copiedCourseUrl ? (
                  <Check className="w-4 h-4 text-[#013E37] neo:text-[#0F3D3A]" />
                ) : (
                  <Share2 className="w-4 h-4 text-[#013E37] neo:text-[#0F3D3A]" />
                )}
                <span>{copiedCourseUrl ? 'Link Disalin!' : 'Bagikan Pembelajaran'}</span>
              </button>
            </div>
          </div>

          {/* 3. Quick Info & Rincian Program */}
          <div className="order-3 lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-2 p-4 sm:p-5 space-y-3.5 bg-[#FAF7F0] border-t border-[#E6DEC8] lg:border-l text-[#182C25] neo:bg-[#FAF7F0] neo:border-t-2 neo:lg:border-l-2 neo:border-[#171717] neo:text-[#0F3D3A] flex flex-col justify-between">
            <div className="space-y-3">
              <h4 className="text-[11px] font-bold neo:font-extrabold uppercase tracking-wider text-[#013E37] neo:text-[#0F3D3A]">Rincian Program</h4>
              <div className="space-y-2 text-xs sm:text-[13px]">
                <div className="flex items-center justify-between text-[#182C25] neo:text-[#0F3D3A] py-1.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]/20">
                  <span className="flex items-center gap-2 font-medium neo:font-semibold text-[#5C6358] neo:text-[#0F3D3A]/80">
                    <Clock className="w-4 h-4 text-[#0F3D3A] neo:text-[#0F3D3A]" />
                    <span>Jumlah Sesi:</span>
                  </span>
                  <span className="font-bold neo:font-extrabold text-[#013E37] neo:text-[#0F3D3A]">{sessions.length} Sesi Pembelajaran</span>
                </div>

                <div className="flex items-center justify-between text-[#182C25] neo:text-[#0F3D3A] py-1.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]/20">
                  <span className="flex items-center gap-2 font-medium neo:font-semibold text-[#5C6358] neo:text-[#0F3D3A]/80">
                    <CheckCircle2 className="w-4 h-4 text-[#0F3D3A] neo:text-[#0F3D3A]" />
                    <span>Batas Nilai Kelulusan:</span>
                  </span>
                  <span className="font-bold neo:font-extrabold text-[#013E37] neo:text-[#0F3D3A]">{course.passingGrade}%</span>
                </div>
              </div>
            </div>

            {/* Guest Information Notice */}
            <div className="p-3 bg-[#FFFDF7] border border-[#E6DEC8] rounded-lg text-[#182C25] neo:bg-[#FFF5E9] neo:border-2 neo:border-[#171717] neo:rounded-md neo:text-[#0F3D3A] text-xs space-y-1">
              <p className="font-bold neo:font-extrabold text-[#013E37] neo:text-[#0F3D3A]">Akses Terbuka untuk Kaum Muslimin:</p>
              <p className="text-[#5C6358] neo:text-[#171717]/80 leading-relaxed">Pengunjung bebas menonton rekaman dan membaca materi. Daftarkan akun untuk menyimpan riwayat nilai dan kemajuan belajar Anda.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Syllabus / Sessions List */}
      <div className="space-y-3.5">
        <div data-aos="fade-up" className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="dars-section-title font-bold neo:font-extrabold text-[#013E37] neo:text-[#F5DABF] font-serif-brand">
              Daftar Sesi Pembelajaran ({sessions.length})
            </h2>
            <p className="text-xs sm:text-[13px] text-[#5C6358] neo:text-[#FFF5E9]/90">
              Klik pada sesi untuk mulai menyimak materi video, naskah PDF, catatan kajian, dan evaluasi kuis.
            </p>
          </div>
          {isAdmin && (
            <span className="nb-badge bg-[#FFEFB3]/70 text-[#013E37] border-[#D6AD52]/60 neo:bg-[#4CA7A1] neo:text-[#001722] neo:border-[#171717] text-[11px] font-bold neo:font-extrabold">
              Mode Admin: Bebas Akses Semua Kuis
            </span>
          )}
        </div>

        {sessions.length > 0 ? (
          <div className="space-y-3">
            {sessions.map((session, idx) => {
              const isSessionDone = completedIds.has(session.id);
              const validQuizId = extractValidQuizId(session.quizId);
              const sQuiz = validQuizId ? quizzesMap[validQuizId] : null;
              const quizStatus = evaluateSessionQuizStatus(session, sQuiz, userAttempts);

              return (
                <div
                  key={session.id}
                  data-aos="fade-up"
                  data-aos-delay={getAosDelay(idx, 2)}
                  onClick={() => handleSessionItemClick(session)}
                  className={`group rounded-xl border transition-all p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer neo:rounded-lg neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] neo:hover:-translate-x-0.5 neo:hover:-translate-y-0.5 neo:hover:shadow-[5px_5px_0px_#171717] hover:border-[#D6AD52] hover:shadow-md ${
                    isSessionDone
                      ? 'bg-[#FAF7F0] border-[#D6AD52]/60 neo:bg-[#EFE5D2]'
                      : 'bg-[#FFFDF7] border-[#E6DEC8] shadow-xs neo:bg-white'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {/* Index Box or Completion Checkmark */}
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold neo:font-extrabold text-sm shrink-0 border transition neo:rounded-md neo:border-2 neo:border-[#171717] ${
                      isSessionDone
                        ? 'bg-[#0F3D3A] text-white border-[#0F3D3A] neo:bg-[#4CA7A1] neo:text-[#001722]'
                        : 'bg-[#FAF7F0] text-[#013E37] border-[#E6DEC8] group-hover:bg-[#013E37] group-hover:text-white neo:bg-[#FAF7F0] neo:text-[#171717] neo:group-hover:bg-[#123D32] neo:group-hover:text-white'
                    }`}>
                      {isSessionDone ? <CheckCircle2 className="w-5 h-5 text-white neo:text-[#001722]" /> : idx + 1}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold neo:font-extrabold text-sm sm:text-base text-[#182C25] group-hover:text-[#013E37] neo:text-[#171717] neo:group-hover:text-[#123D32] transition">
                          {session.title}
                        </h4>
                        {isSessionDone && (
                          <span className="nb-badge bg-[#FFEFB3]/70 text-[#013E37] border-[#D6AD52]/60 neo:bg-[#4CA7A1] neo:text-[#001722] neo:border-[#171717] text-[10px]">
                            Selesai
                          </span>
                        )}
                      </div>

                      {session.titleAr && (
                        <p className="font-amiri text-base font-bold text-[#123D32] neo:text-[#123D32] leading-tight" dir="rtl">
                          {session.titleAr}
                        </p>
                      )}

                      <p className="text-xs text-[#5C6358] neo:text-[#525855] line-clamp-1 max-w-2xl">
                        {session.description}
                      </p>

                      {/* Dedicated Quiz Button directly beneath this session */}
                      {validQuizId && (
                        <div className="pt-2">
                          {quizStatus.status === 'passed' ? (
                            <button
                              type="button"
                              onClick={(e) => handleStartQuizForSession(e, session)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3D3A]/10 text-[#0F3D3A] border border-[#0F3D3A]/25 hover:bg-[#013E37] hover:text-white neo:rounded-md neo:bg-[#FAF7F0] neo:text-[#123D32] neo:border-2 neo:border-[#171717] text-xs font-semibold neo:font-bold neo:hover:bg-[#4CA7A1] neo:hover:text-[#001722] transition cursor-pointer"
                              title={`Kuis sesi ${session.title} telah selesai dan lulus (${quizStatus.bestScore}%). Klik untuk melihat hasil.`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Kuis Selesai ({quizStatus.bestScore}%)</span>
                              <span className="text-[10px] underline ml-1 font-bold neo:font-extrabold">Lihat Hasil</span>
                            </button>
                          ) : quizStatus.status === 'failed' ? (
                            <button
                              type="button"
                              onClick={(e) => handleStartQuizForSession(e, session)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF7F0] text-[#013E37] border border-[#E6DEC8] hover:bg-[#FFEFB3]/70 neo:rounded-md neo:bg-[#FAF7F0] neo:text-[#123D32] neo:border-2 neo:border-[#171717] text-xs font-semibold neo:font-bold transition cursor-pointer"
                              title={`Nilai kuis antum (${quizStatus.bestScore}%) belum memenuhi batas kelulusan (${quizStatus.passingScore}%). Klik untuk mengulang kuis.`}
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              <span>Ulangi Kuis ({quizStatus.bestScore}%)</span>
                              <span className="text-[10px] underline ml-1 font-bold neo:font-extrabold text-[#013E37] neo:text-[#4CA7A1]">Kerjakan Lagi</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleStartQuizForSession(e, session)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFEFB3]/60 text-[#013E37] border border-[#D6AD52]/50 hover:bg-[#013E37] hover:text-white neo:rounded-md neo:bg-[#FAF7F0] neo:text-[#123D32] neo:border-2 neo:border-[#171717] text-xs font-semibold neo:font-bold neo:hover:bg-[#4CA7A1] neo:hover:text-[#001722] transition cursor-pointer"
                              title={`Kerjakan kuis evaluasi pemahaman untuk sesi ${session.title}`}
                            >
                              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>Kerjakan Kuis</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-80" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>


                  {/* Badges & Share Actions on Right */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                    {session.youtubeUrl && (
                      <span className="nb-badge bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-[#171717]">
                        <Video className="w-3.5 h-3.5 text-[#0F3D3A] neo:text-[#123D32]" />
                        <span>Video</span>
                      </span>
                    )}
                    {session.pdfUrl && (
                      <span className="nb-badge bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-[#171717]">
                        <FileText className="w-3.5 h-3.5 text-[#0F3D3A] neo:text-[#123D32]" />
                        <span>PDF</span>
                      </span>
                    )}
                    {session.quizId && (
                      <span className="nb-badge bg-[#FAF7F0] text-[#182C25] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-[#171717] neo:border-[#171717]">
                        <HelpCircle className="w-3.5 h-3.5 text-[#0F3D3A] neo:text-[#123D32]" />
                        <span>Kuis</span>
                      </span>
                    )}

                    {/* Quick Copy Link */}
                    <button
                      type="button"
                      onClick={(e) => handleCopySessionUrl(e, session)}
                      className="nb-btn nb-btn-secondary px-2.5 py-1.5 text-[11px]"
                      title={`Salin link ${session.title}`}
                    >
                      {copiedSessionId === session.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#013E37] neo:text-[#123D32]" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#013E37] neo:text-[#123D32]" />
                          <span>Salin Link</span>
                        </>
                      )}
                    </button>

                    {/* Quick Share Session */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenShareModal(e, session)}
                      className="nb-btn nb-btn-primary px-2.5 py-1.5 text-[11px]"
                      title={`Bagikan ${session.title}`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Bagikan</span>
                    </button>

                    <span className="p-1.5 text-[#013E37] neo:text-[#123D32] group-hover:translate-x-1 transition-all">
                      <PlayCircle className="w-6 h-6" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 nb-card text-center text-[#5C6358] neo:text-[#525855] text-sm">
            Belum ada sesi pembelajaran yang dipublikasikan untuk kursus ini.
          </div>
        )}
      </div>

      {/* Course Share Modal */}
      <CourseShareModal
        isOpen={courseShareModalOpen}
        onClose={() => setCourseShareModalOpen(false)}
        course={course}
      />

      {/* Session Share Modal */}
      {sharingSession && (
        <SessionShareModal
          isOpen={Boolean(sharingSession)}
          onClose={() => setSharingSession(null)}
          session={sharingSession}
          course={course}
        />
      )}

      {/* Quiz Required Warning Modal */}
      <QuizRequiredModal
        isOpen={quizWarningModalOpen}
        onClose={handleDismissQuizWarning}
        onGoToQuiz={handleGoToBlockingQuiz}
        blockingSession={blockingSessionForModal}
        blockingQuiz={blockingQuizForModal}
        quizStatus={blockingQuizStatusForModal}
      />
    </div>
  );
};
