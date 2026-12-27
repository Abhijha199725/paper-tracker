import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquarePlus, Send, Trash2 } from 'lucide-react';
import type { AppDataState, ChatConversationDoc, ChatMessage, ChatStyle } from '../../types';
import { MarkdownView } from '../MarkdownView';

const STYLES: ChatStyle[] = ['Simple English', 'Detailed English', 'Hinglish'];

const STARTERS = [
  'Explain this chapter simply with a real-life example',
  'Solve a step-by-step numerical problem with formula',
  'Generate 5 ICSE-style MCQs with answers',
  'Give me common mistakes students make in this topic',
];

interface ChatbotViewProps {
  data: AppDataState;
  onSaveConversation: (
    convId: string | null,
    payload: Omit<ChatConversationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  onDeleteConversation: (id: string) => Promise<void>;
}

export function ChatbotView({
  data,
  onSaveConversation,
  onDeleteConversation,
}: ChatbotViewProps) {
  const subjects = useMemo(
    () => (data.profile?.selectedSubjects?.length ? data.profile.selectedSubjects : ['Mathematics']),
    [data.profile],
  );

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [subject, setSubject] = useState(subjects[0]);
  const [style, setStyle] = useState<ChatStyle>('Simple English');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const startNewThread = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
  };

  const openThread = (conv: ChatConversationDoc) => {
    setActiveConvId(conv.id);
    setSubject(conv.subjectName);
    setStyle(conv.style);
    setMessages(conv.messages || []);
    setError(null);
  };

  const sendMessage = async (textOverride?: string) => {
    const promptText = (textOverride ?? input).trim();
    if (!promptText || loading) return;

    setInput('');
    setError(null);
    const userMsg: ChatMessage = {
      role: 'user',
      content: promptText,
      timestamp: new Date().toISOString(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setLoading(true);

    try {
      const refDoc = data.documents.find((d) => d.id === selectedDocId);
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          style,
          message: promptText,
          history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          documentContext: refDoc?.extractedSummary || undefined,
          examYear: data.profile?.examYear,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to get response');

      const aiMsg: ChatMessage = {
        role: 'assistant',
        content: json.reply,
        timestamp: new Date().toISOString(),
      };
      const finalMessages = [...nextMessages, aiMsg];
      setMessages(finalMessages);

      const title =
        activeConvId
          ? data.conversations.find((c) => c.id === activeConvId)?.title || promptText.slice(0, 60)
          : promptText.slice(0, 60);

      const savedId = await onSaveConversation(activeConvId, {
        title,
        subjectName: subject,
        style,
        messages: finalMessages,
      });
      setActiveConvId(savedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Ask StudyPilot
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Step-by-step doubt solving, numericals, reactions, grammar, literature analysis, and practice questions.
          </p>
        </div>
        <button
          onClick={startNewThread}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          New Chat
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Saved Threads Sidebar */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col max-h-[620px]">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
            Saved Doubt Threads
          </p>
          {data.conversations.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              Your conversations are saved automatically for revision later.
            </p>
          ) : (
            <ul className="space-y-1.5 overflow-y-auto flex-1">
              {data.conversations.map((conv) => (
                <li
                  key={conv.id}
                  className={`group flex items-start justify-between gap-2 p-2.5 rounded-lg transition-colors ${
                    activeConvId === conv.id
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    onClick={() => openThread(conv)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {conv.subjectName} · {conv.style}
                    </p>
                  </button>
                  <button
                    onClick={() => {
                      if (activeConvId === conv.id) startNewThread();
                      onDeleteConversation(conv.id);
                    }}
                    aria-label="Delete thread"
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Main Chat Workspace */}
        <section className="lg:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[540px] max-h-[680px]">
          {/* Controls bar */}
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <select
              aria-label="Select subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {STYLES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStyle(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    style === st
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {data.documents.length > 0 && (
              <select
                aria-label="Reference uploaded document"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 max-w-[200px]"
              >
                <option value="">No uploaded reference</option>
                {data.documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    Ref: {d.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                  Ask any ICSE Class 10 doubt in {subject}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
                  StudyPilot structures answers with simple explanations, step-by-step solutions, key formulas, exam-oriented answer tips, and common mistakes to avoid.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                  {STARTERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => sendMessage(st)}
                      className="p-3 text-left text-xs rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 ${
                      m.role === 'user'
                        ? 'bg-blue-700 text-white text-sm'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    ) : (
                      <MarkdownView content={m.content} />
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="text-xs text-slate-500 dark:text-slate-400 px-1">
                StudyPilot is working through your {subject} question...
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask a doubt, paste a numerical, or write an answer to evaluate (${subject})...`}
              className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
