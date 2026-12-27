import { ArrowRight, CheckCircle2, Circle, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import type { AppDataState, DailyTaskDoc, NavSection } from '../../types';
import {
  computeAssessmentPct,
  determineStudyPhase,
  getDaysRemaining,
  getOverallCompletion,
  getPriorityChapters,
  getTodayStr,
  getWeeklyStudyHours,
} from '../../lib/plannerEngine';
import { MarkdownView } from '../MarkdownView';

interface HomeViewProps {
  data: AppDataState;
  onNavigate: (section: NavSection) => void;
  onToggleTask: (task: DailyTaskDoc) => Promise<void>;
  onGenerateQuickMentorBrief: () => Promise<void>;
  mentorLoading: boolean;
}

export function HomeView({
  data,
  onNavigate,
  onToggleTask,
  onGenerateQuickMentorBrief,
  mentorLoading,
}: HomeViewProps) {
  const profile = data.profile!;
  const todayStr = getTodayStr();
  const daysRemaining = getDaysRemaining(profile.examStartDate);
  const overallCompletion = getOverallCompletion(data.chapters);
  const weeklyHours = getWeeklyStudyHours(data.tasks, data.journal);
  const phase = determineStudyPhase(daysRemaining, overallCompletion);

  const todayTasks = data.tasks.filter((t) => t.date === todayStr);
  const completedToday = todayTasks.filter((t) => t.completed).length;
  const todayProgressPct =
    todayTasks.length > 0 ? Math.round((completedToday / todayTasks.length) * 100) : 0;

  const avgPerformance =
    data.assessments.length > 0
      ? Math.round(
          data.assessments.reduce((sum, a) => sum + computeAssessmentPct(a), 0) /
            data.assessments.length,
        )
      : null;

  const priorityChapters = getPriorityChapters(data.chapters, data.assessments, profile, 3);
  const upcomingTests = data.assessments.slice(0, 4);
  const latestBrief = data.recommendations
    .filter((r) => r.type === 'mentor_brief')
    .sort((a, b) => (b.id > a.id ? 1 : -1))[0];

  const completedChaptersCount = data.chapters.filter(
    (c) => c.status === 'Completed' || c.status === 'Mastered',
  ).length;

  return (
    <div className="space-y-8">
      {/* Editorial Greeting */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {format(new Date(), 'EEEE, d MMMM yyyy')} · ICSE Class 10 ({profile.examYear})
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Welcome back, {profile.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Current phase: <span className="font-medium text-slate-900 dark:text-slate-200">{phase.name}</span> — {phase.description}
          </p>
        </div>
        <button
          onClick={() => onNavigate('planner')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open Study Planner
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Primary KPI Row (flat hairline depth, tabular numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Exam Countdown</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {daysRemaining} <span className="text-base font-medium text-slate-500">days</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Starts {profile.examStartDate}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Syllabus Completed</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {overallCompletion}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {completedChaptersCount} of {data.chapters.length} chapters done
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Weekly Study Hours</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {weeklyHours} <span className="text-base font-medium text-slate-500">hrs</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Target {profile.dailyStudyHours} hrs/day
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Performance</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {avgPerformance !== null ? `${avgPerformance}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {data.assessments.length > 0
              ? `${data.assessments.length} tests logged · Goal ${profile.targetPercentage}%`
              : `Goal ${profile.targetPercentage}% · Log your first test`}
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Today's Study Targets */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Today&apos;s Study Targets
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {completedToday} of {todayTasks.length} completed · {todayProgressPct}% daily progress
              </p>
            </div>
            <button
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View full schedule
            </button>
          </div>

          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-5">
            <div
              className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-200"
              style={{ width: `${todayProgressPct}%` }}
            />
          </div>

          {todayTasks.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                No study sessions are scheduled for today yet.
              </p>
              <button
                onClick={() => onNavigate('planner')}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Generate Adaptive Timetable
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {todayTasks.map((task) => (
                <li key={task.id} className="py-3.5 flex items-start justify-between gap-4">
                  <button
                    onClick={() => onToggleTask(task)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer group"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-5 h-5 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 mt-0.5 text-slate-300 dark:text-slate-600 group-hover:text-blue-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.subjectName} — {task.chapterName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {task.slot} · {task.activity} · {task.priority} priority
                      </p>
                    </div>
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pt-0.5">
                    {task.durationMinutes} min
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Three Priority Chapters */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Three Priority Chapters
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ranked by marks, completion, and confidence
              </p>
            </div>
            <button
              onClick={() => onNavigate('syllabus')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              My Syllabus
            </button>
          </div>

          {priorityChapters.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              Add chapters inside My Syllabus to unlock priority recommendations.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {priorityChapters.map(({ chapter, priority, reason }, idx) => (
                <div key={chapter.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      0{idx + 1}. {chapter.subjectName} · {priority} priority
                    </p>
                    <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {chapter.completionPercent}%
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {chapter.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {reason}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom 2-Column: AI Mentor Daily Recommendation + Recent Assessments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                AI Mentor Daily Recommendation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Grounded strictly in your recorded progress and test scores
              </p>
            </div>
            <button
              onClick={onGenerateQuickMentorBrief}
              disabled={mentorLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${mentorLoading ? 'animate-spin' : ''}`} />
              {mentorLoading ? 'Analyzing...' : latestBrief ? 'Refresh' : 'Generate Brief'}
            </button>
          </div>

          {latestBrief ? (
            <div className="max-h-72 overflow-y-auto pr-2">
              <MarkdownView content={latestBrief.responseMarkdown} />
            </div>
          ) : (
            <div className="py-6">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                Get a personalised daily study recommendation explaining which subject and chapter deserve focus today based on your real data.
              </p>
              <button
                onClick={() => onNavigate('mentor')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open AI Academic Mentor →
              </button>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Assessments
            </h2>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log / Analyze
            </button>
          </div>

          {upcomingTests.length === 0 ? (
            <div className="py-6">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                No assessments logged yet. Record school unit tests, class tests, or pre-boards to track trends.
              </p>
              <button
                onClick={() => onNavigate('tests')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Take a Practice Test →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingTests.map((a) => {
                const pct = computeAssessmentPct(a);
                return (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {a.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {a.subjectName} · {a.examType} · {a.examDate}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {pct}%
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500">
                        {a.marksObtained}/{a.maxMarks}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
