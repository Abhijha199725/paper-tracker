import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Search, Trash2, Upload } from 'lucide-react';
import type {
  AppDataState,
  ChapterSource,
  ChapterStatus,
  DifficultyLevel,
  SyllabusChapterDoc,
} from '../../types';
import { sanitizeId } from '../../types';
import { getTodayStr } from '../../lib/plannerEngine';

const ALL_STATUSES: ChapterStatus[] = [
  'Not Started',
  'Currently Studying',
  'Completed',
  'Revision Required',
  'Test Pending',
  'Mastered',
];

interface SyllabusViewProps {
  data: AppDataState;
  onAddChapter: (
    chapter: Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateChapter: (
    chapterId: string,
    patch: Partial<Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'subjectId' | 'subjectName' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onDeleteChapter: (chapterId: string) => Promise<void>;
  onSaveExtractedSyllabus: (
    subjectName: string,
    fileName: string,
    summary: string,
    chapters: Array<{ name: string; topics: string[]; difficulty: DifficultyLevel }>,
  ) => Promise<void>;
}

export function SyllabusView({
  data,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onSaveExtractedSyllabus,
}: SyllabusViewProps) {
  const subjectNames = useMemo(() => {
    const set = new Set<string>(data.profile?.selectedSubjects || []);
    for (const c of data.chapters) set.add(c.subjectName);
    return Array.from(set).sort();
  }, [data.profile, data.chapters]);

  const [activeSubject, setActiveSubject] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Chapter Form State
  const [newSubject, setNewSubject] = useState(subjectNames[0] || 'Mathematics');
  const [newName, setNewName] = useState('');
  const [newTopics, setNewTopics] = useState('');
  const [newDifficulty, setNewDifficulty] = useState<DifficultyLevel>('Medium');
  const [newSource, setNewSource] = useState<ChapterSource>('official');
  const [savingNew, setSavingNew] = useState(false);

  // Upload Syllabus PDF State
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const filteredChapters = useMemo(() => {
    return data.chapters.filter((ch) => {
      if (activeSubject !== 'All' && ch.subjectName !== activeSubject) return false;
      if (statusFilter !== 'All' && ch.status !== statusFilter) return false;
      if (
        searchTerm.trim() &&
        !ch.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !ch.topics.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()))
      ) {
        return false;
      }
      return true;
    });
  }, [data.chapters, activeSubject, statusFilter, searchTerm]);

  const subjectSummary = useMemo(() => {
    const rows = activeSubject === 'All' ? data.chapters : data.chapters.filter((c) => c.subjectName === activeSubject);
    if (rows.length === 0) return { pct: 0, done: 0, total: 0 };
    const pct = Math.round(rows.reduce((s, c) => s + c.completionPercent, 0) / rows.length);
    const done = rows.filter((c) => c.status === 'Completed' || c.status === 'Mastered').length;
    return { pct, done, total: rows.length };
  }, [data.chapters, activeSubject]);

  const handleAddChapterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingNew(true);
    try {
      await onAddChapter({
        subjectId: sanitizeId(newSubject),
        subjectName: newSubject,
        name: newName.trim(),
        topics: newTopics
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        completionPercent: 0,
        status: 'Not Started',
        confidence: 3,
        questionsPractised: 0,
        difficulty: newDifficulty,
        personalNotes: '',
        sourceType: newSource,
      });
      setNewName('');
      setNewTopics('');
      setShowAddForm(false);
    } finally {
      setSavingNew(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadErr(null);
    setUploadMsg(null);

    try {
      let body: Record<string, unknown> = {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        subjectHint: activeSubject !== 'All' ? activeSubject : undefined,
        examYear: data.profile?.examYear,
      };

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        if (file.size > 9 * 1024 * 1024) {
          throw new Error('Please upload a PDF smaller than 9 MB.');
        }
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
        body.base64Data = btoa(binary);
        body.mimeType = 'application/pdf';
      } else {
        const text = await file.text();
        body.textContent = text.slice(0, 55000);
      }

      const resp = await fetch('/api/ai/extract-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Extraction failed');

      if (!json.chapters || json.chapters.length === 0) {
        setUploadMsg('Document read, but no structured chapters were detected. Try uploading a clearer syllabus excerpt.');
      } else {
        const targetSub = activeSubject !== 'All' ? activeSubject : json.subjectName || subjectNames[0] || 'General';
        await onSaveExtractedSyllabus(targetSub, file.name, json.summary || '', json.chapters);
        setUploadMsg(`Imported ${json.chapters.length} chapters from "${file.name}" into ${targetSub}.`);
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            My Syllabus
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Standard CISCE structure for {data.profile?.examYear} — verify or upload your official school PDF syllabus to keep chapters exact.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Extracting PDF...' : 'Upload Syllabus PDF'}
            <input
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Chapter
          </button>
        </div>
      </div>

      {uploadMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {uploadMsg}
        </div>
      )}
      {uploadErr && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {uploadErr}
        </div>
      )}

      {/* Add Chapter Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleAddChapterSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Subject</label>
            <select value={newSubject} onChange={(e) => setNewSubject(e.target.value)} className={inputCls}>
              {subjectNames.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Chapter Name *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Reflection & Refraction"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Topics (comma separated)</label>
            <input
              type="text"
              value={newTopics}
              onChange={(e) => setNewTopics(e.target.value)}
              placeholder="Snell's Law, Lenses"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Difficulty</label>
              <select
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(e.target.value as DifficultyLevel)}
                className={inputCls}
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Source</label>
              <select
                value={newSource}
                onChange={(e) => setNewSource(e.target.value as ChapterSource)}
                className={inputCls}
              >
                <option value="official">Official</option>
                <option value="practice">Practice</option>
                <option value="uploaded">Uploaded</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white disabled:opacity-60 cursor-pointer"
            >
              {savingNew ? 'Adding...' : 'Save Chapter'}
            </button>
          </div>
        </form>
      )}

      {/* Subject Filter Tabs & Summary */}
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['All', ...subjectNames].map((sub) => (
            <button
              key={sub}
              onClick={() => setActiveSubject(sub)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubject === sub
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {activeSubject === 'All' ? 'Overall Syllabus Completion' : `${activeSubject} Completion`}
              </p>
              <span className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {subjectSummary.pct}% ({subjectSummary.done}/{subjectSummary.total} chapters)
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-200"
                style={{ width: `${subjectSummary.pct}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search chapters..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none w-44"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Chapter Tracker List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {filteredChapters.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No chapters match this filter. Try clearing the search or adding a chapter manually.
          </div>
        ) : (
          filteredChapters.map((ch) => {
            const isOpen = expandedId === ch.id;
            return (
              <div key={ch.id} className="p-4 sm:p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{ch.subjectName}</span>
                      <span>·</span>
                      <span>{ch.difficulty}</span>
                      <span>·</span>
                      <span>{ch.sourceType === 'practice' ? 'Practice material' : ch.sourceType === 'uploaded' ? 'Uploaded syllabus' : 'Official framework'}</span>
                      <span>·</span>
                      <span>Confidence {ch.confidence}/5</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      {ch.name}
                    </h3>
                    <div className="mt-2.5 flex items-center gap-3 max-w-md">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={`Completion for ${ch.name}`}
                        value={ch.completionPercent}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onUpdateChapter(ch.id, {
                            completionPercent: val,
                            ...(val > 0 && !ch.dateStarted ? { dateStarted: getTodayStr() } : {}),
                            ...(val === 100 && !ch.dateCompleted ? { dateCompleted: getTodayStr() } : {}),
                          });
                        }}
                        className="flex-1 accent-blue-700 dark:accent-blue-500 cursor-pointer"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 w-9 text-right">
                        {ch.completionPercent}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Status for ${ch.name}`}
                      value={ch.status}
                      onChange={(e) => {
                        const status = e.target.value as ChapterStatus;
                        onUpdateChapter(ch.id, {
                          status,
                          ...(status === 'Completed' || status === 'Mastered'
                            ? { completionPercent: 100, dateCompleted: ch.dateCompleted || getTodayStr() }
                            : status === 'Currently Studying' && !ch.dateStarted
                              ? { dateStarted: getTodayStr() }
                              : status === 'Revision Required'
                                ? {}
                                : {}),
                        });
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => setExpandedId(isOpen ? null : ch.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Details
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    {ch.topics.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Key Topics
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {ch.topics.join(' · ')}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Confidence (1–5)</label>
                        <select
                          value={ch.confidence}
                          onChange={(e) => onUpdateChapter(ch.id, { confidence: Number(e.target.value) })}
                          className={inputCls}
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>{n} / 5</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Difficulty</label>
                        <select
                          value={ch.difficulty}
                          onChange={(e) => onUpdateChapter(ch.id, { difficulty: e.target.value as DifficultyLevel })}
                          className={inputCls}
                        >
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Date Started</label>
                        <input
                          type="date"
                          value={ch.dateStarted || ''}
                          onChange={(e) => onUpdateChapter(ch.id, { dateStarted: e.target.value })}
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Last Revision</label>
                        <input
                          type="date"
                          value={ch.lastRevisionDate || ''}
                          onChange={(e) => onUpdateChapter(ch.id, { lastRevisionDate: e.target.value })}
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Test Score (%)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ch.testScore ?? ''}
                          onChange={(e) =>
                            onUpdateChapter(ch.id, {
                              testScore: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                          placeholder="—"
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Qs Practised</label>
                        <input
                          type="number"
                          min={0}
                          value={ch.questionsPractised}
                          onChange={(e) =>
                            onUpdateChapter(ch.id, { questionsPractised: Number(e.target.value) || 0 })
                          }
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Accuracy (%)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ch.accuracyPercent ?? ''}
                          onChange={(e) =>
                            onUpdateChapter(ch.id, {
                              accuracyPercent: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                          placeholder="—"
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs text-slate-500 mb-1">Personal Notes</label>
                        <textarea
                          rows={2}
                          defaultValue={ch.personalNotes || ''}
                          onBlur={(e) => {
                            if (e.target.value !== (ch.personalNotes || '')) {
                              onUpdateChapter(ch.id, { personalNotes: e.target.value });
                            }
                          }}
                          placeholder="Formulas to memorize, tricky mistakes, teacher tips... (saves on blur)"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        onClick={() => onDeleteChapter(ch.id)}
                        className="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove chapter
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
