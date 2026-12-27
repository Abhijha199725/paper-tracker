import { useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import type { AppDataState } from '../../types';
import {
  computeAssessmentPct,
  computeSubjectMetrics,
  getDaysRemaining,
  getOverallCompletion,
  getPriorityChapters,
  getTodayStr,
  getWeeklyStudyHours,
} from '../../lib/plannerEngine';
import { downloadWeeklyReportPdf } from '../../lib/pdfReport';
import { MarkdownView } from '../MarkdownView';

interface ParentViewProps {
  data: AppDataState;
  onGenerateParentObservation: () => Promise<void>;
  loading: boolean;
}

export function ParentView({ data, onGenerateParentObservation, loading }: ParentViewProps) {
  const profile = data.profile!;
  const [error, setError] = useState<string | null>(null);

  const daysLeft = getDaysRemaining(profile.examStartDate);
  const overallCompletion = getOverallCompletion(data.chapters);
  const weeklyHours = getWeeklyStudyHours(data.tasks, data.journal);
  const metrics = useMemo(
    () => computeSubjectMetrics(profile, data.chapters, data.assessments),
    [profile, data.chapters, data.assessments],
  );
  const weakChapters = useMemo(
    () => getPriorityChapters(data.chapters, data.assessments, profile, 5),
    [data.chapters, data.assessments, profile],
  );

  const todayTasks = data.tasks.filter((t) => t.date === getTodayStr());
  const todayRate =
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

  const latestObs = data.recommendations
    .filter((r) => r.type === 'parent_observation')
    .sort((a, b) => (b.id > a.id ? 1 : -1))[0];

  const handleGenerate = async () => {
    setError(null);
    try {
      await onGenerateParentObservation();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Parent / Guardian Overview
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Constructive, transparent snapshot of {profile.name}&apos;s ICSE Class 10 preparation — no peer comparisons.
          </p>
        </div>
        <button
          onClick={() => downloadWeeklyReportPdf(data)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download Weekly PDF Report
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Syllabus Completed</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">{overallCompletion}%</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">{daysLeft} days to boards</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Weekly Study Hours</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">{weeklyHours} hrs</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">Target {profile.dailyStudyHours} hrs/day</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Today&apos;s Target Completion</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">{todayRate}%</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {todayTasks.filter((t) => t.completed).length} of {todayTasks.length} tasks done
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Assessment Average</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">
            {avgScore !== null ? `${avgScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {data.assessments.length} tests recorded
          </p>
        </div>
      </div>

      {/* AI Observations */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold">AI Academic Observations</h2>
            <p className="text-xs text-slate-500 mt-0.5">Balanced, supportive weekly commentary based on real records</p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Generating...' : latestObs ? 'Refresh Summary' : 'Generate Summary'}
          </button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        {latestObs ? (
          <MarkdownView content={latestObs.responseMarkdown} />
        ) : (
          <p className="text-sm text-slate-500">
            Click &ldquo;Generate Summary&rdquo; for a concise parent-friendly progress observation based solely on logged study hours, completion rates, and assessments.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">Subject-wise Progress</h2>
          <div className="space-y-4">
            {metrics.map((m) => (
              <div key={m.name}>
                <div className="flex items-baseline justify-between gap-2 text-sm mb-1">
                  <span className="font-medium text-slate-900 dark:text-slate-100">{m.name}</span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {m.completionPercent}% syllabus · {m.avgScore !== null ? `${m.avgScore}% avg score` : 'no tests yet'}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 dark:bg-blue-500"
                    style={{ width: `${m.completionPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">Chapters Needing Attention</h2>
          {weakChapters.length === 0 ? (
            <p className="text-sm text-slate-500">No priority gaps recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {weakChapters.map(({ chapter, priority, reason }) => (
                <li key={chapter.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {chapter.subjectName} — {chapter.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {priority} priority · {reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
