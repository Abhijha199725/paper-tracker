import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { CORE_SUBJECT_NAMES, OPTIONAL_SUBJECT_NAMES } from '../lib/icseSyllabus';
import { getDaysRemaining } from '../lib/plannerEngine';
import type { StudentProfile } from '../types';

const TIMING_OPTIONS = ['Early Morning', 'Morning', 'Afternoon', 'Evening', 'Night'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface OnboardingFormProps {
  mode: 'onboarding' | 'settings';
  initialEmail?: string;
  initialName?: string;
  existingProfile?: StudentProfile | null;
  darkMode: boolean;
  onSave: (
    data: Omit<StudentProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
    seedNewSubjects: boolean,
  ) => Promise<void>;
}

export function OnboardingForm({
  mode,
  initialEmail = '',
  initialName = '',
  existingProfile,
  darkMode,
  onSave,
}: OnboardingFormProps) {
  const defaultExamDate = `${new Date().getFullYear() + 1}-02-18`;

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customSubject, setCustomSubject] = useState('');

  const [name, setName] = useState(existingProfile?.name || initialName || '');
  const [schoolName, setSchoolName] = useState(existingProfile?.schoolName || '');
  const [examYear, setExamYear] = useState(existingProfile?.examYear || new Date().getFullYear() + 1);
  const [examStartDate, setExamStartDate] = useState(existingProfile?.examStartDate || defaultExamDate);
  const [dailyStudyHours, setDailyStudyHours] = useState(existingProfile?.dailyStudyHours || 4);
  const [targetPercentage, setTargetPercentage] = useState(existingProfile?.targetPercentage || 90);
  const [currentPerformance, setCurrentPerformance] = useState(
    existingProfile?.currentPerformance || '75% – 85%',
  );
  const [preferredTimings, setPreferredTimings] = useState<string[]>(
    existingProfile?.preferredTimings || ['Morning', 'Evening', 'Night'],
  );
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    existingProfile?.selectedSubjects || [...CORE_SUBJECT_NAMES],
  );
  const [strongSubjects, setStrongSubjects] = useState<string[]>(
    existingProfile?.strongSubjects || [],
  );
  const [weakSubjects, setWeakSubjects] = useState<string[]>(
    existingProfile?.weakSubjects || [],
  );
  const [schoolSchedule, setSchoolSchedule] = useState(
    existingProfile?.schoolSchedule || 'Mon–Fri, 8:00 AM – 2:00 PM',
  );
  const [tuitionSchedule, setTuitionSchedule] = useState(
    existingProfile?.tuitionSchedule || '',
  );
  const [weeklyHolidays, setWeeklyHolidays] = useState<string[]>(
    existingProfile?.weeklyHolidays || [],
  );

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.includes(trimmed)) {
      setSelectedSubjects([...selectedSubjects, trimmed]);
    }
    setCustomSubject('');
  };

  const daysRemaining = getDaysRemaining(examStartDate);

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (selectedSubjects.length === 0) {
      setError('Please select at least one subject for your board examination.');
      return;
    }
    if (!examStartDate) {
      setError('Please choose your examination start date.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          email: existingProfile?.email || initialEmail,
          classLevel: 10,
          board: 'ICSE',
          examYear: Number(examYear) || new Date().getFullYear() + 1,
          examStartDate,
          schoolName: schoolName.trim(),
          dailyStudyHours: Math.max(0.5, Math.min(16, Number(dailyStudyHours) || 3)),
          preferredTimings: preferredTimings.length > 0 ? preferredTimings : ['Morning', 'Evening'],
          currentPerformance: currentPerformance.trim(),
          strongSubjects: strongSubjects.filter((s) => selectedSubjects.includes(s)),
          weakSubjects: weakSubjects.filter((s) => selectedSubjects.includes(s)),
          selectedSubjects,
          targetPercentage: Math.max(35, Math.min(100, Number(targetPercentage) || 90)),
          tuitionSchedule: tuitionSchedule.trim(),
          schoolSchedule: schoolSchedule.trim(),
          weeklyHolidays,
          onboardingComplete: true,
          darkMode,
        },
        true,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600';
  const labelClass = 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5';

  const isOnboarding = mode === 'onboarding';

  return (
    <div className={isOnboarding ? 'min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6' : ''}>
      <div className={isOnboarding ? 'max-w-3xl mx-auto' : 'max-w-4xl'}>
        {isOnboarding && (
          <div className="mb-8">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-2">
              StudyPilot AI · Step {step} of 3
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Set up your ICSE Class 10 profile
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Your exam date, available study hours, and selected subjects power your syllabus tracker and daily timetable. You can edit all details anytime in Settings.
            </p>
            <div className="mt-5 h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-200"
                style={{ width: `${(step / 3) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-8">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Section 1: Basic Profile & Exam Date */}
          {(!isOnboarding || step === 1) && (
            <section className="space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  01. Student & Examination Details
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Class 10 · ICSE Board · Countdown updates automatically
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass} htmlFor="sp-name">Student Name *</label>
                  <input
                    id="sp-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-school">School Name (optional)</label>
                  <input
                    id="sp-school"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="e.g., St. Xavier's High School"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Class & Board</label>
                  <input
                    type="text"
                    disabled
                    value="Class 10 · ICSE (CISCE)"
                    className={`${inputClass} opacity-75 cursor-not-allowed`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-year">Examination Year *</label>
                  <input
                    id="sp-year"
                    type="number"
                    min={2025}
                    max={2035}
                    value={examYear}
                    onChange={(e) => setExamYear(Number(e.target.value))}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-date">Exam Start Date *</label>
                  <input
                    id="sp-date"
                    type="date"
                    value={examStartDate}
                    onChange={(e) => setExamStartDate(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    {daysRemaining} days remaining until board exams
                  </p>
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-target">Target Percentage (%) *</label>
                  <input
                    id="sp-target"
                    type="number"
                    min={35}
                    max={100}
                    value={targetPercentage}
                    onChange={(e) => setTargetPercentage(Number(e.target.value))}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-perf">Current Academic Performance</label>
                  <select
                    id="sp-perf"
                    value={currentPerformance}
                    onChange={(e) => setCurrentPerformance(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Below 60%">Below 60%</option>
                    <option value="60% – 74%">60% – 74%</option>
                    <option value="75% – 85%">75% – 85%</option>
                    <option value="86% – 92%">86% – 92%</option>
                    <option value="93% and above">93% and above</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* Section 2: Subjects */}
          {(!isOnboarding || step === 2) && (
            <section className="space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  02. Board Subjects & Self-Assessment
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select subjects for your examination and mark current strengths and weak areas.
                </p>
              </div>

              <div>
                <p className={labelClass}>Core ICSE Subjects</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {CORE_SUBJECT_NAMES.map((sub) => {
                    const active = selectedSubjects.includes(sub);
                    return (
                      <button
                        type="button"
                        key={sub}
                        onClick={() => toggleItem(selectedSubjects, setSelectedSubjects, sub)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{sub}</span>
                        {active && <Check className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className={labelClass}>Optional / Additional Subjects</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {OPTIONAL_SUBJECT_NAMES.map((sub) => {
                    const active = selectedSubjects.includes(sub);
                    return (
                      <button
                        type="button"
                        key={sub}
                        onClick={() => toggleItem(selectedSubjects, setSelectedSubjects, sub)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{sub}</span>
                        {active && <Check className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCustomSubject())}
                  placeholder="Add another ICSE-approved subject (e.g., Hindi, Art, French)"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleAddCustomSubject}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              {selectedSubjects.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div>
                    <p className={labelClass}>Strong Subjects</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSubjects.map((sub) => {
                        const active = strongSubjects.includes(sub);
                        return (
                          <button
                            type="button"
                            key={`str-${sub}`}
                            onClick={() => {
                              toggleItem(strongSubjects, setStrongSubjects, sub);
                              if (!active) setWeakSubjects(weakSubjects.filter((x) => x !== sub));
                            }}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className={labelClass}>Weak Subjects (Need Extra Focus)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSubjects.map((sub) => {
                        const active = weakSubjects.includes(sub);
                        return (
                          <button
                            type="button"
                            key={`wk-${sub}`}
                            onClick={() => {
                              toggleItem(weakSubjects, setWeakSubjects, sub);
                              if (!active) setStrongSubjects(strongSubjects.filter((x) => x !== sub));
                            }}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              active
                                ? 'bg-amber-50 border-amber-500 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Section 3: Daily Routine & Study Hours */}
          {(!isOnboarding || step === 3) && (
            <section className="space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  03. Schedule & Daily Availability
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Realistic daily study limits help prevent burnout and protect revision time.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass} htmlFor="sp-hours">Daily Available Study Hours *</label>
                  <input
                    id="sp-hours"
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={14}
                    value={dailyStudyHours}
                    onChange={(e) => setDailyStudyHours(Number(e.target.value))}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sp-school-sched">School Schedule</label>
                  <input
                    id="sp-school-sched"
                    type="text"
                    value={schoolSchedule}
                    onChange={(e) => setSchoolSchedule(e.target.value)}
                    placeholder="e.g., Mon–Fri, 8:00 AM – 2:00 PM"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="sp-tuition">Tuition / Coaching Schedule</label>
                  <input
                    id="sp-tuition"
                    type="text"
                    value={tuitionSchedule}
                    onChange={(e) => setTuitionSchedule(e.target.value)}
                    placeholder="e.g., Maths & Physics Tue/Thu/Sat 4:30 PM – 6:30 PM"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <p className={labelClass}>Preferred Study Timings</p>
                <div className="flex flex-wrap gap-2">
                  {TIMING_OPTIONS.map((t) => {
                    const active = preferredTimings.includes(t);
                    return (
                      <button
                        type="button"
                        key={t}
                        onClick={() => toggleItem(preferredTimings, setPreferredTimings, t)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className={labelClass}>Weekly Holidays / Unavailable Study Days</p>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => {
                    const active = weeklyHolidays.includes(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => toggleItem(weeklyHolidays, setWeeklyHolidays, day)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            {isOnboarding && step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <span />
            )}

            {isOnboarding && step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !name.trim()) {
                    setError('Please enter your name to continue.');
                    return;
                  }
                  if (step === 2 && selectedSubjects.length === 0) {
                    setError('Select at least one subject to continue.');
                    return;
                  }
                  setError(null);
                  setStep(step + 1);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer"
              >
                Continue
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-60 cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : isOnboarding
                    ? 'Save Profile & Open Dashboard'
                    : 'Save Profile Changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
