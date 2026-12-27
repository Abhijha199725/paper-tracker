import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppDataState, AssessmentDoc, ExamType } from '../../types';
import {
  computeAssessmentAccuracy,
  computeAssessmentPct,
  computeSubjectMetrics,
  getDailyHoursSeries,
  getIndicativeScoreRange,
  getTodayStr,
} from '../../lib/plannerEngine';
import { downloadWeeklyReportPdf } from '../../lib/pdfReport';

const EXAM_TYPES: ExamType[] = [
  'School Exam',
  'Unit Test',
  'Class Test',
  'Chapter Assessment',
  'Pre-Board',
  'Mock Exam',
  'Practice Test',
];

interface AnalyticsViewProps {
  data: AppDataState;
  onAddAssessment: (
    payload: Omit<AssessmentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onDeleteAssessment: (id: string) => Promise<void>;
}

export function AnalyticsView({
  data,
  onAddAssessment,
  onDeleteAssessment,
}: AnalyticsViewProps) {
  const subjects = data.profile?.selectedSubjects || [];
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [subjectName, setSubjectName] = useState(subjects[0] || 'Mathematics');
  const [chapterName, setChapterName] = useState('');
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('Unit Test');
  const [examDate, setExamDate] = useState(getTodayStr());
  const [maxMarks, setMaxMarks] = useState(80);
  const [marksObtained, setMarksObtained] = useState(64);
  const [timeTakenMinutes, setTimeTakenMinutes] = useState(90);
  const [questionsAttempted, setQuestionsAttempted] = useState(25);
  const [questionsCorrect, setQuestionsCorrect] = useState(20);
  const [questionsIncorrect, setQuestionsIncorrect] = useState(5);
  const [questionsUnanswered, setQuestionsUnanswered] = useState(0);

  const subjectMetrics = useMemo(
    () => computeSubjectMetrics(data.profile, data.chapters, data.assessments),
    [data.profile, data.chapters, data.assessments],
  );

  const dailyHoursSeries = useMemo(
    () => getDailyHoursSeries(data.tasks, data.journal),
    [data.tasks, data.journal],
  );

  const trendSeries = useMemo(() => {
    return [...data.assessments]
      .sort((a, b) => a.examDate.localeCompare(b.examDate))
      .map((a) => ({
        label: a.examDate.slice(5),
        title: a.title,
        percentage: computeAssessmentPct(a),
        accuracy: computeAssessmentAccuracy(a) ?? 0,
      }));
  }, [data.assessments]);

  const overallStats = useMemo(() => {
    if (data.assessments.length === 0) {
      return { avg: null, accuracy: null, efficiency: null };
    }
    const avg = Math.round(
      data.assessments.reduce((s, a) => s + computeAssessmentPct(a), 0) / data.assessments.length,
    );
    const accList = data.assessments
      .map(computeAssessmentAccuracy)
      .filter((v): v is number => v !== null);
    const accuracy =
      accList.length > 0
        ? Math.round(accList.reduce((s, v) => s + v, 0) / accList.length)
        : null;
    const totalAttempted = data.assessments.reduce((s, a) => s + a.questionsAttempted, 0);
    const totalTime = data.assessments.reduce((s, a) => s + a.timeTakenMinutes, 0);
    const efficiency =
      totalAttempted > 0 ? Number((totalTime / totalAttempted).toFixed(1)) : null;
    return { avg, accuracy, efficiency };
  }, [data.assessments]);

  const scoreRange = useMemo(
    () => getIndicativeScoreRange(data.assessments),
    [data.assessments],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAddAssessment({
        subjectName,
        chapterName: chapterName.trim(),
        title: title.trim(),
        examType,
        examDate,
        maxMarks: Math.max(1, Number(maxMarks) || 100),
        marksObtained: Math.max(0, Math.min(Number(maxMarks) || 100, Number(marksObtained) || 0)),
        timeTakenMinutes: Math.max(1, Number(timeTakenMinutes) || 30),
        questionsAttempted: Math.max(0, Number(questionsAttempted) || 0),
        questionsCorrect: Math.max(0, Number(questionsCorrect) || 0),
        questionsIncorrect: Math.max(0, Number(questionsIncorrect) || 0),
        questionsUnanswered: Math.max(0, Number(questionsUnanswered) || 0),
        isAiEvaluated: false,
      });
      setTitle('');
      setChapterName('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30';

  const chartPerfData = subjectMetrics
    .filter((m) => m.avgScore !== null || m.completionPercent > 0)
    .map((m) => ({
      name: m.name.length > 10 ? `${m.name.slice(0, 9)}…` : m.name,
      score: m.avgScore ?? 0,
      completion: m.completionPercent,
    }));

  const weakSubjects = subjectMetrics.filter((m) => m.isWeak);
  const strongSubjects = subjectMetrics.filter((m) => m.isStrong);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Performance Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            All metrics are calculated strictly from assessments and study sessions you have recorded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => downloadWeeklyReportPdf(data)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF Report
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Record Assessment
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold">Log Exam or Test Marks</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Subject *</label>
              <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className={inputCls}>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Test Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Unit Test 2"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Chapter / Topic</label>
              <input
                type="text"
                value={chapterName}
                onChange={(e) => setChapterName(e.target.value)}
                placeholder="e.g., Trigonometry"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Exam Type</label>
              <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)} className={inputCls}>
                {EXAM_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Date</label>
              <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Marks Obtained *</label>
              <input
                type="number"
                step={0.5}
                min={0}
                max={maxMarks}
                value={marksObtained}
                onChange={(e) => setMarksObtained(Number(e.target.value))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Maximum Marks *</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={maxMarks}
                onChange={(e) => setMaxMarks(Number(e.target.value))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Time Taken (min)</label>
              <input
                type="number"
                min={1}
                value={timeTakenMinutes}
                onChange={(e) => setTimeTakenMinutes(Number(e.target.value))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Qs Attempted</label>
              <input type="number" min={0} value={questionsAttempted} onChange={(e) => setQuestionsAttempted(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Qs Correct</label>
              <input type="number" min={0} value={questionsCorrect} onChange={(e) => setQuestionsCorrect(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Qs Incorrect</label>
              <input type="number" min={0} value={questionsIncorrect} onChange={(e) => setQuestionsIncorrect(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Qs Unanswered</label>
              <input type="number" min={0} value={questionsUnanswered} onChange={(e) => setQuestionsUnanswered(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white disabled:opacity-60 cursor-pointer">
              {saving ? 'Saving...' : 'Save Assessment'}
            </button>
          </div>
        </form>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Overall Average</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">
            {overallStats.avg !== null ? `${overallStats.avg}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">{data.assessments.length} assessments</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Question Accuracy</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">
            {overallStats.accuracy !== null ? `${overallStats.accuracy}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Correct / Attempted</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Pace Efficiency</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">
            {overallStats.efficiency !== null ? `${overallStats.efficiency} min/q` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Avg time per attempted question</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Indicative Range</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">
            {scoreRange ? `${scoreRange.low}–${scoreRange.high}%` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-tight">
            {scoreRange ? `Projection from ${scoreRange.sampleSize} tests (not guaranteed)` : 'Need 2+ tests to estimate'}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="font-display text-sm font-semibold mb-1">Subject Score vs Syllabus Completion</h3>
          <p className="text-xs text-slate-500 mb-4">Compare mastery against chapters completed (%)</p>
          {chartPerfData.length === 0 ? (
            <p className="text-xs text-slate-400 py-14 text-center">Record test marks or update chapter progress to populate this chart.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartPerfData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '8px', color: '#f8fafc', fontSize: '12px' }}
                  />
                  <Bar dataKey="completion" name="Completion %" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="score" name="Avg Score %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="font-display text-sm font-semibold mb-1">Marks & Accuracy Trend</h3>
          <p className="text-xs text-slate-500 mb-4">Progression across recorded assessments</p>
          {trendSeries.length === 0 ? (
            <p className="text-xs text-slate-400 py-14 text-center">Log your assessments to track improvement over time.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '8px', color: '#f8fafc', fontSize: '12px' }}
                  />
                  <Line type="monotone" dataKey="percentage" name="Score %" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="font-display text-sm font-semibold mb-1">Weekly Study Hours</h3>
          <p className="text-xs text-slate-500 mb-4">Logged from completed tasks & journal entries</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyHoursSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v) => [`${v} hrs`, 'Studied']}
                  contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '8px', color: '#f8fafc', fontSize: '12px' }}
                />
                <Bar dataKey="hours" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold mb-1">Strong vs Attention-Needed Subjects</h3>
            <p className="text-xs text-slate-500 mb-4">Combined from your profile and real test averages</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-2">Strong Subjects</p>
                {strongSubjects.length === 0 ? (
                  <p className="text-xs text-slate-500">None flagged yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {strongSubjects.map((s) => (
                      <li key={s.name} className="flex justify-between">
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono text-xs tabular-nums text-slate-500">
                          {s.avgScore !== null ? `${s.avgScore}%` : `${s.completionPercent}% done`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mb-2">Needs Extra Focus</p>
                {weakSubjects.length === 0 ? (
                  <p className="text-xs text-slate-500">No weak subjects flagged yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {weakSubjects.map((s) => (
                      <li key={s.name} className="flex justify-between">
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono text-xs tabular-nums text-slate-500">
                          {s.avgScore !== null ? `${s.avgScore}%` : `${s.completionPercent}% done`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
            Note: Indicative ranges are estimates based strictly on historical recorded scores and assume steady preparation. They are not guaranteed ICSE board results.
          </p>
        </section>
      </div>

      {/* Assessment Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold">Assessment History</h3>
        </div>
        {data.assessments.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No assessments recorded yet. Click &ldquo;Record Assessment&rdquo; above to log your first test.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Title & Type</th>
                  <th className="py-3 px-3 text-right">Marks</th>
                  <th className="py-3 px-3 text-right">Score</th>
                  <th className="py-3 px-3 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.assessments.map((a) => {
                  const pct = computeAssessmentPct(a);
                  const acc = computeAssessmentAccuracy(a);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">{a.examDate}</td>
                      <td className="py-3 px-3 font-medium whitespace-nowrap">{a.subjectName}</td>
                      <td className="py-3 px-3">
                        <span className="text-slate-900 dark:text-slate-100">{a.title}</span>
                        <span className="block text-xs text-slate-500">
                          {a.examType}
                          {a.chapterName ? ` · ${a.chapterName}` : ''}
                          {a.isAiEvaluated ? ' · AI-assisted evaluation' : ''}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{a.marksObtained}/{a.maxMarks}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums">{pct}%</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">{acc !== null ? `${acc}%` : '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onDeleteAssessment(a.id)}
                          aria-label={`Delete ${a.title}`}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
