import { useCallback, useEffect, useState } from 'react';
import { addDays, format } from 'date-fns';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Compass,
  FileText,
  Home,
  Menu,
  MessageSquare,
  Moon,
  NotebookPen,
  Settings,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  addLocalAssessment,
  addLocalChapter,
  addLocalDocument,
  addLocalJournalEntry,
  addLocalRecommendation,
  clearLocalData,
  completeLocalPracticeTest,
  createLocalPracticeTest,
  deleteLocalAssessment,
  deleteLocalChapter,
  deleteLocalConversation,
  deleteLocalDocument,
  deleteLocalJournalEntry,
  loadLocalData,
  replaceLocalTasks,
  saveLocalConversation,
  saveLocalDarkMode,
  saveLocalProfile,
  seedLocalSubjectsAndSyllabus,
  updateLocalChapter,
  updateLocalDocumentScore,
  updateLocalTask,
} from './lib/localStore';
import {
  computeAssessmentPct,
  computeSubjectMetrics,
  generateAdaptiveSchedule,
  getDaysRemaining,
  getOverallCompletion,
  getPriorityChapters,
  getTodayStr,
  getWeeklyStudyHours,
} from './lib/plannerEngine';
import {
  sanitizeId,
  type AppDataState,
  type AssessmentDoc,
  type ChatConversationDoc,
  type DailyTaskDoc,
  type DifficultyLevel,
  type JournalEntryDoc,
  type NavSection,
  type PracticeTestDoc,
  type StudentProfile,
  type SyllabusChapterDoc,
  type TestFeedbackItem,
  type UploadedDocumentDoc,
} from './types';
import { OnboardingForm } from './components/OnboardingForm';
import { HomeView } from './components/views/HomeView';
import { SyllabusView } from './components/views/SyllabusView';
import { PlannerView } from './components/views/PlannerView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { MentorView } from './components/views/MentorView';
import { ChatbotView } from './components/views/ChatbotView';
import { TestsView } from './components/views/TestsView';
import { PyqView } from './components/views/PyqView';
import { JournalView } from './components/views/JournalView';
import { ParentView } from './components/views/ParentView';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'syllabus', label: 'My Syllabus', icon: BookOpen },
  { id: 'planner', label: 'Study Planner', icon: CalendarDays },
  { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { id: 'mentor', label: 'AI Mentor', icon: Compass },
  { id: 'chatbot', label: 'Ask StudyPilot', icon: MessageSquare },
  { id: 'tests', label: 'Practice Tests', icon: ClipboardList },
  { id: 'pyq', label: 'Previous Year Papers', icon: FileText },
  { id: 'journal', label: 'Study Journal', icon: NotebookPen },
  { id: 'parent', label: 'Parent Dashboard', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [data, setData] = useState<AppDataState>(() => loadLocalData());
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = loadLocalData();
      if (saved.profile?.darkMode !== undefined) return saved.profile.darkMode;
      return localStorage.getItem('studypilot_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState<string | null>(null);
  const [parentLoading, setParentLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('studypilot_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const handleToggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    saveLocalDarkMode(next);
  };

  // Profile Save (Onboarding & Settings)
  const handleSaveProfile = async (
    profileData: Omit<StudentProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
    seedNewSubjects: boolean,
  ) => {
    const isCreate = !data.profile;
    let nextState = saveLocalProfile({ ...profileData, darkMode });
    if (seedNewSubjects) {
      nextState = seedLocalSubjectsAndSyllabus(profileData.selectedSubjects, profileData.examYear);
    }
    if (isCreate && nextState.profile && nextState.chapters.length > 0 && nextState.tasks.length === 0) {
      const plan = generateAdaptiveSchedule(nextState.profile, nextState.chapters, nextState.assessments, 7);
      nextState = replaceLocalTasks([], plan);
      setData(nextState);
      setActiveNav('home');
      showToast('Profile saved and initial 7-day timetable generated.');
    } else {
      setData(nextState);
      if (isCreate) setActiveNav('home');
      showToast('Profile updated. Regenerate your study plan if hours or exam date changed.');
    }
  };

  // Syllabus handlers
  const handleAddChapter = async (
    ch: Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    setData(addLocalChapter(ch));
    showToast(`Added "${ch.name}" to ${ch.subjectName}.`);
  };

  const handleUpdateChapter = async (
    chapterId: string,
    patch: Partial<Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'subjectId' | 'subjectName' | 'createdAt' | 'updatedAt'>>,
  ) => {
    setData(updateLocalChapter(chapterId, patch));
  };

  const handleDeleteChapter = async (chapterId: string) => {
    setData(deleteLocalChapter(chapterId));
    showToast('Chapter removed.');
  };

  const handleSaveExtractedSyllabus = async (
    subjectName: string,
    fileName: string,
    summary: string,
    chapters: Array<{ name: string; topics: string[]; difficulty: DifficultyLevel }>,
  ) => {
    const subId = sanitizeId(subjectName);
    addLocalDocument({
      title: `${subjectName} Syllabus`,
      category: 'syllabus',
      subjectName,
      year: data.profile?.examYear || new Date().getFullYear(),
      fileName,
      extractedSummary: summary || `Extracted ${chapters.length} chapters from ${fileName}.`,
      extractedChaptersCount: chapters.length,
    });
    let next = loadLocalData();
    for (const ch of chapters.slice(0, 35)) {
      next = addLocalChapter({
        subjectId: subId,
        subjectName,
        name: ch.name,
        topics: ch.topics || [],
        completionPercent: 0,
        status: 'Not Started',
        confidence: 3,
        questionsPractised: 0,
        difficulty: ch.difficulty || 'Medium',
        personalNotes: `Extracted from ${fileName}`,
        sourceType: 'uploaded',
      });
    }
    setData(next);
  };

  // Planner handlers
  const handleGenerateSchedule = async (days: number) => {
    if (!data.profile) return;
    const todayStr = getTodayStr();
    const oldUpcomingIds = data.tasks
      .filter((t) => t.date >= todayStr && !t.completed)
      .map((t) => t.id);
    const nextPlan = generateAdaptiveSchedule(data.profile, data.chapters, data.assessments, days);
    setData(replaceLocalTasks(oldUpcomingIds, nextPlan));
  };

  const handleToggleTask = async (task: DailyTaskDoc) => {
    setData(updateLocalTask(task.id, { completed: !task.completed, skipped: false }));
  };

  const handleSkipTask = async (task: DailyTaskDoc) => {
    setData(updateLocalTask(task.id, { skipped: true, completed: false }));
    showToast('Task marked skipped. Use "Reschedule Missed" to rebalance upcoming days.');
  };

  const handleRescheduleMissed = async (): Promise<number> => {
    if (!data.profile) return 0;
    const todayStr = getTodayStr();
    const missed = data.tasks.filter((t) => t.skipped || (!t.completed && t.date < todayStr));
    if (missed.length === 0) return 0;

    const holidays = new Set((data.profile.weeklyHolidays || []).map((h) => h.toLowerCase()));
    const dayBudgetMins = Math.max(60, Math.round((data.profile.dailyStudyHours || 3) * 60));
    const dayLoad = new Map<string, number>();
    for (const t of data.tasks) {
      if (!t.skipped && !t.completed && t.date >= todayStr) {
        dayLoad.set(t.date, (dayLoad.get(t.date) || 0) + t.durationMinutes);
      }
    }

    let moved = 0;
    let latest = data;
    for (const task of missed) {
      let assignedDate = format(addDays(new Date(), 1), 'yyyy-MM-dd');
      for (let d = 1; d <= 14; d++) {
        const candidate = addDays(new Date(), d);
        const dayName = format(candidate, 'EEEE').toLowerCase();
        if (holidays.has(dayName)) continue;
        const cStr = format(candidate, 'yyyy-MM-dd');
        const currentLoad = dayLoad.get(cStr) || 0;
        if (currentLoad + task.durationMinutes <= dayBudgetMins + 30) {
          assignedDate = cStr;
          dayLoad.set(cStr, currentLoad + task.durationMinutes);
          break;
        }
      }
      latest = updateLocalTask(task.id, {
        date: assignedDate,
        skipped: false,
        rescheduledFromDate: task.rescheduledFromDate || task.date,
      });
      moved++;
    }
    setData(latest);
    return moved;
  };

  // Assessment handlers
  const handleAddAssessment = async (
    payload: Omit<AssessmentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    setData(addLocalAssessment(payload));
    showToast(`Recorded ${payload.title}.`);
  };

  const handleDeleteAssessment = async (id: string) => {
    setData(deleteLocalAssessment(id));
  };

  // Journal handlers
  const handleAddJournal = async (
    payload: Omit<JournalEntryDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    setData(addLocalJournalEntry(payload));
    showToast('Journal entry saved.');
  };

  const handleDeleteJournal = async (id: string) => {
    setData(deleteLocalJournalEntry(id));
  };

  // Chatbot handlers
  const handleSaveConversation = async (
    convId: string | null,
    payload: Omit<ChatConversationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> => {
    const res = saveLocalConversation(convId, payload);
    setData(res.state);
    return res.id;
  };

  const handleDeleteConversation = async (id: string) => {
    setData(deleteLocalConversation(id));
  };

  // PYQ / Documents handlers
  const handleAddDocument = async (
    payload: Omit<UploadedDocumentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    setData(addLocalDocument(payload));
    showToast('Document analyzed and saved.');
  };

  const handleUpdateDocScore = async (
    docId: string,
    attempted: boolean,
    scoreObtained: number,
    maxScore: number,
  ) => {
    setData(updateLocalDocumentScore(docId, attempted, scoreObtained, maxScore));
  };

  const handleDeleteDocument = async (id: string) => {
    setData(deleteLocalDocument(id));
  };

  // Practice Test handlers
  const handleCreateTest = async (
    payload: Omit<PracticeTestDoc, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> => {
    const res = createLocalPracticeTest(payload);
    setData(res.state);
    return res.id;
  };

  const handleCompleteTest = async (
    test: PracticeTestDoc,
    result: {
      marksObtained: number;
      evaluationSummary: string;
      studentAnswers: Record<string, string>;
      feedbackItems: TestFeedbackItem[];
      needsRevision: boolean;
    },
  ) => {
    completeLocalPracticeTest(test.id, {
      marksObtained: result.marksObtained,
      evaluationSummary: result.evaluationSummary,
      studentAnswers: result.studentAnswers,
      feedbackItems: result.feedbackItems,
    });

    const correctCount = result.feedbackItems.filter((f) => f.isCorrect).length;
    const incorrectCount = result.feedbackItems.length - correctCount;
    let next = addLocalAssessment({
      subjectName: test.subjectName,
      chapterName: test.chapterName,
      title: `${test.chapterName} (${test.testType.slice(0, 20)})`,
      examType: 'Practice Test',
      examDate: getTodayStr(),
      maxMarks: test.maxMarks,
      marksObtained: result.marksObtained,
      timeTakenMinutes: test.timeLimitMinutes,
      questionsAttempted: test.questions.length,
      questionsCorrect: correctCount,
      questionsIncorrect: incorrectCount,
      questionsUnanswered: 0,
      isAiEvaluated: true,
    });

    const matchedCh = next.chapters.find(
      (c) => c.subjectName === test.subjectName && c.name === test.chapterName,
    );
    if (matchedCh) {
      const pct = Math.round((result.marksObtained / test.maxMarks) * 100);
      next = updateLocalChapter(matchedCh.id, {
        testScore: pct,
        questionsPractised: (matchedCh.questionsPractised || 0) + test.questions.length,
        accuracyPercent: Math.round((correctCount / Math.max(1, test.questions.length)) * 100),
        lastRevisionDate: getTodayStr(),
        ...(result.needsRevision ? { status: 'Revision Required' } : {}),
      });
    }

    setData(next);
    showToast('Practice test evaluated and analytics updated.');
  };

  // AI Academic Mentor handler
  const handleAskMentor = async (mode: 'brief' | 'question', question?: string) => {
    if (!data.profile) return;
    setMentorLoading(true);
    setMentorError(null);
    try {
      const metrics = computeSubjectMetrics(data.profile, data.chapters, data.assessments);
      const weakest = getPriorityChapters(data.chapters, data.assessments, data.profile, 8).map((p) => ({
        subject: p.chapter.subjectName,
        name: p.chapter.name,
        completionPercent: p.chapter.completionPercent,
        confidence: p.chapter.confidence,
        testScore: p.chapter.testScore ?? null,
        status: p.chapter.status,
      }));

      const resp = await fetch('/api/ai/mentor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          question,
          studentContext: {
            name: data.profile.name,
            examYear: data.profile.examYear,
            daysRemaining: getDaysRemaining(data.profile.examStartDate),
            dailyStudyHours: data.profile.dailyStudyHours,
            targetPercentage: data.profile.targetPercentage,
            overallCompletion: getOverallCompletion(data.chapters),
            strongSubjects: data.profile.strongSubjects || [],
            weakSubjects: data.profile.weakSubjects || [],
            subjectStats: metrics.map((m) => ({
              name: m.name,
              completionPercent: m.completionPercent,
              avgScore: m.avgScore,
              chaptersTotal: m.chaptersTotal,
              chaptersCompleted: m.chaptersCompleted,
              revisionPending: m.revisionPending,
            })),
            weakestChapters: weakest,
            recentAssessments: data.assessments.slice(0, 8).map((a) => ({
              title: a.title,
              subject: a.subjectName,
              percentage: computeAssessmentPct(a),
              date: a.examDate,
            })),
            recentJournal: data.journal.slice(0, 5).map((j) => ({
              date: j.date,
              studied: j.studied,
              difficult: j.difficult || '',
              hours: j.studyHours,
            })),
          },
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Mentor request failed');

      setData(
        addLocalRecommendation({
          type: mode === 'brief' ? 'mentor_brief' : 'mentor_qa',
          question: question || '',
          responseMarkdown: json.responseMarkdown,
          focusSubjects: metrics.slice(0, 3).map((m) => m.name),
        }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Mentor.';
      setMentorError(msg);
      showToast(msg);
    } finally {
      setMentorLoading(false);
    }
  };

  // Parent observation handler
  const handleGenerateParentObservation = async () => {
    if (!data.profile) return;
    setParentLoading(true);
    try {
      const metrics = computeSubjectMetrics(data.profile, data.chapters, data.assessments);
      const todayTasks = data.tasks.filter((t) => t.date === getTodayStr());
      const dailyCompletionRate =
        todayTasks.length > 0
          ? Math.round((todayTasks.filter((t) => t.completed).length / todayTasks.length) * 100)
          : 0;
      const avgScore =
        data.assessments.length > 0
          ? Math.round(
              data.assessments.reduce((s, a) => s + computeAssessmentPct(a), 0) /
                data.assessments.length,
            )
          : null;

      const resp = await fetch('/api/ai/parent-observation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: data.profile.name,
          daysRemaining: getDaysRemaining(data.profile.examStartDate),
          overallCompletion: getOverallCompletion(data.chapters),
          targetPercentage: data.profile.targetPercentage,
          weeklyHours: getWeeklyStudyHours(data.tasks, data.journal),
          dailyCompletionRate,
          avgAssessmentScore: avgScore,
          weakChaptersCount: data.chapters.filter((c) => c.status === 'Revision Required' || c.confidence <= 2).length,
          subjectStats: metrics.map((m) => ({
            name: m.name,
            completionPercent: m.completionPercent,
            avgScore: m.avgScore,
          })),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not generate observation');

      setData(
        addLocalRecommendation({
          type: 'parent_observation',
          responseMarkdown: json.observation,
          focusSubjects: metrics.slice(0, 3).map((m) => m.name),
        }),
      );
    } finally {
      setParentLoading(false);
    }
  };

  const handleResetWorkspace = () => {
    setData(clearLocalData());
    setConfirmReset(false);
    setActiveNav('home');
    showToast('Local study data cleared.');
  };

  // First visit: go straight to onboarding (no login screen!)
  if (!data.profile || !data.profile.onboardingComplete) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <header className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            StudyPilot AI
          </span>
          <button
            onClick={handleToggleDarkMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Light mode' : 'Dark mode'}
          </button>
        </header>
        <OnboardingForm
          mode="onboarding"
          existingProfile={data.profile}
          darkMode={darkMode}
          onSave={handleSaveProfile}
        />
      </div>
    );
  }

  const daysLeft = getDaysRemaining(data.profile.examStartDate);
  const activeMeta = NAV_ITEMS.find((n) => n.id === activeNav)!;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            StudyPilot AI
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            ICSE Class 10 · {daysLeft} days left
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                onClick={() => setActiveNav(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={handleToggleDarkMode}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <span className="font-display text-lg font-bold">StudyPilot AI</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 cursor-pointer" aria-label="Close menu">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveNav(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                    activeNav === id
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={handleToggleDarkMode}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {darkMode ? 'Light mode' : 'Dark mode'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
              Workspace /
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {activeMeta.label}
            </span>
          </div>

          <button
            onClick={() => setActiveNav('chatbot')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Ask Doubt
          </button>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeNav === 'home' && (
            <HomeView
              data={data}
              onNavigate={setActiveNav}
              onToggleTask={handleToggleTask}
              onGenerateQuickMentorBrief={() => handleAskMentor('brief')}
              mentorLoading={mentorLoading}
            />
          )}

          {activeNav === 'syllabus' && (
            <SyllabusView
              data={data}
              onAddChapter={handleAddChapter}
              onUpdateChapter={handleUpdateChapter}
              onDeleteChapter={handleDeleteChapter}
              onSaveExtractedSyllabus={handleSaveExtractedSyllabus}
            />
          )}

          {activeNav === 'planner' && (
            <PlannerView
              data={data}
              onGenerateSchedule={handleGenerateSchedule}
              onToggleTask={handleToggleTask}
              onSkipTask={handleSkipTask}
              onRescheduleMissed={handleRescheduleMissed}
            />
          )}

          {activeNav === 'analytics' && (
            <AnalyticsView
              data={data}
              onAddAssessment={handleAddAssessment}
              onDeleteAssessment={handleDeleteAssessment}
            />
          )}

          {activeNav === 'mentor' && (
            <MentorView
              data={data}
              onAskMentor={handleAskMentor}
              loading={mentorLoading}
              error={mentorError}
            />
          )}

          {activeNav === 'chatbot' && (
            <ChatbotView
              data={data}
              onSaveConversation={handleSaveConversation}
              onDeleteConversation={handleDeleteConversation}
            />
          )}

          {activeNav === 'tests' && (
            <TestsView
              data={data}
              onCreateTest={handleCreateTest}
              onCompleteTest={handleCompleteTest}
            />
          )}

          {activeNav === 'pyq' && (
            <PyqView
              data={data}
              onAddDocument={handleAddDocument}
              onUpdateScore={handleUpdateDocScore}
              onDeleteDocument={handleDeleteDocument}
            />
          )}

          {activeNav === 'journal' && (
            <JournalView
              data={data}
              onAddEntry={handleAddJournal}
              onDeleteEntry={handleDeleteJournal}
            />
          )}

          {activeNav === 'parent' && (
            <ParentView
              data={data}
              onGenerateParentObservation={handleGenerateParentObservation}
              loading={parentLoading}
            />
          )}

          {activeNav === 'settings' && (
            <div className="space-y-6">
              <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Profile &amp; Settings
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  All progress is saved automatically in this browser with no login required.
                </p>
              </div>
              <OnboardingForm
                mode="settings"
                existingProfile={data.profile}
                darkMode={darkMode}
                onSave={handleSaveProfile}
              />

              <div className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Reset Study Data
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Clears your saved profile, chapters, tasks, assessments, journal, and chat threads from this browser.
                  </p>
                </div>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset Local Data
                  </button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleResetWorkspace}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
