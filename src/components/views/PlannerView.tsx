import { useMemo, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { CalendarDays, CheckCircle2, Circle, RotateCcw, Sparkles, SkipForward } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppDataState, DailyTaskDoc } from '../../types';
import {
  determineStudyPhase,
  getDaysRemaining,
  getOverallCompletion,
  getRevisionReminders,
  getTodayStr,
} from '../../lib/plannerEngine';

interface PlannerViewProps {
  data: AppDataState;
  onGenerateSchedule: (days: number) => Promise<void>;
  onToggleTask: (task: DailyTaskDoc) => Promise<void>;
  onSkipTask: (task: DailyTaskDoc) => Promise<void>;
  onRescheduleMissed: () => Promise<number>;
}

export function PlannerView({
  data,
  onGenerateSchedule,
  onToggleTask,
  onSkipTask,
  onRescheduleMissed,
}: PlannerViewProps) {
  const profile = data.profile!;
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [generating, setGenerating] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const daysRemaining = getDaysRemaining(profile.examStartDate);
  const overallCompletion = getOverallCompletion(data.chapters);
  const phase = determineStudyPhase(daysRemaining, overallCompletion);
  const reminders = useMemo(() => getRevisionReminders(data.chapters), [data.chapters]);

  const dateTabs = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(new Date(), i);
      return {
        str: format(d, 'yyyy-MM-dd'),
        label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : format(d, 'EEE d'),
      };
    });
  }, []);

  const dayTasks = useMemo(
    () => data.tasks.filter((t) => t.date === selectedDate),
    [data.tasks, selectedDate],
  );

  const missedTasks = useMemo(
    () => data.tasks.filter((t) => t.skipped || (!t.completed && t.date < todayStr)),
    [data.tasks, todayStr],
  );

  const dayCompleted = dayTasks.filter((t) => t.completed).length;
  const dayTotalMins = dayTasks.reduce((s, t) => s + t.durationMinutes, 0);
  const dayAchievement = dayTasks.length > 0 ? Math.round((dayCompleted / dayTasks.length) * 100) : 0;

  const subjectDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of dayTasks) {
      map.set(t.subjectName, (map.get(t.subjectName) || 0) + t.durationMinutes);
    }
    return Array.from(map.entries()).map(([subject, minutes]) => ({
      subject: subject.length > 14 ? `${subject.slice(0, 12)}…` : subject,
      minutes,
    }));
  }, [dayTasks]);

  const handleGenerate = async (days: number) => {
    setGenerating(true);
    setFeedback(null);
    try {
      await onGenerateSchedule(days);
      setFeedback(`Generated a balanced ${days}-day study plan based on your ${daysRemaining} days remaining, weak areas, and ${profile.dailyStudyHours} hrs/day limit.`);
    } finally {
      setGenerating(false);
    }
  };

  const handleReschedule = async () => {
    setRescheduling(true);
    setFeedback(null);
    try {
      const moved = await onRescheduleMissed();
      setFeedback(
        moved > 0
          ? `Rescheduled ${moved} missed/skipped session(s) cleanly across upcoming available days without overloading tomorrow.`
          : 'No missed or skipped sessions found to reschedule.',
      );
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Adaptive Study Planner
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Priority-weighted timetable balancing syllabus gaps, low test scores, revision intervals, and daily hours.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {missedTasks.length > 0 && (
            <button
              onClick={handleReschedule}
              disabled={rescheduling}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {rescheduling ? 'Rescheduling...' : `Reschedule Missed (${missedTasks.length})`}
            </button>
          )}
          <button
            onClick={() => handleGenerate(7)}
            disabled={generating || data.chapters.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            {generating ? 'Generating...' : data.tasks.length > 0 ? 'Regenerate 7-Day Plan' : 'Generate 7-Day Plan'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-900 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* Phase Overview Banner with editorial cover visual */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Active Preparation Phase · {daysRemaining} Days Remaining
          </p>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1">
            {phase.name}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
            {phase.description} Daily budget: <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">{profile.dailyStudyHours} hrs</span> · Weekly rest days:{' '}
            {profile.weeklyHolidays && profile.weeklyHolidays.length > 0
              ? profile.weeklyHolidays.join(', ')
              : 'None selected'}
            .
          </p>
        </div>
        <div className="lg:col-span-4 relative min-h-[140px] bg-slate-200 dark:bg-slate-800">
          <img
            src="/src/assets/images/study_planner_cover_1798355125427.jpg"
            alt="Grid notebook, pencil, compass and protractor on slate desk"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Day Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {dateTabs.map((d) => (
          <button
            key={d.str}
            onClick={() => setSelectedDate(d.str)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDate === d.str
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Timetable Table */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Timetable for {format(parseISO(selectedDate), 'EEEE, d MMM')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {dayCompleted}/{dayTasks.length} completed · {dayAchievement}% achievement · {dayTotalMins} min planned
              </p>
            </div>
          </div>

          {dayTasks.length === 0 ? (
            <div className="p-10 text-center">
              <Sparkles className="w-6 h-6 mx-auto text-slate-400 mb-2" />
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                No study sessions planned for this day (it may be a rest day or not generated yet).
              </p>
              <button
                onClick={() => handleGenerate(7)}
                disabled={generating || data.chapters.length === 0}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer disabled:opacity-60"
              >
                Generate 7-Day Timetable
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 w-10">Done</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3">Subject</th>
                    <th className="py-3 px-3">Chapter & Activity</th>
                    <th className="py-3 px-3 text-right">Duration</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dayTasks.map((task) => (
                    <tr key={task.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <button
                          onClick={() => onToggleTask(task)}
                          aria-label={`Mark ${task.chapterName} complete`}
                          className="cursor-pointer mt-0.5"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 hover:text-blue-600" />
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 align-top text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {task.slot}
                      </td>
                      <td className="py-3.5 px-3 align-top font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {task.subjectName}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {task.priority} priority
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-top">
                        <p className={task.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}>
                          {task.chapterName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {task.activity}
                          {task.rescheduledFromDate ? ` · Rescheduled from ${task.rescheduledFromDate}` : ''}
                        </p>
                        {task.rationale && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {task.rationale}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 align-top text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {task.durationMinutes} min
                      </td>
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        {!task.completed && !task.skipped && (
                          <button
                            onClick={() => onSkipTask(task)}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            Skip
                          </button>
                        )}
                        {task.skipped && (
                          <span className="text-xs text-amber-700 dark:text-amber-400">Skipped</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Subject Time Distribution + Revision Reminders */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Subject Time Distribution
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Minutes allocated on {format(parseISO(selectedDate), 'd MMM')}
            </p>
            {subjectDistribution.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No sessions for this date.</p>
            ) : (
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectDistribution} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="subject"
                      width={90}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val) => [`${val} min`, 'Allocated']}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="minutes" fill="#1d4ed8" radius={[0, 4, 4, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Revision Reminders
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Based on last revision date, confidence, and test scores
            </p>
            {reminders.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                All studied chapters look up to date. Mark a chapter as &ldquo;Revision Required&rdquo; or record test scores to see smart reminders here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {reminders.slice(0, 6).map((rem) => (
                  <li key={rem.chapter.id} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {rem.chapter.name}
                      </span>
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                        {rem.urgency}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {rem.chapter.subjectName} · {rem.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
