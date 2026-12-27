import React, { useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import type { AppDataState } from '../../types';
import { MarkdownView } from '../MarkdownView';

const QUICK_PROMPTS = [
  'Which subject should I study today and why?',
  'Which chapters are my weakest right now?',
  'Am I on track to complete my syllabus before boards?',
  'How much revision time should I reserve before exams?',
  'What should I do if I only had 20 days left?',
  'Which completed chapters should I revise again?',
];

interface MentorViewProps {
  data: AppDataState;
  onAskMentor: (mode: 'brief' | 'question', question?: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function MentorView({ data, onAskMentor, loading, error }: MentorViewProps) {
  const [question, setQuestion] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    const q = question.trim();
    setQuestion('');
    await onAskMentor('question', q);
  };

  const mentorLogs = [...data.recommendations]
    .filter((r) => r.type === 'mentor_brief' || r.type === 'mentor_qa')
    .sort((a, b) => (b.id > a.id ? 1 : -1));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            AI Academic Mentor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Personalised guidance analyzing your actual syllabus progress, assessment marks, confidence, and journal notes.
          </p>
        </div>
        <button
          onClick={() => onAskMentor('brief')}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Analyzing your data...' : 'Generate Daily Brief'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Ask Mentor Box */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask your mentor anything about your preparation, pace, or weak subjects..."
            className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={loading}
              onClick={() => onAskMentor('question', qp)}
              className="px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {qp}
            </button>
          ))}
        </div>
      </section>

      {/* Saved Mentor Responses */}
      <div className="space-y-4">
        {mentorLogs.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            Click &ldquo;Generate Daily Brief&rdquo; or pick a question above to receive personalised academic mentoring.
          </div>
        ) : (
          mentorLogs.map((rec) => (
            <article
              key={rec.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
            >
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
                {rec.type === 'mentor_brief' ? 'Daily Mentor Brief' : 'Mentor Consultation'}
              </p>
              {rec.question && (
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                  {rec.question}
                </h3>
              )}
              <MarkdownView content={rec.responseMarkdown} />
            </article>
          ))
        )}
      </div>
    </div>
  );
}
