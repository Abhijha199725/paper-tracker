import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';
const FAST_MODEL = 'gemini-3.5-flash-lite';

function handleGeminiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const raw = err instanceof Error ? err.message : String(err);
  console.error('[Gemini API Error]', raw);
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
    return;
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'API rate limit or quota reached. Please wait a moment and try again.',
    });
    return;
  }
  if (raw.includes('403') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      error: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
    });
    return;
  }
  res.status(500).json({ error: `${fallbackMessage}: ${raw.slice(0, 220)}` });
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const startArr = trimmed.indexOf('[');
    const s = start === -1 ? startArr : startArr === -1 ? start : Math.min(start, startArr);
    const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'));
    if (s !== -1 && end > s) {
      try {
        return JSON.parse(trimmed.slice(s, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('400') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'StudyPilot AI API' });
});

// 1. AI Academic Mentor
const mentorSchema = z.object({
  mode: z.enum(['brief', 'question']),
  question: z.string().max(600).optional(),
  studentContext: z.object({
    name: z.string().max(120),
    examYear: z.number().int(),
    daysRemaining: z.number().int(),
    dailyStudyHours: z.number(),
    targetPercentage: z.number(),
    overallCompletion: z.number(),
    strongSubjects: z.array(z.string()).max(25),
    weakSubjects: z.array(z.string()).max(25),
    subjectStats: z
      .array(
        z.object({
          name: z.string(),
          completionPercent: z.number(),
          avgScore: z.number().nullable(),
          chaptersTotal: z.number(),
          chaptersCompleted: z.number(),
          revisionPending: z.number(),
        }),
      )
      .max(25),
    weakestChapters: z
      .array(
        z.object({
          subject: z.string(),
          name: z.string(),
          completionPercent: z.number(),
          confidence: z.number(),
          testScore: z.number().nullable(),
          status: z.string(),
        }),
      )
      .max(15),
    recentAssessments: z
      .array(
        z.object({
          title: z.string(),
          subject: z.string(),
          percentage: z.number(),
          date: z.string(),
        }),
      )
      .max(12),
    recentJournal: z
      .array(
        z.object({
          date: z.string(),
          studied: z.string(),
          difficult: z.string().optional(),
          hours: z.number(),
        }),
      )
      .max(7),
  }),
});

app.post('/api/ai/mentor', async (req, res) => {
  const parsed = mentorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mentor request payload.' });
    return;
  }

  const { mode, question, studentContext } = parsed.data;
  const systemInstruction = `You are StudyPilot AI Mentor, a calm, supportive, experienced ICSE Class 10 academic mentor.
Rules:
1. Base EVERY recommendation strictly on the student's actual data provided below. Never invent marks, test scores, or syllabus completion figures.
2. Never shame the student for low scores or incomplete tasks. Be constructive, encouraging, and realistic.
3. Prioritize subjects/chapters where completion is high but test scores are low, OR where confidence is low and exam time is limited, while preserving revision time for stronger subjects.
4. Clearly explain WHY you recommend studying specific subjects or chapters.
5. Never guarantee board examination marks. If referring to projected scores, clearly mark them as indicative estimates based only on recorded assessments.
6. Format cleanly in Markdown with short headings, bullet lists, and clear concrete next steps suitable for a Class 10 student.`;

  const prompt =
    mode === 'brief'
      ? `Generate today's personalized ICSE Class 10 study guidance brief for ${studentContext.name}.
Student Data:
${JSON.stringify(studentContext, null, 2)}

Include:
- **Today's Top Priority** (explain clearly WHY based on actual completion, test scores, confidence, and days remaining)
- **Syllabus Pace Check** (realistic assessment of track status with ${studentContext.daysRemaining} days left)
- **Revision & Weak-Area Action Plan** (2–3 concrete actions)
- **Encouraging Closing Note** grounded in actual effort/progress.`
      : `Student Question: "${question || 'What should I focus on today?'}"

Student Data:
${JSON.stringify(studentContext, null, 2)}

Answer the question directly using the student's exact numbers above. Give concrete subject/chapter-specific strategies and realistic daily actions.`;

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );

    const responseMarkdown = interaction.output_text?.trim();
    if (!responseMarkdown) {
      res.status(502).json({ error: 'The AI mentor returned an empty response. Please try again.' });
      return;
    }

    res.json({ responseMarkdown });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate mentor guidance');
  }
});

// 2. Ask StudyPilot AI Doubt-Solving Chatbot
const chatSchema = z.object({
  subject: z.string().max(100),
  style: z.enum(['Simple English', 'Detailed English', 'Hinglish']),
  message: z.string().min(1).max(3000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(6000),
      }),
    )
    .max(20)
    .optional(),
  documentContext: z.string().max(6000).optional(),
  examYear: z.number().int().optional(),
});

app.post('/api/ai/chat', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message payload.' });
    return;
  }

  const { subject, style, message, history = [], documentContext, examYear } = parsed.data;

  const styleGuide =
    style === 'Hinglish'
      ? 'Respond in clear, friendly Hinglish (natural mix of simple English and Hindi written in Roman script, keeping technical ICSE terms in English).'
      : style === 'Detailed English'
        ? 'Respond in thorough, structured, exam-oriented English suitable for scoring high in ICSE Class 10 board examinations.'
        : 'Respond in crisp, simple, easy-to-understand English suitable for a Class 10 student revising quickly.';

  const systemInstruction = `You are "Ask StudyPilot", an ICSE Class 10 subject tutor specializing in ${subject}${examYear ? ` (exam year ${examYear})` : ''}.
${styleGuide}

CRITICAL ACCURACY RULES:
- Never fabricate textbook quotations, exact CISCE syllabus clause numbers, or official board marking schemes.
- If you are uncertain about a specific fact or syllabus exclusion, say so explicitly.
- Prioritize any uploaded document notes/context provided by the student.
- When answering an academic question, problem, or doubt, use clear structured Markdown sections where appropriate:
  1. Simple Explanation
  2. Step-by-Step Solution (for numericals/derivations/logic)
  3. Key Concepts & Relevant Formulas
  4. Example
  5. ICSE Exam-Oriented Answer Tip
  6. Common Mistakes to Avoid
  7. Quick Practice Question
- For short conversational follow-ups, keep the structure natural and concise. Never shame mistakes.`;

  const historyText = history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Student' : 'StudyPilot'}: ${m.content}`)
    .join('\n\n');

  const input = [
    documentContext ? `Student Uploaded Reference Context:\n${documentContext}\n` : '',
    historyText ? `Recent Conversation:\n${historyText}\n` : '',
    `Student Question (${subject}):\n${message}`,
  ]
    .filter(Boolean)
    .join('\n---\n');

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Received an empty response from the tutor. Please try again.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to get answer from Ask StudyPilot');
  }
});

// 3. AI-Powered Practice Test Generator
const generateTestSchema = z.object({
  subjectName: z.string().min(1).max(100),
  chapterName: z.string().min(1).max(160),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed']),
  testType: z.string().min(1).max(80),
  questionCount: z.number().int().min(1).max(20),
  maxMarks: z.number().min(1).max(200),
  timeLimitMinutes: z.number().int().min(5).max(180),
  topics: z.array(z.string()).max(30).optional(),
});

app.post('/api/ai/generate-test', async (req, res) => {
  const parsed = generateTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid test generation parameters.' });
    return;
  }

  const { subjectName, chapterName, difficulty, testType, questionCount, maxMarks, timeLimitMinutes, topics = [] } =
    parsed.data;

  const prompt = `Create an ICSE Class 10 AI-generated practice test (NOT an official past board paper).
Subject: ${subjectName}
Chapter/Scope: ${chapterName}
${topics.length > 0 ? `Focus Topics: ${topics.join(', ')}` : ''}
Difficulty: ${difficulty}
Question Format: ${testType}
Total Questions: ${questionCount}
Total Marks: ${maxMarks} (sum of question marks MUST equal ${maxMarks})
Time Limit: ${timeLimitMinutes} minutes

Rules:
- For MCQ questions, set kind="mcq" and provide exactly 4 clear options plus correctAnswer matching the exact option text.
- For Fill in the Blanks, set kind="fill_blank" and provide correctAnswer.
- For Very Short, Short, Long, Numerical, Application-based, or Case-based questions, set kind="subjective" and provide a detailed modelAnswer and concise markingRubric.
- Ensure every question is accurate for ICSE Class 10 level and strictly avoid claiming questions appeared in past board exams.`;

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: FAST_MODEL,
        input: prompt,
        system_instruction:
          'You are an experienced ICSE Class 10 curriculum question setter. Return concise, accurate JSON matching the schema.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    number: { type: 'integer' },
                    kind: { type: 'string', enum: ['mcq', 'fill_blank', 'subjective'] },
                    questionText: { type: 'string' },
                    marks: { type: 'number' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctAnswer: { type: 'string' },
                    modelAnswer: { type: 'string' },
                    markingRubric: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['id', 'number', 'kind', 'questionText', 'marks', 'modelAnswer', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      }),
    );

    const parsedOutput = safeParseJson<{ questions: Array<Record<string, unknown>> }>(
      interaction.output_text,
      { questions: [] },
    );

    if (!parsedOutput.questions || parsedOutput.questions.length === 0) {
      res.status(502).json({ error: 'Could not generate test questions. Please try again.' });
      return;
    }

    res.json({ questions: parsedOutput.questions });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate practice test');
  }
});

// 4. AI-Assisted Test Evaluator
const evaluateTestSchema = z.object({
  subjectName: z.string(),
  chapterName: z.string(),
  questions: z.array(
    z.object({
      id: z.string(),
      number: z.number(),
      kind: z.enum(['mcq', 'fill_blank', 'subjective']),
      questionText: z.string(),
      marks: z.number(),
      correctAnswer: z.string().optional(),
      modelAnswer: z.string(),
      markingRubric: z.string().optional(),
      explanation: z.string(),
    }),
  ),
  studentAnswers: z.record(z.string(), z.string()),
});

app.post('/api/ai/evaluate-test', async (req, res) => {
  const parsed = evaluateTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid test evaluation payload.' });
    return;
  }

  const { subjectName, chapterName, questions, studentAnswers } = parsed.data;

  // Evaluate objective questions deterministically first
  const autoItems: Array<{
    questionId: string;
    number: number;
    awardedMarks: number;
    maxMarks: number;
    isCorrect: boolean;
    feedback: string;
  }> = [];
  const subjectiveQuestions: typeof questions = [];

  for (const q of questions) {
    const ans = (studentAnswers[q.id] || '').trim();
    if (q.kind === 'mcq') {
      const correct = (q.correctAnswer || '').trim();
      const isMatch = ans.length > 0 && ans.toLowerCase() === correct.toLowerCase();
      autoItems.push({
        questionId: q.id,
        number: q.number,
        awardedMarks: isMatch ? q.marks : 0,
        maxMarks: q.marks,
        isCorrect: isMatch,
        feedback: isMatch
          ? 'Correct answer.'
          : ans.length === 0
            ? `Unanswered. Expected: ${correct}. ${q.explanation}`
            : `Incorrect (you selected "${ans}"). Expected: ${correct}. ${q.explanation}`,
      });
    } else if (q.kind === 'fill_blank') {
      const correct = (q.correctAnswer || q.modelAnswer || '').trim();
      const isMatch =
        ans.length > 0 && ans.toLowerCase().replace(/[.,]/g, '') === correct.toLowerCase().replace(/[.,]/g, '');
      if (isMatch || ans.length === 0) {
        autoItems.push({
          questionId: q.id,
          number: q.number,
          awardedMarks: isMatch ? q.marks : 0,
          maxMarks: q.marks,
          isCorrect: isMatch,
          feedback: isMatch ? 'Exact match — correct.' : `Unanswered. Expected: ${correct}. ${q.explanation}`,
        });
      } else {
        subjectiveQuestions.push(q);
      }
    } else {
      subjectiveQuestions.push(q);
    }
  }

  let subjectiveFeedback: Array<{
    questionId: string;
    number: number;
    awardedMarks: number;
    maxMarks: number;
    isCorrect: boolean;
    feedback: string;
  }> = [];

  let revisionAdvice = '';

  if (subjectiveQuestions.length > 0) {
    const evalInput = subjectiveQuestions.map((q) => ({
      questionId: q.id,
      number: q.number,
      maxMarks: q.marks,
      questionText: q.questionText,
      modelAnswer: q.modelAnswer,
      markingRubric: q.markingRubric || 'Award marks for accuracy, ICSE keywords, and clear steps.',
      studentAnswer: (studentAnswers[q.id] || '').trim() || '(Unanswered)',
    }));

    try {
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: FAST_MODEL,
          input: `Evaluate these ICSE Class 10 ${subjectName} (${chapterName}) answers fairly using the provided rubric. Note: this is AI-assisted feedback, not an official CISCE examiner score.
Items:
${JSON.stringify(evalInput, null, 2)}`,
          system_instruction:
            'You are a fair, constructive ICSE Class 10 teacher giving AI-assisted rubric feedback. Never award more than maxMarks or less than 0. Return JSON matching the schema.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      questionId: { type: 'string' },
                      number: { type: 'integer' },
                      awardedMarks: { type: 'number' },
                      maxMarks: { type: 'number' },
                      isCorrect: { type: 'boolean' },
                      feedback: { type: 'string' },
                    },
                    required: ['questionId', 'number', 'awardedMarks', 'maxMarks', 'isCorrect', 'feedback'],
                  },
                },
                revisionAdvice: { type: 'string' },
              },
              required: ['items', 'revisionAdvice'],
            },
          },
        }),
      );

      const out = safeParseJson<{ items: typeof subjectiveFeedback; revisionAdvice: string }>(
        interaction.output_text,
        { items: [], revisionAdvice: '' },
      );

      subjectiveFeedback = (out.items || []).map((it) => {
        const ref = subjectiveQuestions.find((q) => q.id === it.questionId);
        const cap = ref ? ref.marks : it.maxMarks;
        return {
          ...it,
          maxMarks: cap,
          awardedMarks: Math.max(0, Math.min(cap, Number(it.awardedMarks) || 0)),
        };
      });
      revisionAdvice = out.revisionAdvice || '';
    } catch (err) {
      handleGeminiError(res, err, 'Failed to evaluate subjective answers');
      return;
    }
  }

  const allItems = [...autoItems, ...subjectiveFeedback].sort((a, b) => a.number - b.number);
  const marksObtained = Number(allItems.reduce((sum, x) => sum + x.awardedMarks, 0).toFixed(1));
  const maxMarks = Number(questions.reduce((sum, q) => sum + q.marks, 0).toFixed(1));
  const percentage = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 100) : 0;
  const needsRevision = percentage < 70;

  const summary =
    revisionAdvice ||
    (percentage >= 85
      ? `Strong performance (${percentage}%). Continue periodic light revision to retain mastery.`
      : percentage >= 65
        ? `Solid progress (${percentage}%). Review the missed questions and practise 5–10 targeted problems.`
        : `Needs focused revision (${percentage}%). Revisit core concepts and model answers before attempting another test.`);

  res.json({
    marksObtained,
    maxMarks,
    percentage,
    needsRevision,
    feedbackItems: allItems,
    evaluationSummary: `AI-Assisted Feedback: ${summary}`,
  });
});

// 5. Extract Syllabus PDF / Document
const extractSyllabusSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(100),
  subjectHint: z.string().max(100).optional(),
  examYear: z.number().int().optional(),
  base64Data: z.string().max(14_000_000).optional(),
  textContent: z.string().max(60000).optional(),
});

app.post('/api/ai/extract-syllabus', async (req, res) => {
  const parsed = extractSyllabusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid syllabus upload payload.' });
    return;
  }

  const { fileName, mimeType, subjectHint, examYear, base64Data, textContent } = parsed.data;
  if (!base64Data && !textContent) {
    res.status(400).json({ error: 'Please upload a PDF or text document.' });
    return;
  }

  const instructionText = `Extract the official syllabus structure STRICTLY from the provided document (${fileName}).
${subjectHint ? `Subject hint: ${subjectHint}` : ''}
${examYear ? `Exam year hint: ${examYear}` : ''}
CRITICAL: Do NOT invent chapters, subtopics, marks distribution, or exam patterns that are not actually present in the uploaded document. If the document only contains partial chapters, return only those chapters.`;

  const inputPayload = base64Data && mimeType === 'application/pdf'
    ? [
        { type: 'document' as const, mime_type: 'application/pdf', data: base64Data },
        { type: 'text' as const, text: instructionText },
      ]
    : `${instructionText}\n\nDocument Content:\n${textContent || '(Empty text)'}`;

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: FAST_MODEL,
        input: inputPayload,
        system_instruction:
          'You extract structured syllabus data accurately from uploaded documents without inventing missing chapters or topics.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjectName: { type: 'string' },
              summary: { type: 'string' },
              chapters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    topics: { type: 'array', items: { type: 'string' } },
                    difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
                  },
                  required: ['name', 'topics', 'difficulty'],
                },
              },
            },
            required: ['subjectName', 'summary', 'chapters'],
          },
        },
      }),
    );

    const extracted = safeParseJson<{
      subjectName: string;
      summary: string;
      chapters: Array<{ name: string; topics: string[]; difficulty: 'Easy' | 'Medium' | 'Hard' }>;
    }>(interaction.output_text, {
      subjectName: subjectHint || 'Unknown Subject',
      summary: 'Could not extract structured chapters.',
      chapters: [],
    });

    res.json(extracted);
  } catch (err) {
    handleGeminiError(res, err, 'Failed to extract syllabus document');
  }
});

// 6. Analyze Uploaded PYQ / Specimen / Mock Paper
const analyzePyqSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(100),
  subjectName: z.string().min(1).max(100),
  year: z.number().int(),
  category: z.enum(['pyq', 'specimen', 'mock', 'notes']),
  base64Data: z.string().max(14_000_000).optional(),
  textContent: z.string().max(60000).optional(),
});

app.post('/api/ai/analyze-pyq', async (req, res) => {
  const parsed = analyzePyqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid paper upload payload.' });
    return;
  }

  const { fileName, mimeType, subjectName, year, category, base64Data, textContent } = parsed.data;
  const promptText = `Analyze this uploaded ${category.toUpperCase()} document for ICSE Class 10 ${subjectName} (${year}), filename "${fileName}".
STRICT RULE: Only report themes, question types, and sections actually visible in the uploaded document. Do NOT invent board questions or claim unverified frequency statistics.`;

  const inputPayload =
    base64Data && mimeType === 'application/pdf'
      ? [
          { type: 'document' as const, mime_type: 'application/pdf', data: base64Data },
          { type: 'text' as const, text: promptText },
        ]
      : `${promptText}\n\nDocument Text:\n${textContent || ''}`;

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: FAST_MODEL,
        input: inputPayload,
        system_instruction: 'Analyze uploaded exam papers strictly from their visible text. Return JSON matching the schema.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              repeatedThemes: { type: 'array', items: { type: 'string' } },
              recommendedPracticeTopics: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'repeatedThemes'],
          },
        },
      }),
    );

    const out = safeParseJson<{ summary: string; repeatedThemes: string[]; recommendedPracticeTopics?: string[] }>(
      interaction.output_text,
      { summary: 'Document uploaded and recorded.', repeatedThemes: [] },
    );

    res.json(out);
  } catch (err) {
    handleGeminiError(res, err, 'Failed to analyze uploaded paper');
  }
});

// 7. Parent / Guardian Dashboard Observation
const parentObsSchema = z.object({
  studentName: z.string(),
  daysRemaining: z.number().int(),
  overallCompletion: z.number(),
  targetPercentage: z.number(),
  weeklyHours: z.number(),
  dailyCompletionRate: z.number(),
  avgAssessmentScore: z.number().nullable(),
  weakChaptersCount: z.number().int(),
  subjectStats: z.array(
    z.object({
      name: z.string(),
      completionPercent: z.number(),
      avgScore: z.number().nullable(),
    }),
  ),
});

app.post('/api/ai/parent-observation', async (req, res) => {
  const parsed = parentObsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid parent observation payload.' });
    return;
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Write a concise, constructive, parent-facing academic summary based ONLY on this student's actual data (never compare the student with other students, never promise guaranteed board scores):\n${JSON.stringify(parsed.data, null, 2)}`,
        system_instruction:
          'You are an empathetic ICSE academic counselor writing to a parent/guardian. Be balanced, transparent, supportive, and grounded strictly in the provided data. Keep it under 220 words in clean Markdown.',
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );

    res.json({ observation: interaction.output_text?.trim() || '' });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate parent observation');
  }
});

// 8. Official ICSE PYQ & Specimen Finder (Gemini Google Search grounding + verified CISCE portal links)
const officialSearchSchema = z.object({
  subjectName: z.string().min(1).max(100),
  year: z.number().int().min(2015).max(2030),
  paperType: z.enum(['pyq', 'specimen', 'competency', 'syllabus']),
});

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^\[?(fc|fd|fe80)/i.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildOfficialCisceDirectory(subjectName: string, year: number, paperType: string) {
  const typePhrase =
    paperType === 'specimen'
      ? 'specimen question paper'
      : paperType === 'competency'
        ? 'competency focused practice questions'
        : paperType === 'syllabus'
          ? 'regulations and syllabus'
          : 'question paper';

  const qCisce = encodeURIComponent(`site:cisce.org ICSE Class 10 ${subjectName} ${year} ${typePhrase} filetype:pdf`);
  const qCisceAny = encodeURIComponent(`site:cisce.org ICSE ${subjectName} ${typePhrase}`);

  return [
    {
      title: `CISCE Official PDF Search: ${subjectName} (${year})`,
      url: `https://www.google.com/search?q=${qCisce}`,
      description: `Direct Google search filtered to official cisce.org PDF files for ${subjectName} ${year}.`,
      isOfficialCisce: true,
      kind: 'search' as const,
    },
    {
      title: `CISCE Official Website — ${subjectName} ${typePhrase}`,
      url: `https://www.google.com/search?q=${qCisceAny}`,
      description: 'Search across all exam years on cisce.org.',
      isOfficialCisce: true,
      kind: 'search' as const,
    },
    {
      title: 'Official CISCE Specimen Question Papers',
      url: 'https://cisce.org/specimen-question-papers/',
      description: 'Download official ICSE Class X specimen papers and draft marking schemes.',
      isOfficialCisce: true,
      kind: 'portal' as const,
    },
    {
      title: 'Official CISCE Regulations & Syllabuses',
      url: 'https://cisce.org/regulations-and-syllabuses/',
      description: 'Official year-wise ICSE Class X curriculum and exam regulations.',
      isOfficialCisce: true,
      kind: 'portal' as const,
    },
    {
      title: 'Official CISCE Examinations Portal',
      url: 'https://cisce.org/examinations/',
      description: 'ICSE Class X examinations, circulars, and published question archives.',
      isOfficialCisce: true,
      kind: 'portal' as const,
    },
  ];
}

app.post('/api/pyq/search-official', async (req, res) => {
  const parsed = officialSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid search parameters.' });
    return;
  }

  const { subjectName, year, paperType } = parsed.data;
  const fallbackLinks = buildOfficialCisceDirectory(subjectName, year, paperType);
  const label =
    paperType === 'specimen'
      ? 'Specimen Question Paper'
      : paperType === 'competency'
        ? 'Competency-Focused Practice Questions'
        : paperType === 'syllabus'
          ? 'Regulations and Syllabus'
          : 'Previous Year Question Paper';

  // Attempt live Gemini Google Search grounding (fast timeout so UI stays snappy)
  if (process.env.GEMINI_API_KEY) {
    try {
      const groundingPromise = ai.interactions.create({
        model: FAST_MODEL,
        input: `Find official ICSE Class 10 ${subjectName} ${year} ${label} links on cisce.org. List only verified pages or PDF links actually returned by search. Do not invent URLs or exam questions.`,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      // Prevent unhandled rejection if the timeout wins the race
      groundingPromise.catch(() => {});

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Search grounding timed out')), 9000);
      });

      const interaction = await Promise.race([groundingPromise, timeoutPromise]).finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });

      const citedMap = new Map<string, { title: string; url: string; description: string; isOfficialCisce: boolean; kind: 'grounded' }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of (step as { content?: Array<{ type: string; annotations?: Array<{ type: string; url?: string; title?: string }> }> }).content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && isSafeExternalHttpsUrl(ann.url)) {
                  const isOfficial = new URL(ann.url).hostname.toLowerCase().endsWith('cisce.org');
                  if (!citedMap.has(ann.url)) {
                    citedMap.set(ann.url, {
                      title: ann.title || ann.url,
                      url: ann.url,
                      description: isOfficial ? 'Live result from official cisce.org' : 'Live web result',
                      isOfficialCisce: isOfficial,
                      kind: 'grounded',
                    });
                  }
                }
              }
            }
          }
        }
      }

      const groundedSources = Array.from(citedMap.values());
      if (groundedSources.length > 0) {
        res.json({
          mode: 'live_grounded',
          note: `Found ${groundedSources.length} live web result(s) for ICSE Class 10 ${subjectName} (${year}). Always verify that downloads originate from cisce.org.`,
          summary: interaction.output_text?.trim() || '',
          links: [...groundedSources, ...fallbackLinks.slice(0, 3)],
        });
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[PYQ Search Grounding fallback]', msg.slice(0, 180));
    }
  }

  res.json({
    mode: 'official_directory',
    note: 'Direct automated scraping of cisce.org is blocked by Cloudflare browser verification (HTTP 403), and live search grounding is unavailable on the current API quota. Use the verified official CISCE links below to open the PDF in your browser, then upload it or paste any direct PDF URL to analyze it here.',
    summary: '',
    links: fallbackLinks,
  });
});

// 9. Import & Analyze a Direct PDF/Document URL (SSRF-safe)
const importUrlSchema = z.object({
  url: z.string().url().max(1000),
  subjectName: z.string().min(1).max(100),
  year: z.number().int().min(2000).max(2035),
  category: z.enum(['pyq', 'specimen', 'mock', 'syllabus', 'notes']),
  title: z.string().max(160).optional(),
});

app.post('/api/pyq/import-url', async (req, res) => {
  const parsed = importUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid HTTPS URL.' });
    return;
  }

  const { url, subjectName, year, category, title } = parsed.data;
  if (!isSafeExternalHttpsUrl(url)) {
    res.status(400).json({ error: 'Only public HTTPS URLs are allowed.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const fetchResp = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; StudyPilotAI/1.0)',
        Accept: 'application/pdf,text/plain,text/html;q=0.9,*/*;q=0.8',
      },
    });

    if (fetchResp.status === 403 || fetchResp.headers.get('cf-mitigated') === 'challenge') {
      res.status(422).json({
        error:
          'This site uses browser bot protection (Cloudflare/403) and blocks direct server downloads. Please open the link in your browser, download the PDF, and upload it using "Upload PDF/TXT" below.',
      });
      return;
    }

    if (!fetchResp.ok) {
      res.status(422).json({
        error: `Could not fetch URL (HTTP ${fetchResp.status}). Check that it is a public link or upload the PDF manually.`,
      });
      return;
    }

    // Re-check final URL after redirects for SSRF safety
    if (fetchResp.url && !isSafeExternalHttpsUrl(fetchResp.url)) {
      res.status(400).json({ error: 'Redirect target is not a public HTTPS URL.' });
      return;
    }

    const contentType = (fetchResp.headers.get('content-type') || '').toLowerCase();
    const isPdf = contentType.includes('application/pdf') || url.toLowerCase().split('?')[0].endsWith('.pdf');
    const fileName = (() => {
      try {
        const parts = new URL(url).pathname.split('/').filter(Boolean);
        return (parts[parts.length - 1] || `${subjectName}-${year}.pdf`).slice(0, 120);
      } catch {
        return `${subjectName}-${year}.pdf`;
      }
    })();

    const arrayBuf = await fetchResp.arrayBuffer();
    clearTimeout(timer);
    if (arrayBuf.byteLength > 9 * 1024 * 1024) {
      res.status(413).json({ error: 'Remote file exceeds 9 MB limit. Download and split/upload manually.' });
      return;
    }
    if (arrayBuf.byteLength === 0) {
      res.status(422).json({ error: 'The URL returned an empty file.' });
      return;
    }

    const promptText = `Analyze this fetched ICSE Class 10 ${category.toUpperCase()} document for ${subjectName} (${year}), filename "${fileName}".
STRICT RULE: Only report themes, question types, and sections actually visible in this document. Do NOT invent board questions.`;

    let inputPayload: string | Array<{ type: 'document'; mime_type: 'application/pdf'; data: string } | { type: 'text'; text: string }>;

    if (isPdf) {
      const base64Data = Buffer.from(arrayBuf).toString('base64');
      inputPayload = [
        { type: 'document', mime_type: 'application/pdf', data: base64Data },
        { type: 'text', text: promptText },
      ];
    } else {
      const rawText = Buffer.from(arrayBuf).toString('utf8');
      if (rawText.includes('cf-chl-') || rawText.includes('challenges.cloudflare.com')) {
        res.status(422).json({
          error:
            'This site returned a Cloudflare verification page instead of the paper. Download the PDF in your browser and upload it below.',
        });
        return;
      }
      const stripped = rawText
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50000);
      if (stripped.length < 40) {
        res.status(422).json({ error: 'No readable question paper content was found at that URL.' });
        return;
      }
      inputPayload = `${promptText}\n\nDocument Content:\n${stripped}`;
    }

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: FAST_MODEL,
        input: inputPayload,
        system_instruction: 'Analyze fetched exam documents strictly from visible content. Return JSON matching the schema.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              repeatedThemes: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'repeatedThemes'],
          },
        },
      }),
    );

    const out = safeParseJson<{ summary: string; repeatedThemes: string[] }>(interaction.output_text, {
      summary: `Fetched from ${fileName}.`,
      repeatedThemes: [],
    });

    res.json({
      title: title?.trim() || `${subjectName} ${year} (${category.toUpperCase()})`,
      fileName,
      summary: out.summary,
      repeatedThemes: out.repeatedThemes || [],
      sourceUrl: url,
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to fetch or analyze URL');
  } finally {
    clearTimeout(timer);
  }
});

// Catch-all for unknown API routes
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyPilot AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
