import { getSeedSubject } from './icseSyllabus';
import {
  clampNum,
  clampStr,
  DATE_PATTERN,
  LIMITS,
  sanitizeId,
  type AiRecommendationDoc,
  type AppDataState,
  type AssessmentDoc,
  type ChatConversationDoc,
  type DailyTaskDoc,
  type JournalEntryDoc,
  type PracticeTestDoc,
  type StudentProfile,
  type SubjectDoc,
  type SyllabusChapterDoc,
  type UploadedDocumentDoc,
} from '../types';
import { getTodayStr } from './plannerEngine';

const STORAGE_KEY = 'studypilot_icse_data_v1';
const LOCAL_OWNER_ID = 'local-student';

function emptyState(): AppDataState {
  return {
    profile: null,
    subjects: [],
    chapters: [],
    tasks: [],
    assessments: [],
    journal: [],
    conversations: [],
    documents: [],
    tests: [],
    recommendations: [],
  };
}

function readState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return {
      profile: parsed.profile ?? null,
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
      journal: Array.isArray(parsed.journal) ? parsed.journal : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      tests: Array.isArray(parsed.tests) ? parsed.tests : [],
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(state: AppDataState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function ensureDate(val: string | undefined): string {
  if (val && DATE_PATTERN.test(val)) return val;
  return getTodayStr();
}

export function loadLocalData(): AppDataState {
  const s = readState();
  return {
    ...s,
    subjects: [...s.subjects].sort((a, b) => a.name.localeCompare(b.name)),
    chapters: [...s.chapters].sort((a, b) => a.subjectName.localeCompare(b.subjectName) || a.name.localeCompare(b.name)),
    tasks: [...s.tasks].sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot)),
    assessments: [...s.assessments].sort((a, b) => b.examDate.localeCompare(a.examDate)),
    journal: [...s.journal].sort((a, b) => b.date.localeCompare(a.date)),
    conversations: [...s.conversations].sort((a, b) => b.id.localeCompare(a.id)),
    documents: [...s.documents].sort((a, b) => b.year - a.year || a.subjectName.localeCompare(b.subjectName)),
    tests: [...s.tests].sort((a, b) => b.id.localeCompare(a.id)),
    recommendations: [...s.recommendations].sort((a, b) => b.id.localeCompare(a.id)),
  };
}

export function clearLocalData(): AppDataState {
  localStorage.removeItem(STORAGE_KEY);
  return emptyState();
}

export function saveLocalProfile(
  input: Omit<StudentProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  const cleanSelected = Array.from(
    new Set(input.selectedSubjects.map((s) => clampStr(s, LIMITS.SUBJECT_NAME)).filter(Boolean)),
  ).slice(0, 25);

  state.profile = {
    ownerId: LOCAL_OWNER_ID,
    name: clampStr(input.name || 'Student', LIMITS.NAME),
    email: clampStr(input.email || '', LIMITS.EMAIL),
    classLevel: 10,
    board: 'ICSE',
    examYear: clampNum(Math.round(input.examYear), 2024, 2035),
    examStartDate: ensureDate(input.examStartDate),
    schoolName: clampStr(input.schoolName || '', LIMITS.SCHOOL),
    dailyStudyHours: clampNum(Number(input.dailyStudyHours) || 3, 0.5, 16),
    preferredTimings: (input.preferredTimings || ['Morning', 'Afternoon', 'Evening']).slice(0, 10),
    currentPerformance: clampStr(input.currentPerformance || '', 60),
    strongSubjects: (input.strongSubjects || []).slice(0, 25),
    weakSubjects: (input.weakSubjects || []).slice(0, 25),
    selectedSubjects: cleanSelected.length > 0 ? cleanSelected : ['Mathematics'],
    targetPercentage: clampNum(Number(input.targetPercentage) || 90, 35, 100),
    tuitionSchedule: clampStr(input.tuitionSchedule || '', LIMITS.SCHEDULE),
    schoolSchedule: clampStr(input.schoolSchedule || '', LIMITS.SCHEDULE),
    weeklyHolidays: (input.weeklyHolidays || []).slice(0, 7),
    onboardingComplete: Boolean(input.onboardingComplete),
    darkMode: Boolean(input.darkMode),
  };

  writeState(state);
  return loadLocalData();
}

export function saveLocalDarkMode(darkMode: boolean): void {
  const state = readState();
  if (!state.profile) return;
  state.profile.darkMode = darkMode;
  writeState(state);
}

export function seedLocalSubjectsAndSyllabus(
  subjectNames: string[],
  examYear: number,
): AppDataState {
  const state = readState();
  const existingSet = new Set(state.subjects.map((s) => s.name.toLowerCase()));

  for (const name of subjectNames) {
    if (existingSet.has(name.toLowerCase())) continue;
    const seed = getSeedSubject(name);
    const subjectId = sanitizeId(name);

    const subjectDoc: SubjectDoc = {
      id: subjectId,
      ownerId: LOCAL_OWNER_ID,
      name: clampStr(name, LIMITS.SUBJECT_NAME),
      category: seed?.category ?? 'optional',
      syllabusSource: seed ? 'official' : 'custom',
      syllabusYear: clampNum(examYear, 2024, 2035),
      notes: seed
        ? 'Standard CISCE framework. Verify against your school’s official PDF syllabus for your exam year.'
        : 'Custom subject added by student.',
    };
    state.subjects.push(subjectDoc);
    existingSet.add(name.toLowerCase());

    if (seed) {
      seed.chapters.forEach((ch, idx) => {
        const chId = sanitizeId(`${subjectId}-${idx + 1}-${ch.name}`).slice(0, 100);
        if (state.chapters.some((c) => c.id === chId)) return;
        state.chapters.push({
          id: chId,
          ownerId: LOCAL_OWNER_ID,
          subjectId,
          subjectName: clampStr(name, LIMITS.SUBJECT_NAME),
          name: clampStr(ch.name, LIMITS.CHAPTER_NAME),
          topics: ch.topics.slice(0, LIMITS.MAX_TOPICS),
          completionPercent: 0,
          status: 'Not Started',
          confidence: 3,
          questionsPractised: 0,
          difficulty: ch.difficulty,
          personalNotes: '',
          sourceType: 'official',
        });
      });
    }
  }

  writeState(state);
  return loadLocalData();
}

export function addLocalChapter(
  chapter: Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  const id = `${sanitizeId(chapter.subjectId)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`.slice(0, 100);
  state.chapters.push({
    ...chapter,
    id,
    ownerId: LOCAL_OWNER_ID,
    subjectId: sanitizeId(chapter.subjectId),
    subjectName: clampStr(chapter.subjectName, LIMITS.SUBJECT_NAME),
    name: clampStr(chapter.name, LIMITS.CHAPTER_NAME),
    topics: chapter.topics.slice(0, LIMITS.MAX_TOPICS),
    completionPercent: clampNum(chapter.completionPercent, 0, 100),
    confidence: clampNum(Math.round(chapter.confidence), 1, 5),
    questionsPractised: Math.max(0, Math.round(chapter.questionsPractised || 0)),
    personalNotes: clampStr(chapter.personalNotes || '', LIMITS.NOTES),
  });
  writeState(state);
  return loadLocalData();
}

export function updateLocalChapter(
  chapterId: string,
  patch: Partial<Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'subjectId' | 'subjectName' | 'createdAt' | 'updatedAt'>>,
): AppDataState {
  const state = readState();
  state.chapters = state.chapters.map((c) =>
    c.id === chapterId ? { ...c, ...patch } : c,
  );
  writeState(state);
  return loadLocalData();
}

export function deleteLocalChapter(chapterId: string): AppDataState {
  const state = readState();
  state.chapters = state.chapters.filter((c) => c.id !== chapterId);
  writeState(state);
  return loadLocalData();
}

export function replaceLocalTasks(
  oldIdsToDelete: string[],
  newTasks: Array<Omit<DailyTaskDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): AppDataState {
  const state = readState();
  const delSet = new Set(oldIdsToDelete);
  state.tasks = state.tasks.filter((t) => !delSet.has(t.id));

  newTasks.forEach((t, i) => {
    state.tasks.push({
      ...t,
      id: `task-${t.date}-${Date.now()}-${i}`,
      ownerId: LOCAL_OWNER_ID,
      date: ensureDate(t.date),
      durationMinutes: clampNum(Math.round(t.durationMinutes), 5, 360),
    });
  });

  writeState(state);
  return loadLocalData();
}

export function updateLocalTask(
  taskId: string,
  patch: Partial<Pick<DailyTaskDoc, 'date' | 'slot' | 'completed' | 'skipped' | 'rescheduledFromDate' | 'rationale'>>,
): AppDataState {
  const state = readState();
  state.tasks = state.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t));
  writeState(state);
  return loadLocalData();
}

export function addLocalAssessment(
  input: Omit<AssessmentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  const maxMarks = clampNum(Number(input.maxMarks) || 100, 1, 1000);
  state.assessments.push({
    ...input,
    id: `as-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ownerId: LOCAL_OWNER_ID,
    examDate: ensureDate(input.examDate),
    maxMarks,
    marksObtained: clampNum(Number(input.marksObtained) || 0, 0, maxMarks),
  });
  writeState(state);
  return loadLocalData();
}

export function deleteLocalAssessment(id: string): AppDataState {
  const state = readState();
  state.assessments = state.assessments.filter((a) => a.id !== id);
  writeState(state);
  return loadLocalData();
}

export function addLocalJournalEntry(
  input: Omit<JournalEntryDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  state.journal.push({
    ...input,
    id: `jr-${input.date}-${Date.now()}`,
    ownerId: LOCAL_OWNER_ID,
    date: ensureDate(input.date),
    studyHours: clampNum(Number(input.studyHours) || 0, 0, 24),
    productivityRating: clampNum(Math.round(input.productivityRating || 3), 1, 5),
  });
  writeState(state);
  return loadLocalData();
}

export function deleteLocalJournalEntry(id: string): AppDataState {
  const state = readState();
  state.journal = state.journal.filter((j) => j.id !== id);
  writeState(state);
  return loadLocalData();
}

export function saveLocalConversation(
  convId: string | null,
  payload: Omit<ChatConversationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): { id: string; state: AppDataState } {
  const state = readState();
  const id = convId || `conv-${Date.now()}`;
  const safeConv: ChatConversationDoc = {
    id,
    ownerId: LOCAL_OWNER_ID,
    title: clampStr(payload.title || 'New Doubt Thread', LIMITS.CHAT_TITLE),
    subjectName: clampStr(payload.subjectName, LIMITS.SUBJECT_NAME),
    style: payload.style,
    messages: payload.messages.slice(-LIMITS.MAX_MESSAGES),
  };

  const idx = state.conversations.findIndex((c) => c.id === id);
  if (idx >= 0) {
    state.conversations[idx] = safeConv;
  } else {
    state.conversations.push(safeConv);
  }
  writeState(state);
  return { id, state: loadLocalData() };
}

export function deleteLocalConversation(id: string): AppDataState {
  const state = readState();
  state.conversations = state.conversations.filter((c) => c.id !== id);
  writeState(state);
  return loadLocalData();
}

export function addLocalDocument(
  input: Omit<UploadedDocumentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  state.documents.push({
    ...input,
    id: `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ownerId: LOCAL_OWNER_ID,
    title: clampStr(input.title, LIMITS.DOC_TITLE),
    extractedSummary: clampStr(input.extractedSummary || 'Uploaded successfully.', LIMITS.DOC_SUMMARY),
    repeatedThemes: (input.repeatedThemes || []).slice(0, 30),
  });
  writeState(state);
  return loadLocalData();
}

export function updateLocalDocumentScore(
  docId: string,
  attempted: boolean,
  scoreObtained: number,
  maxScore: number,
): AppDataState {
  const state = readState();
  state.documents = state.documents.map((d) =>
    d.id === docId
      ? {
          ...d,
          attempted,
          scoreObtained: clampNum(scoreObtained, 0, 1000),
          maxScore: clampNum(maxScore, 1, 1000),
        }
      : d,
  );
  writeState(state);
  return loadLocalData();
}

export function deleteLocalDocument(id: string): AppDataState {
  const state = readState();
  state.documents = state.documents.filter((d) => d.id !== id);
  writeState(state);
  return loadLocalData();
}

export function createLocalPracticeTest(
  input: Omit<PracticeTestDoc, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
): { id: string; state: AppDataState } {
  const state = readState();
  const id = `test-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  state.tests.push({
    ...input,
    id,
    ownerId: LOCAL_OWNER_ID,
    status: 'in_progress',
    questions: input.questions.slice(0, 40),
  });
  writeState(state);
  return { id, state: loadLocalData() };
}

export function completeLocalPracticeTest(
  testId: string,
  payload: Pick<PracticeTestDoc, 'marksObtained' | 'evaluationSummary' | 'studentAnswers' | 'feedbackItems'>,
): AppDataState {
  const state = readState();
  state.tests = state.tests.map((t) =>
    t.id === testId
      ? {
          ...t,
          status: 'completed',
          marksObtained: clampNum(Number(payload.marksObtained) || 0, 0, 200),
          evaluationSummary: clampStr(payload.evaluationSummary || '', 4000),
          studentAnswers: payload.studentAnswers || {},
          feedbackItems: (payload.feedbackItems || []).slice(0, 40),
        }
      : t,
  );
  writeState(state);
  return loadLocalData();
}

export function addLocalRecommendation(
  input: Omit<AiRecommendationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): AppDataState {
  const state = readState();
  state.recommendations.push({
    ...input,
    id: `rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ownerId: LOCAL_OWNER_ID,
    question: clampStr(input.question || '', 500),
    responseMarkdown: clampStr(input.responseMarkdown, LIMITS.REC_MARKDOWN),
    focusSubjects: (input.focusSubjects || []).slice(0, 20),
  });
  writeState(state);
  return loadLocalData();
}
