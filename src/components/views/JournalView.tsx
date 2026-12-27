import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AppDataState, JournalEntryDoc } from '../../types';
import { getTodayStr } from '../../lib/plannerEngine';

interface JournalViewProps {
  data: AppDataState;
  onAddEntry: (
    payload: Omit<JournalEntryDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

export function JournalView({ data, onAddEntry, onDeleteEntry }: JournalViewProps) {
  const [date, setDate] = useState(getTodayStr());
  const [studied, setStudied] = useState('');
  const [understood, setUnderstood] = useState('');
  const [difficult, setDifficult] = useState('');
  const [needsRevision, setNeedsRevision] = useState('');
  const [unsolvedQuestions, setUnsolvedQuestions] = useState('');
  const [studyHours, setStudyHours] = useState(3);
  const [productivityRating, setProductivityRating] = useState(4);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studied.trim()) return;
    setSaving(true);
    try {
      await onAddEntry({
        date,
        studied: studied.trim(),
        understood: understood.trim(),
        difficult: difficult.trim(),
        needsRevision: needsRevision.trim(),
        unsolvedQuestions: unsolvedQuestions.trim(),
        studyHours: Math.max(0, Math.min(24, Number(studyHours) || 0)),
        productivityRating,
      });
      setStudied('');
      setUnderstood('');
      setDifficult('');
      setNeedsRevision('');
      setUnsolvedQuestions('');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30';

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Daily Study Journal
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Log daily reflections and difficulties. Your AI Academic Mentor reads recent entries to tailor advice.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} tabular-nums`} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Total Study Hours</label>
            <input type="number" step={0.5} min={0} max={24} value={studyHours} onChange={(e) => setStudyHours(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Productivity Rating (1–5)</label>
            <select value={productivityRating} onChange={(e) => setProductivityRating(Number(e.target.value))} className={inputCls}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} / 5</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">What I studied today *</label>
            <textarea rows={2} required value={studied} onChange={(e) => setStudied(e.target.value)} placeholder="Chapters, numericals, essays covered..." className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">What I understood clearly</label>
            <textarea rows={2} value={understood} onChange={(e) => setUnderstood(e.target.value)} placeholder="Concepts that clicked..." className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">What I found difficult</label>
            <textarea rows={2} value={difficult} onChange={(e) => setDifficult(e.target.value)} placeholder="Tricky derivations, reactions, or grammar rules..." className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">What I need to revise</label>
            <textarea rows={2} value={needsRevision} onChange={(e) => setNeedsRevision(e.target.value)} placeholder="Topics to revisit soon..." className={inputCls} />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-500 mb-1">Questions I could not solve</label>
          <input type="text" value={unsolvedQuestions} onChange={(e) => setUnsolvedQuestions(e.target.value)} placeholder="e.g., Ex 14B Q7 Trigonometry, Physics Calorimetry Ex 3" className={inputCls} />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Journal Entry'}
          </button>
        </div>
      </form>

      <div className="space-y-4">
        {data.journal.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            No journal entries yet. Record today&apos;s session above.
          </div>
        ) : (
          data.journal.map((entry) => (
            <article key={entry.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {entry.date} · {entry.studyHours} hrs · Productivity {entry.productivityRating}/5
                </p>
                <button
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label="Delete entry"
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                <span className="font-semibold">Studied:</span> {entry.studied}
              </p>
              {entry.understood && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Understood:</span> {entry.understood}
                </p>
              )}
              {entry.difficult && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Difficult:</span> {entry.difficult}
                </p>
              )}
              {entry.needsRevision && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Revise next:</span> {entry.needsRevision}
                </p>
              )}
              {entry.unsolvedQuestions && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Unsolved:</span> {entry.unsolvedQuestions}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
