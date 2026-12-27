import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Play } from 'lucide-react';
import type { AppDataState, PracticeTestDoc, TestFeedbackItem, TestQuestion } from '../../types';
import { getTodayStr } from '../../lib/plannerEngine';

const TEST_TYPES = [
  'Multiple Choice Questions (MCQ)',
  'Fill in the blanks',
  'Very short answers',
  'Short answers',
  'Long answers',
  'Numerical problems',
  'Application-based questions',
  'Case-based questions',
  'Mixed ICSE Practice Paper',
];

interface TestsViewProps {
  data: AppDataState;
  onCreateTest: (
    payload: Omit<PracticeTestDoc, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  onCompleteTest: (
    test: PracticeTestDoc,
    result: {
      marksObtained: number;
      evaluationSummary: string;
      studentAnswers: Record<string, string>;
      feedbackItems: TestFeedbackItem[];
      needsRevision: boolean;
    },
  ) => Promise<void>;
}

export function TestsView({ data, onCreateTest, onCompleteTest }: TestsViewProps) {
  const subjects = data.profile?.selectedSubjects || ['Mathematics'];
  const [subjectName, setSubjectName] = useState(subjects[0]);
  const subjectChapters = useMemo(
    () => data.chapters.filter((c) => c.subjectName === subjectName),
    [data.chapters, subjectName],
  );
  const [chapterName, setChapterName] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Medium');
  const [testType, setTestType] = useState(TEST_TYPES[0]);
  const [questionCount, setQuestionCount] = useState(5);
  const [maxMarks, setMaxMarks] = useState(10);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(20);

  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTest, setActiveTest] = useState<PracticeTestDoc | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    const chosenChapter = chapterName || subjectChapters[0]?.name || `Full ${subjectName} Revision`;
    const matchedCh = subjectChapters.find((c) => c.name === chosenChapter);
    const safeCount = Math.max(1, Math.min(15, Math.round(Number(questionCount) || 5)));
    const safeMarks = Math.max(safeCount, Math.min(200, Math.round(Number(maxMarks) || safeCount * 2)));
    const safeTime = Math.max(5, Math.min(180, Math.round(Number(timeLimitMinutes) || 20)));

    try {
      const resp = await fetch('/api/ai/generate-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName,
          chapterName: chosenChapter,
          difficulty,
          testType,
          questionCount: safeCount,
          maxMarks: safeMarks,
          timeLimitMinutes: safeTime,
          topics: matchedCh?.topics || [],
        }),
      });
      const rawText = await resp.text();
      let json: { questions?: TestQuestion[]; error?: string } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(resp.ok ? 'Received an unexpected server response.' : `Server error (${resp.status}). Please try again.`);
      }
      if (!resp.ok) throw new Error(json.error || 'Could not generate test');

      const questions: TestQuestion[] = (json.questions || []).map((q, idx) => ({
        id: q.id || `q${idx + 1}`,
        number: Number(q.number) || idx + 1,
        kind: q.kind === 'mcq' || q.kind === 'fill_blank' ? q.kind : 'subjective',
        questionText: String(q.questionText || ''),
        marks: Math.max(1, Number(q.marks) || 1),
        options: Array.isArray(q.options) ? q.options.map(String) : undefined,
        correctAnswer: q.correctAnswer ? String(q.correctAnswer) : undefined,
        modelAnswer: String(q.modelAnswer || ''),
        markingRubric: q.markingRubric ? String(q.markingRubric) : undefined,
        explanation: String(q.explanation || ''),
      }));

      if (questions.length === 0) {
        throw new Error('No questions were returned. Please try again.');
      }

      const computedTotalMarks = questions.reduce((s, q) => s + q.marks, 0);
      const newId = await onCreateTest({
        subjectName,
        chapterName: chosenChapter,
        difficulty,
        testType,
        timeLimitMinutes: safeTime,
        maxMarks: computedTotalMarks,
        questions,
      });

      setAnswers({});
      setActiveTest({
        id: newId,
        ownerId: data.profile?.ownerId || 'local-student',
        subjectName,
        chapterName: chosenChapter,
        difficulty,
        testType,
        timeLimitMinutes: safeTime,
        maxMarks: computedTotalMarks,
        questions,
        status: 'in_progress',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitTest = async () => {
    if (!activeTest || activeTest.status === 'completed') return;
    setEvaluating(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/evaluate-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: activeTest.subjectName,
          chapterName: activeTest.chapterName,
          questions: activeTest.questions,
          studentAnswers: answers,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Evaluation failed');

      await onCompleteTest(activeTest, {
        marksObtained: json.marksObtained,
        evaluationSummary: json.evaluationSummary,
        studentAnswers: answers,
        feedbackItems: json.feedbackItems,
        needsRevision: Boolean(json.needsRevision),
      });

      setActiveTest({
        ...activeTest,
        status: 'completed',
        marksObtained: json.marksObtained,
        evaluationSummary: json.evaluationSummary,
        studentAnswers: answers,
        feedbackItems: json.feedbackItems,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Practice Tests
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Generate AI-created chapter practice tests with objective auto-grading and AI-assisted rubric feedback. (Not official CISCE examiner scores.)
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Test Generator Card */}
      {!activeTest && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold">Generate a New Practice Test</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Subject</label>
              <select
                value={subjectName}
                onChange={(e) => {
                  setSubjectName(e.target.value);
                  setChapterName('');
                }}
                className={inputCls}
              >
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Chapter / Scope</label>
              <select value={chapterName} onChange={(e) => setChapterName(e.target.value)} className={inputCls}>
                <option value="">All / Full {subjectName} Revision</option>
                {subjectChapters.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Question Type</label>
              <select value={testType} onChange={(e) => setTestType(e.target.value)} className={inputCls}>
                {TEST_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Difficulty</label>
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Mixed')} className={inputCls}>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Questions (1–15)</label>
              <input type="number" min={1} max={15} value={questionCount} onChange={(e) => setQuestionCount(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Maximum Marks</label>
              <input type="number" min={1} max={100} value={maxMarks} onChange={(e) => setMaxMarks(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Time Limit (min)</label>
              <input type="number" min={5} max={180} value={timeLimitMinutes} onChange={(e) => setTimeLimitMinutes(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
            </div>
            <div className="flex items-end">
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {generating ? 'Generating...' : 'Start Practice Test'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Active Test Attempt / Results */}
      {activeTest && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <p className="text-xs text-slate-500">
                AI-Generated Practice Test · {activeTest.difficulty} · {activeTest.timeLimitMinutes} min · {getTodayStr()}
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {activeTest.subjectName} — {activeTest.chapterName}
              </h2>
            </div>
            <button
              onClick={() => setActiveTest(null)}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Back to Generator
            </button>
          </div>

          {activeTest.status === 'completed' && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Evaluated Score: {activeTest.marksObtained} / {activeTest.maxMarks} (
                {Math.round(((activeTest.marksObtained || 0) / activeTest.maxMarks) * 100)}%)
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeTest.evaluationSummary}
              </p>
              <p className="text-[11px] text-slate-500">
                Recorded automatically to Performance Analytics as an AI-assisted evaluation.
              </p>
            </div>
          )}

          <div className="space-y-6">
            {activeTest.questions.map((q) => {
              const fb = activeTest.feedbackItems?.find((f) => f.questionId === q.id);
              const val = (activeTest.status === 'completed' ? activeTest.studentAnswers?.[q.id] : answers[q.id]) || '';

              return (
                <div key={q.id} className="pb-6 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0 space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Q{q.number}. {q.questionText}
                    </p>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                    </span>
                  </div>

                  {q.kind === 'mcq' && q.options && q.options.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={activeTest.status === 'completed'}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`p-3 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                            val === opt
                              ? 'border-blue-600 bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-200'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : q.kind === 'fill_blank' ? (
                    <input
                      type="text"
                      disabled={activeTest.status === 'completed'}
                      value={val}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Type the missing word or value..."
                      className={inputCls}
                    />
                  ) : (
                    <textarea
                      rows={4}
                      disabled={activeTest.status === 'completed'}
                      value={val}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Write your complete answer or step-by-step calculation..."
                      className={inputCls}
                    />
                  )}

                  {activeTest.status === 'completed' && fb && (
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                      <p className={`font-semibold ${fb.isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {fb.awardedMarks}/{fb.maxMarks} marks — {fb.feedback}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400">
                        <span className="font-medium text-slate-800 dark:text-slate-200">Model Answer:</span> {q.modelAnswer}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {activeTest.status === 'in_progress' && (
            <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={handleSubmitTest}
                disabled={evaluating}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                {evaluating ? 'Evaluating Answers...' : 'Submit & Evaluate Test'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Past Practice Tests */}
      {!activeTest && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold">Saved Practice Tests</h3>
          </div>
          {data.tests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No AI practice tests generated yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.tests.map((t) => (
                <li key={t.id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {t.subjectName} — {t.chapterName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.testType} · {t.difficulty} · {t.status === 'completed' ? 'Completed' : 'In Progress'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    {t.status === 'completed' && (
                      <span className="text-sm font-mono font-semibold tabular-nums">
                        {t.marksObtained}/{t.maxMarks}
                      </span>
                    )}
                    <button
                      onClick={() => {
                        setAnswers(t.studentAnswers || {});
                        setActiveTest(t);
                      }}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {t.status === 'completed' ? 'Review' : 'Continue'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
