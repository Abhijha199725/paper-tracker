import React, { useState } from 'react';
import { ExternalLink, FileText, Globe, Link2, Search, Trash2, Upload } from 'lucide-react';
import type { AppDataState, DocumentCategory, UploadedDocumentDoc } from '../../types';

interface OfficialLinkItem {
  title: string;
  url: string;
  description: string;
  isOfficialCisce: boolean;
  kind: 'grounded' | 'search' | 'portal';
}

interface PyqViewProps {
  data: AppDataState;
  onAddDocument: (
    payload: Omit<UploadedDocumentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateScore: (docId: string, attempted: boolean, scoreObtained: number, maxScore: number) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
}

const YEARS = [2026, 2025, 2024, 2023, 2022, 2020, 2019, 2018];

export function PyqView({
  data,
  onAddDocument,
  onUpdateScore,
  onDeleteDocument,
}: PyqViewProps) {
  const subjects = data.profile?.selectedSubjects || ['Mathematics'];
  const [subjectName, setSubjectName] = useState(subjects[0]);
  const [year, setYear] = useState(2025);
  const [category, setCategory] = useState<DocumentCategory>('pyq');
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<string>('All');

  // Official CISCE Fetcher State
  const [officialType, setOfficialType] = useState<'pyq' | 'specimen' | 'competency' | 'syllabus'>('specimen');
  const [searchingOfficial, setSearchingOfficial] = useState(false);
  const [officialResult, setOfficialResult] = useState<{
    mode: string;
    note: string;
    summary: string;
    links: OfficialLinkItem[];
  } | null>(null);

  // Direct URL Importer State
  const [directUrl, setDirectUrl] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);

  const handleFindOfficial = async () => {
    setSearchingOfficial(true);
    setErr(null);
    setSuccessMsg(null);
    try {
      const resp = await fetch('/api/pyq/search-official', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName,
          year: Number(year) || 2025,
          paperType: officialType,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not search official papers.');
      setOfficialResult(json);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Official search failed.');
    } finally {
      setSearchingOfficial(false);
    }
  };

  const handleImportFromUrl = async (targetUrl?: string) => {
    const cleanUrl = (targetUrl ?? directUrl).trim();
    if (!cleanUrl) return;
    setImportingUrl(true);
    setErr(null);
    setSuccessMsg(null);
    try {
      const resp = await fetch('/api/pyq/import-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleanUrl,
          subjectName,
          year: Number(year) || 2025,
          category: category === 'notes' ? 'notes' : category,
          title: title.trim() || undefined,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not import paper from URL.');

      await onAddDocument({
        title: json.title || `${subjectName} ${year}`,
        category,
        subjectName,
        year: Number(year) || 2025,
        fileName: json.fileName || 'official-paper.pdf',
        extractedSummary: json.summary || 'Imported and analyzed from URL.',
        repeatedThemes: json.repeatedThemes || [],
        attempted: false,
      });
      setDirectUrl('');
      setTitle('');
      setSuccessMsg(`Imported and analyzed "${json.title}" successfully.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'URL import failed.');
    } finally {
      setImportingUrl(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    setSuccessMsg(null);

    try {
      let body: Record<string, unknown> = {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        subjectName,
        year: Number(year) || 2025,
        category: category === 'syllabus' ? 'notes' : category,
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
        body.textContent = (await file.text()).slice(0, 55000);
      }

      const resp = await fetch('/api/ai/analyze-pyq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Analysis failed');

      await onAddDocument({
        title: title.trim() || `${subjectName} ${year} (${category.toUpperCase()})`,
        category,
        subjectName,
        year: Number(year) || 2025,
        fileName: file.name,
        extractedSummary: json.summary || 'Uploaded and indexed.',
        repeatedThemes: json.repeatedThemes || [],
        attempted: false,
      });
      setTitle('');
      setSuccessMsg(`Analyzed and saved "${file.name}".`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const docs = data.documents.filter((d) => filterCat === 'All' || d.category === filterCat);
  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Previous Year &amp; Specimen Papers
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Find official CISCE ICSE Class 10 papers, import direct PDF links, or upload downloaded PDFs for instant theme analysis and score tracking.
        </p>
      </div>

      {err && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {err}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {successMsg}
        </div>
      )}

      {/* Official CISCE Fetcher */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Fetch Official ICSE Papers (cisce.org)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Find verified official CISCE specimen papers, past question papers, competency questions, and syllabus portals.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Subject</label>
            <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className={inputCls}>
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Official Resource Type</label>
            <select
              value={officialType}
              onChange={(e) => setOfficialType(e.target.value as typeof officialType)}
              className={inputCls}
            >
              <option value="specimen">Specimen Question Paper</option>
              <option value="pyq">Previous Year Board Paper</option>
              <option value="competency">Competency-Focused Questions</option>
              <option value="syllabus">Regulations &amp; Syllabus</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Year</label>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} tabular-nums`}>
              {YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleFindOfficial}
            disabled={searchingOfficial}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {searchingOfficial ? 'Searching...' : 'Find Official Papers'}
          </button>
        </div>

        {officialResult && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {officialResult.note}
            </p>

            {officialResult.summary && (
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {officialResult.summary}
              </p>
            )}

            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {officialResult.links.map((item) => {
                const isDirectPdf = item.url.toLowerCase().split('?')[0].endsWith('.pdf');
                return (
                  <li
                    key={item.url}
                    className="p-3.5 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {item.isOfficialCisce ? 'Official CISCE' : 'External Source'} ·{' '}
                        {item.kind === 'grounded' ? 'Live result' : item.kind === 'search' ? 'Filtered PDF search' : 'Official portal'}
                      </p>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 mt-0.5 break-all"
                      >
                        {item.title}
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                    </div>

                    {isDirectPdf && (
                      <button
                        type="button"
                        disabled={importingUrl}
                        onClick={() => handleImportFromUrl(item.url)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {importingUrl ? 'Importing...' : 'Import & Analyze'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Direct PDF URL Import */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400" htmlFor="direct-pdf-url">
            Have a direct PDF or paper URL? Fetch &amp; analyze it directly:
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="direct-pdf-url"
                type="url"
                value={directUrl}
                onChange={(e) => setDirectUrl(e.target.value)}
                placeholder="https://... (direct link to an ICSE question paper PDF)"
                className={`${inputCls} pl-9`}
              />
            </div>
            <button
              type="button"
              onClick={() => handleImportFromUrl()}
              disabled={importingUrl || !directUrl.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {importingUrl ? 'Fetching...' : 'Fetch & Analyze'}
            </button>
          </div>
        </div>
      </section>

      {/* Manual Upload Section */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs text-slate-500 mb-1">Save As Type</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} className={inputCls}>
            <option value="pyq">Previous Year Paper</option>
            <option value="specimen">Official Specimen</option>
            <option value="mock">School Mock Paper</option>
            <option value="notes">Teacher Notes / Syllabus</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs text-slate-500 mb-1">Paper Label (optional)</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`e.g., ICSE ${subjectName} ${year} Official Paper`}
            className={inputCls}
          />
        </div>
        <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 cursor-pointer whitespace-nowrap">
          <Upload className="w-4 h-4" />
          {uploading ? 'Analyzing...' : 'Upload PDF/TXT'}
          <input type="file" accept=".pdf,.txt,.md" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>
      </section>

      <div className="flex items-center gap-1.5 overflow-x-auto">
        {['All', 'pyq', 'specimen', 'mock', 'syllabus', 'notes'].map((c) => (
          <button
            key={c}
            onClick={() => setFilterCat(c)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer capitalize whitespace-nowrap shrink-0 ${
              filterCat === c
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            {c === 'pyq' ? 'PYQs' : c}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {docs.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            No papers saved yet. Use &ldquo;Find Official Papers&rdquo; above to get official CISCE PDFs, then import or upload them to analyze themes and track scores.
          </div>
        ) : (
          docs.map((doc) => (
            <article
              key={doc.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      {doc.subjectName} · {doc.year} · {doc.category.toUpperCase()} · {doc.fileName}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {doc.title}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => onDeleteDocument(doc.id)}
                  aria-label={`Delete ${doc.title}`}
                  className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {doc.extractedSummary}
              </p>

              {doc.repeatedThemes && doc.repeatedThemes.length > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-200">Observed themes:</span>{' '}
                  {doc.repeatedThemes.join(' · ')}
                </p>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(doc.attempted)}
                    onChange={(e) =>
                      onUpdateScore(doc.id, e.target.checked, doc.scoreObtained ?? 0, doc.maxScore ?? 80)
                    }
                  />
                  Mark Attempted
                </label>
                <span className="text-slate-400">·</span>
                <span>Score:</span>
                <input
                  type="number"
                  min={0}
                  max={doc.maxScore ?? 100}
                  defaultValue={doc.scoreObtained ?? ''}
                  placeholder="—"
                  onBlur={(e) => {
                    if (e.target.value !== '') {
                      onUpdateScore(doc.id, true, Number(e.target.value), doc.maxScore ?? 80);
                    }
                  }}
                  className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums"
                />
                <span>/</span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  defaultValue={doc.maxScore ?? 80}
                  onBlur={(e) => {
                    if (e.target.value !== '') {
                      onUpdateScore(doc.id, Boolean(doc.attempted), doc.scoreObtained ?? 0, Number(e.target.value));
                    }
                  }}
                  className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums"
                />
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
