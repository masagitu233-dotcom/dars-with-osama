import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  Award,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  HelpCircle,
  Lock,
  ShieldCheck
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Quiz, Course, Session, QuizAttempt } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { saveQuizAttempt, getUserQuizAttempts, getSessionsByCourse, getQuizById } from '../../firebase/services';
import { findFirstUncompletedPrecedingQuizSession, SessionQuizStatus } from '../../utils/quizFlowHelper';

interface QuizViewProps {
  quiz: Quiz;
  course: Course;
  session?: Session;
  onBackToSession: () => void;
  onOpenCertificate: (course: Course) => void;
  onRefreshEnrollment: () => void;
}

export const QuizView: React.FC<QuizViewProps> = ({
  quiz,
  course,
  session,
  onBackToSession,
  onRefreshEnrollment
}) => {
  const { user, userProfile, isAdmin, loading: authLoading, openGuestModal } = useAuth();
  const [checkingLock, setCheckingLock] = useState<boolean>(true);
  const [blockingInfo, setBlockingInfo] = useState<{
    hasBlockingQuiz: boolean;
    blockingSession?: Session;
    blockingQuiz?: Quiz | null;
    status?: SessionQuizStatus;
  } | null>(null);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scoreResult, setScoreResult] = useState<{
    score: number;
    passed: boolean;
    totalPoints: number;
    maxPoints: number;
    correctCount: number;
    totalCount: number;
  } | null>(null);

  const [pastAttempts, setPastAttempts] = useState<QuizAttempt[]>([]);
  const [, setLoadingAttempts] = useState(true);

  const [timeLeft, setTimeLeft] = useState<number>(
    quiz.timeLimitMinutes > 0 ? quiz.timeLimitMinutes * 60 : 0
  );

  const questions = quiz.questions || [];
  const currentQuestion = questions[currentQuestionIndex];

  useEffect(() => {
    if (!user || !course || isAdmin) {
      setCheckingLock(false);
      setBlockingInfo(null);
      return;
    }
    let isMounted = true;
    setCheckingLock(true);

    Promise.all([
      getSessionsByCourse(course.id),
      getUserQuizAttempts(user.uid)
    ]).then(async ([sessions, attempts]) => {
      if (!isMounted) return;
      const targetS = session || sessions.find(s => s.quizId === quiz.id || s.id === quiz.sessionId) || sessions[0];
      if (targetS) {
        const quizIds = sessions
          .map(s => s.quizId)
          .filter((id): id is string => Boolean(id && id.trim().length > 0));
        const qMap: Record<string, Quiz> = { [quiz.id]: quiz };
        await Promise.all(
          quizIds.map(async id => {
            if (!qMap[id]) {
              const q = await getQuizById(id);
              if (q) qMap[id] = q;
            }
          })
        );

        const check = findFirstUncompletedPrecedingQuizSession(
          sessions,
          targetS,
          attempts,
          qMap,
          { isAdmin: false }
        );
        if (check.hasBlockingQuiz) {
          setBlockingInfo(check);
        } else {
          setBlockingInfo(null);
        }
      }
      setCheckingLock(false);
    }).catch(err => {
      console.error('Error checking quiz access lock:', err);
      if (isMounted) setCheckingLock(false);
    });

    return () => {
      isMounted = false;
    };
  }, [user?.uid, isAdmin, course?.id, quiz.id, session?.id]);

  useEffect(() => {
    if (!user) return;
    getUserQuizAttempts(user.uid).then((all) => {
      const filtered = all.filter(a => a.quizId === quiz.id);
      setPastAttempts(filtered);
      setLoadingAttempts(false);
    });
  }, [user, quiz.id]);

  const isQuizBlocked =
    authLoading ||
    checkingLock ||
    !user ||
    (!isAdmin && Boolean(blockingInfo?.hasBlockingQuiz && blockingInfo.blockingSession));

  useEffect(() => {
    if (isQuizBlocked || submitted || quiz.timeLimitMinutes <= 0) return;

    if (timeLeft <= 0) {
      handleAutoSubmit();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, submitted, quiz.timeLimitMinutes, isQuizBlocked]);

  if (authLoading || checkingLock) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-10 h-10 border-3 border-[#013E37] neo:border-[#123D32] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-[#182C25] neo:text-[#171717] font-bold">Memeriksa status dan urutan kuis...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6 animate-fade-in-up">
        <div className="w-16 h-16 mx-auto rounded-xl neo:rounded-lg bg-[#FFEFB3]/70 text-[#013E37] border border-[#D6AD52]/60 shadow-sm neo:bg-[#D6AD52] neo:border-2 neo:border-[#292D2B] neo:shadow-[4px_4px_0px_#292D2B] flex items-center justify-center neo:text-[#123D32]">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#013E37] neo:text-[#292D2B] font-serif-brand">
            Akses Kuis Evaluasi Terbatas
          </h2>
          <p className="text-[#5C6358] neo:text-[#626A66] text-sm max-w-lg mx-auto leading-relaxed">
            Silakan masuk ke akun Dars with Osama untuk mulai belajar, mengerjakan kuis evaluasi <strong className="text-[#013E37] neo:text-[#123D32]">{quiz.title}</strong>, dan menyimpan nilai kelulusan Anda.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => openGuestModal(course, { type: 'quiz', courseId: course.id, quizId: quiz.id })}
            className="nb-btn nb-btn-primary w-full sm:w-auto px-6 py-3.5 text-sm"
          >
            Masuk / Daftar Akun
          </button>
          <button
            onClick={onBackToSession}
            className="nb-btn nb-btn-secondary w-full sm:w-auto px-5 py-3.5 text-sm"
          >
            Kembali ke Sesi Materi
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin && blockingInfo?.hasBlockingQuiz && blockingInfo.blockingSession) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6 animate-fade-in-up">
        <div className="w-16 h-16 mx-auto rounded-xl neo:rounded-lg bg-[#FFEFB3]/70 text-[#013E37] border border-[#D6AD52]/60 shadow-sm neo:bg-[#FAF7F0] neo:border-2 neo:border-[#171717] neo:shadow-[4px_4px_0px_#171717] flex items-center justify-center neo:text-[#123D32]">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#013E37] neo:text-[#171717] font-serif-brand">
            Akses Kuis Terkunci
          </h2>
          <p className="text-[#5C6358] neo:text-[#525855] text-sm max-w-lg mx-auto leading-relaxed">
            Anda belum menyelesaikan atau belum lulus kuis pada sesi sebelumnya (
            <strong className="text-[#182C25] neo:text-[#171717]">
              {blockingInfo.blockingSession.title}
            </strong>
            ). Silakan selesaikan kuis sesi tersebut terlebih dahulu untuk dapat mengerjakan kuis ini.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={onBackToSession}
            className="nb-btn nb-btn-gold px-6 py-3.5 text-sm"
          >
            Kembali ke Sesi Pembelajaran
          </button>
        </div>
      </div>
    );
  }

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (submitted) return;
    setAnswers(prev => ({
      ...prev,
      [questionId]: optionIndex
    }));
  };

  const handleAutoSubmit = () => {
    if (!submitted) {
      calculateAndSaveScore();
    }
  };

  const calculateAndSaveScore = async () => {
    if (submitting || !user) return;
    setSubmitting(true);

    let totalPoints = 0;
    let maxPoints = 0;
    let correctCount = 0;

    questions.forEach((q) => {
      const qPoints = q.points || 10;
      maxPoints += qPoints;
      const chosen = answers[q.id];
      if (chosen !== undefined && chosen === q.correctAnswerIndex) {
        totalPoints += qPoints;
        correctCount++;
      }
    });

    const score = maxPoints > 0 ? Math.round((totalPoints / maxPoints) * 100) : 100;
    const passed = score >= (quiz.passingScore || 70);

    const result = {
      score,
      passed,
      totalPoints,
      maxPoints,
      correctCount,
      totalCount: questions.length
    };

    setScoreResult(result);
    setSubmitted(true);

    if (passed) {
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.5 }
      });
    }

    try {
      const attemptNumber = pastAttempts.length + 1;
      const attemptPayload: Omit<QuizAttempt, 'id'> = {
        userId: user.uid,
        userName: userProfile?.displayName || user.displayName || user.email?.split('@')[0] || (isAdmin ? 'Admin' : 'Peserta'),
        userEmail: user.email || '',
        quizId: quiz.id,
        ...(session?.id ? { sessionId: session.id } : {}),
        courseId: course.id,
        score,
        passed,
        totalPoints,
        maxPoints,
        answers,
        submittedAt: new Date().toISOString(),
        attemptNumber,
        ...(isAdmin
          ? { isAdminAttempt: true, submitterRole: 'admin' as const }
          : { isAdminAttempt: false, submitterRole: 'student' as const })
      };

      const savedId = await saveQuizAttempt(attemptPayload);
      setPastAttempts(prev => [{ id: savedId, ...attemptPayload }, ...prev]);

      // Admin quiz activity must NEVER update or pollute student enrollment progress
      if (!isAdmin) {
        onRefreshEnrollment();
      }
    } catch (err) {
      console.error('Error saving quiz attempt:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setSubmitted(false);
    setScoreResult(null);
    setCurrentQuestionIndex(0);
    setTimeLeft(quiz.timeLimitMinutes > 0 ? quiz.timeLimitMinutes * 60 : 0);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const remainingAttempts = quiz.maxAttempts > 0 
    ? Math.max(0, quiz.maxAttempts - pastAttempts.length - (submitted ? 1 : 0)) 
    : 999;

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-4 sm:space-y-5">
      {/* Top Header */}
      <div data-aos="fade-up" className="flex items-center justify-between pb-3.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]">
        <button
          onClick={onBackToSession}
          className="nb-btn border border-[#E6DEC8] text-[#013E37] bg-[#FFFDF7] hover:bg-[#FFEFB3]/60 neo:border-2 neo:border-[#F5DABF] neo:text-[#F5DABF] neo:bg-transparent neo:hover:bg-[#F5DABF] neo:hover:text-[#0F3D3A] px-3.5 py-2 text-xs flex items-center gap-2 font-bold cursor-pointer transition shadow-xs neo:shadow-[3px_3px_0px_#171717]"
        >
          <ArrowLeft className="w-4 h-4 text-[#013E37] neo:text-[#F5DABF]" />
          <span>Kembali ke Sesi Belajar</span>
        </button>

        {/* Timer Badge if time limit */}
        {quiz.timeLimitMinutes > 0 && !submitted && (
          <div className={`nb-badge px-3 py-1.5 text-xs font-mono ${
            timeLeft < 60
              ? 'bg-[#F04438] text-white animate-pulse'
              : 'bg-[#FFEFB3]/80 text-[#013E37] border-[#D6AD52]/60 neo:bg-[#D6AD52] neo:text-[#123D32]'
          }`}>
            <Clock className="w-4 h-4" />
            <span>Sisa Waktu: {formatTime(timeLeft)}</span>
          </div>
        )}
      </div>

      {/* Admin Unrestricted Access Notice */}
      {isAdmin && (
        <div
          data-aos="fade-up"
          className="p-3 rounded-xl neo:rounded-lg bg-[#FFEFB3]/60 text-[#013E37] border border-[#D6AD52]/60 shadow-xs neo:bg-[#4CA7A1] neo:text-[#001722] neo:border-2 neo:border-[#171717] neo:shadow-[3px_3px_0px_#171717] flex items-start gap-2.5 text-xs font-bold"
        >
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#013E37] neo:text-[#001722]" />
          <div>
            <span className="font-extrabold uppercase tracking-wide">Mode Akses Admin Aktif:</span>{' '}
            <span>
              Anda dapat membuka, mengerjakan, dan mengulang kuis dari sesi mana pun tanpa terkunci progres urutan. Hasil pengerjaan admin ditandai terpisah dan tidak memengaruhi progres maupun statistik nilai santri.
            </span>
          </div>
        </div>
      )}

      {/* Result Screen upon submission */}
      {submitted && scoreResult ? (
        <div
          data-aos="fade-up"
          className="nb-card p-5 sm:p-7 space-y-6 bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] shadow-[var(--dars-shadow)] neo:bg-[#FFF5E9] neo:text-[#0F3D3A] neo:border-2 neo:border-[#171717] neo:shadow-[5px_5px_0px_#171717]"
        >
          {/* Result Card */}
          <div className="text-center space-y-4">
            <div className={`w-20 h-20 rounded-xl neo:rounded-lg mx-auto flex items-center justify-center text-3xl border neo:border-2 shadow-sm neo:shadow-[4px_4px_0px_#292D2B] ${
              scoreResult.passed
                ? 'bg-[#FFEFB3]/80 text-[#013E37] border-[#D6AD52] neo:bg-[#D6AD52] neo:text-[#123D32] neo:border-[#292D2B]'
                : 'bg-[#F04438] text-white border-[#F04438] neo:border-[#292D2B]'
            }`}>
              {scoreResult.passed ? <Award className="w-10 h-10" /> : <XCircle className="w-10 h-10" />}
            </div>

            <div className="space-y-1.5">
              <span className={`nb-badge ${
                scoreResult.passed
                  ? 'bg-[#013E37] text-white neo:bg-[#123D32] neo:text-[#D6AD52]'
                  : 'bg-[#F04438] text-white'
              }`}>
                {scoreResult.passed ? 'Lulus Evaluasi' : 'Belum Memenuhi Batas Kelulusan'}
              </span>

              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#013E37] neo:text-[#292D2B] font-serif-brand pt-1">
                Nilai Anda: {scoreResult.score}%
              </h2>

              <p className="text-xs sm:text-sm text-[#5C6358] neo:text-[#626A66] font-medium">
                Menjawab benar {scoreResult.correctCount} dari {scoreResult.totalCount} pertanyaan (Total Skor: {scoreResult.totalPoints}/{scoreResult.maxPoints} poin).
                Batas kelulusan: {quiz.passingScore}%.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]/20">
            {(isAdmin || !scoreResult.passed || quiz.maxAttempts === 0 || remainingAttempts > 0) && (
              <button
                onClick={handleRetake}
                className="nb-btn nb-btn-secondary px-5 py-3 text-sm"
              >
                <RotateCcw className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
                <span>
                  Ulangi Kuis {isAdmin ? '(Mode Admin)' : quiz.maxAttempts > 0 ? `(Sisa ${remainingAttempts}x)` : ''}
                </span>
              </button>
            )}

            <button
              onClick={onBackToSession}
              className="nb-btn nb-btn-primary px-5 py-3 text-sm"
            >
              Lanjutkan ke Sesi Pelajaran
            </button>
          </div>

          {/* Answer Review & Explanations (if allowed) */}
          {quiz.showAnswersAfterSubmit && (
            <div className="space-y-4 pt-6 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]">
              <h3 className="font-extrabold text-[#013E37] neo:text-[#292D2B] text-lg font-serif-brand">
                Pembahasan dan Kunci Jawaban
              </h3>
              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const userAnswer = answers[q.id];
                  const isCorrect = userAnswer === q.correctAnswerIndex;

                  return (
                    <div
                      key={q.id}
                      className={`p-5 rounded-xl neo:rounded-lg border neo:border-2 border-[#E6DEC8] neo:border-[#292D2B] text-left space-y-3 ${
                        isCorrect
                          ? 'bg-[#FAF7F0] neo:bg-[#FAF7F0]'
                          : 'bg-rose-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-[#013E37] neo:text-[#123D32]">
                            Pertanyaan #{idx + 1}
                          </span>
                          <h4 className="font-extrabold text-[#182C25] neo:text-[#292D2B] text-sm sm:text-base">{q.questionText}</h4>
                          {q.questionTextAr && (
                            <p className="font-amiri text-lg font-bold text-[#013E37] neo:text-[#123D32]" dir="rtl">
                              {q.questionTextAr}
                            </p>
                          )}
                        </div>

                        <span className={`nb-badge shrink-0 ${
                          isCorrect ? 'bg-[#013E37] text-white neo:bg-[#123D32] neo:text-[#D6AD52]' : 'bg-[#F04438] text-white'
                        }`}>
                          {isCorrect ? 'Benar (+ ' + q.points + ')' : 'Salah (0)'}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs sm:text-sm">
                        {q.options.map((opt, oIdx) => {
                          const isChosen = userAnswer === oIdx;
                          const isTarget = q.correctAnswerIndex === oIdx;

                          let optClass = 'bg-[#FFFDF7] border-[#E6DEC8] text-[#182C25] neo:bg-white neo:border-[#292D2B]/40 neo:text-[#292D2B]';
                          if (isTarget) {
                            optClass = 'bg-[#FFEFB3]/70 border-[#013E37] text-[#013E37] neo:bg-[#D6AD52]/25 neo:border-[#292D2B] neo:text-[#292D2B] font-extrabold';
                          } else if (isChosen && !isTarget) {
                            optClass = 'bg-[#F04438]/15 border-[#F04438] text-[#F04438] font-bold line-through';
                          }

                          return (
                            <div key={oIdx} className={`p-3 rounded-lg neo:rounded-md border neo:border-2 flex items-center justify-between ${optClass}`}>
                              <span>{opt}</span>
                              {isTarget && <CheckCircle2 className="w-4 h-4 text-[#013E37] neo:text-[#123D32] shrink-0" />}
                              {isChosen && !isTarget && <XCircle className="w-4 h-4 text-[#F04438] shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      {q.explanation && (
                        <div className="p-3 bg-[#FFFDF7] border border-[#E6DEC8] neo:bg-white neo:border-2 neo:border-[#292D2B] rounded-lg neo:rounded-md text-xs text-[#182C25] neo:text-[#292D2B]">
                          <strong className="text-[#013E37] neo:text-[#123D32]">Pembahasan:</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Examination Interface (Taking the quiz) */
        <div
          data-aos="fade-up"
          className="nb-card p-4 sm:p-6 space-y-5 bg-[#FFFDF7] text-[#182C25] border border-[#E6DEC8] shadow-[var(--dars-shadow)] neo:bg-[#FFF5E9] neo:text-[#0F3D3A] neo:border-2 neo:border-[#171717] neo:shadow-[5px_5px_0px_#171717]"
        >
          {/* Header info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717]">
            <div>
              <span className="text-[11px] text-[#0F3D3A] neo:text-[#0F3D3A] font-extrabold uppercase tracking-wider">
                {course.title}
              </span>
              <h2 className="dars-section-title font-extrabold text-[#013E37] neo:text-[#0F3D3A] font-serif-brand">
                {quiz.title}
              </h2>
            </div>

            <div className="nb-badge bg-[#FAF7F0] text-[#013E37] border-[#E6DEC8] neo:bg-[#FAF7F0] neo:text-[#292D2B]">
              <HelpCircle className="w-4 h-4 text-[#013E37] neo:text-[#123D32]" />
              <span>
                {questions.length > 0
                  ? `Pertanyaan ${currentQuestionIndex + 1} dari ${questions.length}`
                  : 'Belum Ada Soal'}
              </span>
            </div>
          </div>

          {/* Progress Bar of Questions */}
          <div className="w-full bg-[#FAF7F0] neo:bg-[#FAF7F0] h-2.5 rounded-full neo:rounded-sm border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] overflow-hidden">
            <div
              className="bg-[#013E37] neo:bg-[#D6AD52] h-full transition-all duration-300 ease-out"
              style={{ width: `${questions.length > 0 ? ((currentQuestionIndex + 1) / questions.length) * 100 : 0}%` }}
            />
          </div>

          {questions.length === 0 && (
            <div className="p-5 text-center rounded-xl neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#292D2B] bg-[#FAF7F0] neo:bg-[#FAF7F0] text-sm font-bold text-[#182C25] neo:text-[#292D2B]">
              Kuis ini belum memiliki daftar pertanyaan. Silakan tambahkan soal melalui Dashboard Admin.
            </div>
          )}

          {/* Active Question Box */}
          {currentQuestion && (
            <div key={currentQuestion.id} className="space-y-4 py-1">
              <div className="space-y-1.5">
                <span className="nb-badge bg-[#FFEFB3]/70 text-[#013E37] border-[#D6AD52]/60 neo:bg-[#123D32] neo:text-[#D6AD52]">
                  Bobot: {currentQuestion.points || 10} Poin
                </span>

                <h3 className="text-base sm:text-lg font-extrabold text-[#182C25] neo:text-[#292D2B] font-sans leading-snug pt-1">
                  {currentQuestion.questionText}
                </h3>

                {currentQuestion.questionTextAr && (
                  <p className="font-amiri text-xl font-bold text-[#013E37] neo:text-[#123D32] leading-relaxed mt-1.5" dir="rtl">
                    {currentQuestion.questionTextAr}
                  </p>
                )}
              </div>

              {/* Options */}
              <div className="space-y-2.5">
                {currentQuestion.options.map((option, optIdx) => {
                  const isSelected = answers[currentQuestion.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => handleSelectOption(currentQuestion.id, optIdx)}
                      className={`w-full text-left p-3 sm:p-3.5 rounded-xl neo:rounded-md border neo:border-2 text-xs sm:text-sm font-bold transition-all duration-150 flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFEFB3]/70 border-[#013E37] text-[#013E37] shadow-xs neo:bg-[#D6AD52] neo:border-[#292D2B] neo:text-[#123D32] neo:shadow-[3px_3px_0px_#292D2B] -translate-y-0.5'
                          : 'bg-[#FAF7F0] hover:bg-[#FFEFB3]/40 border-[#E6DEC8] text-[#182C25] neo:bg-[#FAF7F0] neo:hover:bg-[#D6AD52]/20 neo:border-[#292D2B] neo:text-[#292D2B]'
                      }`}
                    >
                      <span className="leading-snug">{option}</span>
                      <div className={`w-5 h-5 rounded-md neo:rounded-sm border neo:border-2 flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#013E37] border-[#013E37] text-white neo:bg-[#123D32] neo:border-[#292D2B] neo:text-[#D6AD52]'
                          : 'bg-white border-[#D9CEB4] neo:border-[#292D2B]'
                      }`}>
                        {isSelected && <span className="w-2.5 h-2.5 bg-white neo:bg-[#D6AD52] rounded-xs" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Question Navigation Buttons */}
          <div className="flex items-center justify-between pt-6 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#292D2B]">
            <button
              type="button"
              disabled={currentQuestionIndex === 0}
              onClick={() => setCurrentQuestionIndex(prev => prev - 1)}
              className="nb-btn nb-btn-secondary px-4 py-2.5 text-xs sm:text-sm disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            {currentQuestionIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentQuestionIndex(prev => prev + 1)}
                className="nb-btn nb-btn-primary px-5 py-2.5 text-xs sm:text-sm"
              >
                <span>Pertanyaan Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || Object.keys(answers).length === 0}
                onClick={calculateAndSaveScore}
                className="nb-btn nb-btn-gold px-6 py-2.5 text-xs sm:text-sm disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current/40 border-t-current rounded-full animate-spin" />
                    <span>Mengoreksi...</span>
                  </>
                ) : (
                  <span>Selesaikan & Kumpulkan Jawaban</span>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
