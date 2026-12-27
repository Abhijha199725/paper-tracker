import type { Timestamp } from 'firebase/firestore';

export type ChapterStatus =
  | 'Not Started'
  | 'Currently Studying'
  | 'Completed'
  | 'Revision Required'
  | 'Test Pending'
  | 'Mastered';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type SubjectCategory = 'core' | 'optional';
export type SyllabusSource = 'official' | 'uploaded' | 'custom';
export type ChapterSource = 'official' | 'uploaded' | 'practice';
export type ExamType =
  | 'School Exam'
  | 'Unit Test'
  | 'Class Test'
  | 'Chapter Assessment'
  | 'Pre-Board'
  | 'Mock Exam'
  | 'Practice Test';

export type ChatStyle = 'Simple English' | 'Detailed English' | 'Hinglish';
export type DocumentCategory = 'syllabus' | 'pyq' | 'specimen' | 'mock' | 'notes';

export type NavSection =
  | 'home'
  | 'syllabus'
  | 'planner'
  | 'analytics'
  | 'mentor'
  | 'chatbot'
  | 'tests'
  | 'pyq'
  | 'journal'
  | 'parent'
  | 'settings';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const LIMITS = {
  NAME: 120,
  SCHOOL: 160,
  EMAIL: 200,
  SCHEDULE: 400,
  SUBJECT_NAME: 100,
  CHAPTER_NAME: 160,
  NOTES: 3000,
  JOURNAL: 2000,
  CHAT_TITLE: 140,
  DOC_TITLE: 160,
  DOC_SUMMARY: 6000,
  REC_MARKDOWN: 12000,
  MAX_TOPICS: 60,
  MAX_MESSAGES: 100,
} as const;

export function sanitizeId(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `item-${Date.now()}`;
}

export function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export interface StudentProfile {
  ownerId: string;
  name: string;
  email?: string;
  classLevel: 10;
  board: 'ICSE';
  examYear: number;
  examStartDate: string; // YYYY-MM-DD
  schoolName?: string;
  dailyStudyHours: number;
  preferredTimings?: string[];
  currentPerformance?: string;
  strongSubjects?: string[];
  weakSubjects?: string[];
  selectedSubjects: string[];
  targetPercentage: number;
  tuitionSchedule?: string;
  schoolSchedule?: string;
  weeklyHolidays?: string[];
  onboardingComplete: boolean;
  darkMode?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubjectDoc {
  id: string;
  ownerId: string;
  name: string;
  category: SubjectCategory;
  syllabusSource: SyllabusSource;
  syllabusYear: number;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SyllabusChapterDoc {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  name: string;
  topics: string[];
  completionPercent: number;
  status: ChapterStatus;
  dateStarted?: string;
  dateCompleted?: string;
  confidence: number; // 1-5
  lastRevisionDate?: string;
  testScore?: number;
  questionsPractised: number;
  accuracyPercent?: number;
  difficulty: DifficultyLevel;
  personalNotes?: string;
  sourceType: ChapterSource;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DailyTaskDoc {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  slot: string;
  subjectId?: string;
  subjectName: string;
  chapterId?: string;
  chapterName: string;
  activity: string;
  durationMinutes: number;
  priority: PriorityLevel;
  phase: string;
  rationale?: string;
  completed: boolean;
  skipped: boolean;
  rescheduledFromDate?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssessmentDoc {
  id: string;
  ownerId: string;
  subjectId?: string;
  subjectName: string;
  chapterId?: string;
  chapterName?: string;
  title: string;
  examType: ExamType;
  examDate: string; // YYYY-MM-DD
  maxMarks: number;
  marksObtained: number;
  timeTakenMinutes: number;
  questionsAttempted: number;
  questionsCorrect: number;
  questionsIncorrect: number;
  questionsUnanswered: number;
  isAiEvaluated: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JournalEntryDoc {
  id: string;
  ownerId: string;
  date: string;
  studied: string;
  understood?: string;
  difficult?: string;
  needsRevision?: string;
  unsolvedQuestions?: string;
  studyHours: number;
  productivityRating: number; // 1-5
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface ChatConversationDoc {
  id: string;
  ownerId: string;
  title: string;
  subjectName: string;
  style: ChatStyle;
  messages: ChatMessage[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UploadedDocumentDoc {
  id: string;
  ownerId: string;
  title: string;
  category: DocumentCategory;
  subjectName: string;
  year: number;
  fileName: string;
  extractedSummary: string;
  extractedChaptersCount?: number;
  repeatedThemes?: string[];
  attempted?: boolean;
  scoreObtained?: number;
  maxScore?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TestQuestion {
  id: string;
  number: number;
  kind: 'mcq' | 'fill_blank' | 'subjective';
  questionText: string;
  marks: number;
  options?: string[];
  correctAnswer?: string;
  modelAnswer: string;
  markingRubric?: string;
  explanation: string;
}

export interface TestFeedbackItem {
  questionId: string;
  number: number;
  awardedMarks: number;
  maxMarks: number;
  isCorrect: boolean;
  feedback: string;
}

export interface PracticeTestDoc {
  id: string;
  ownerId: string;
  subjectName: string;
  chapterName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Mixed';
  testType: string;
  timeLimitMinutes: number;
  maxMarks: number;
  questions: TestQuestion[];
  status: 'in_progress' | 'completed';
  marksObtained?: number;
  evaluationSummary?: string;
  studentAnswers?: Record<string, string>;
  feedbackItems?: TestFeedbackItem[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiRecommendationDoc {
  id: string;
  ownerId: string;
  type: 'mentor_brief' | 'mentor_qa' | 'parent_observation';
  question?: string;
  responseMarkdown: string;
  focusSubjects?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AppDataState {
  profile: StudentProfile | null;
  subjects: SubjectDoc[];
  chapters: SyllabusChapterDoc[];
  tasks: DailyTaskDoc[];
  assessments: AssessmentDoc[];
  journal: JournalEntryDoc[];
  conversations: ChatConversationDoc[];
  documents: UploadedDocumentDoc[];
  tests: PracticeTestDoc[];
  recommendations: AiRecommendationDoc[];
}
