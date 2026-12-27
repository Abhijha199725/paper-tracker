import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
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

function ensureDate(val: string | undefined): string {
  if (val && DATE_PATTERN.test(val)) return val;
  return getTodayStr();
}

export async function loadAllStudentData(uid: string): Promise<AppDataState> {
  const empty: AppDataState = {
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

  try {
    const profileRef = doc(db, 'users', uid);
    const profileSnap = await getDoc(profileRef);
    if (!profileSnap.exists()) {
      return empty;
    }
    const profile = profileSnap.data() as StudentProfile;

    const loadSub = async <T>(subName: string, maxRows = 250): Promise<T[]> => {
      const path = `users/${uid}/${subName}`;
      try {
        const q = query(collection(db, path), where('ownerId', '==', uid), limit(maxRows));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    };

    const [
      subjects,
      chapters,
      tasks,
      assessments,
      journal,
      conversations,
      documents,
      tests,
      recommendations,
    ] = await Promise.all([
      loadSub<SubjectDoc>('subjects', 30),
      loadSub<SyllabusChapterDoc>('chapters', 250),
      loadSub<DailyTaskDoc>('tasks', 200),
      loadSub<AssessmentDoc>('assessments', 150),
      loadSub<JournalEntryDoc>('journal', 100),
      loadSub<ChatConversationDoc>('conversations', 40),
      loadSub<UploadedDocumentDoc>('documents', 60),
      loadSub<PracticeTestDoc>('tests', 40),
      loadSub<AiRecommendationDoc>('recommendations', 30),
    ]);

    return {
      profile,
      subjects: subjects.sort((a, b) => a.name.localeCompare(b.name)),
      chapters: chapters.sort((a, b) => a.subjectName.localeCompare(b.subjectName) || a.name.localeCompare(b.name)),
      tasks: tasks.sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot)),
      assessments: assessments.sort((a, b) => b.examDate.localeCompare(a.examDate)),
      journal: journal.sort((a, b) => b.date.localeCompare(a.date)),
      conversations: conversations.sort((a, b) => b.title.localeCompare(a.title)),
      documents: documents.sort((a, b) => b.year - a.year || a.subjectName.localeCompare(b.subjectName)),
      tests,
      recommendations,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveStudentProfile(
  uid: string,
  input: Omit<StudentProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isCreate: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  const cleanSelected = Array.from(new Set(input.selectedSubjects.map((s) => clampStr(s, LIMITS.SUBJECT_NAME)).filter(Boolean))).slice(0, 25);

  const baseData: Record<string, unknown> = {
    name: clampStr(input.name || 'Student', LIMITS.NAME),
    email: clampStr(input.email || '', LIMITS.EMAIL),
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
    updatedAt: serverTimestamp(),
  };

  try {
    if (isCreate) {
      await setDoc(doc(db, 'users', uid), {
        ownerId: uid,
        classLevel: 10,
        board: 'ICSE',
        ...baseData,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), baseData);
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateProfileDarkMode(uid: string, darkMode: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      darkMode,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function seedSubjectsAndSyllabus(
  uid: string,
  subjectNames: string[],
  examYear: number,
  existingSubjectNames: string[],
): Promise<void> {
  const existingSet = new Set(existingSubjectNames.map((n) => n.toLowerCase()));
  const toSeed = subjectNames.filter((n) => !existingSet.has(n.toLowerCase()));
  if (toSeed.length === 0) return;

  try {
    let batch = writeBatch(db);
    let opCount = 0;

    const commitIfFull = async () => {
      if (opCount >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opCount = 0;
      }
    };

    for (const name of toSeed) {
      const seed = getSeedSubject(name);
      const subjectId = sanitizeId(name);
      const subjectRef = doc(db, `users/${uid}/subjects`, subjectId);
      batch.set(subjectRef, {
        ownerId: uid,
        name: clampStr(name, LIMITS.SUBJECT_NAME),
        category: seed?.category ?? 'optional',
        syllabusSource: seed ? 'official' : 'custom',
        syllabusYear: clampNum(examYear, 2024, 2035),
        notes: seed
          ? 'Standard CISCE framework. Verify against your school’s official PDF syllabus for your exam year.'
          : 'Custom subject added by student.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      opCount++;
      await commitIfFull();

      if (seed) {
        for (let i = 0; i < seed.chapters.length; i++) {
          const ch = seed.chapters[i];
          const chId = sanitizeId(`${subjectId}-${i + 1}-${ch.name}`).slice(0, 100);
          const chRef = doc(db, `users/${uid}/chapters`, chId);
          batch.set(chRef, {
            ownerId: uid,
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
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          opCount++;
          await commitIfFull();
        }
      }
    }

    if (opCount > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/chapters`);
  }
}

export async function addChapter(
  uid: string,
  chapter: Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const chId = `${sanitizeId(chapter.subjectId)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`.slice(0, 100);
  const path = `users/${uid}/chapters/${chId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      subjectId: sanitizeId(chapter.subjectId),
      subjectName: clampStr(chapter.subjectName, LIMITS.SUBJECT_NAME),
      name: clampStr(chapter.name, LIMITS.CHAPTER_NAME),
      topics: chapter.topics.slice(0, LIMITS.MAX_TOPICS),
      completionPercent: clampNum(chapter.completionPercent, 0, 100),
      status: chapter.status,
      dateStarted: chapter.dateStarted || '',
      dateCompleted: chapter.dateCompleted || '',
      confidence: clampNum(Math.round(chapter.confidence), 1, 5),
      lastRevisionDate: chapter.lastRevisionDate || '',
      questionsPractised: Math.max(0, Math.round(chapter.questionsPractised || 0)),
      difficulty: chapter.difficulty,
      personalNotes: clampStr(chapter.personalNotes || '', LIMITS.NOTES),
      sourceType: chapter.sourceType,
      ...(typeof chapter.testScore === 'number' ? { testScore: clampNum(chapter.testScore, 0, 100) } : {}),
      ...(typeof chapter.accuracyPercent === 'number' ? { accuracyPercent: clampNum(chapter.accuracyPercent, 0, 100) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateChapter(
  uid: string,
  chapterId: string,
  patch: Partial<Omit<SyllabusChapterDoc, 'id' | 'ownerId' | 'subjectId' | 'subjectName' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `users/${uid}/chapters/${chapterId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) clean.name = clampStr(patch.name, LIMITS.CHAPTER_NAME);
  if (patch.topics !== undefined) clean.topics = patch.topics.slice(0, LIMITS.MAX_TOPICS);
  if (patch.completionPercent !== undefined) clean.completionPercent = clampNum(patch.completionPercent, 0, 100);
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.dateStarted !== undefined) clean.dateStarted = patch.dateStarted.slice(0, 20);
  if (patch.dateCompleted !== undefined) clean.dateCompleted = patch.dateCompleted.slice(0, 20);
  if (patch.confidence !== undefined) clean.confidence = clampNum(Math.round(patch.confidence), 1, 5);
  if (patch.lastRevisionDate !== undefined) clean.lastRevisionDate = patch.lastRevisionDate.slice(0, 20);
  if (patch.testScore !== undefined) clean.testScore = clampNum(patch.testScore, 0, 100);
  if (patch.questionsPractised !== undefined) clean.questionsPractised = Math.max(0, Math.round(patch.questionsPractised));
  if (patch.accuracyPercent !== undefined) clean.accuracyPercent = clampNum(patch.accuracyPercent, 0, 100);
  if (patch.difficulty !== undefined) clean.difficulty = patch.difficulty;
  if (patch.personalNotes !== undefined) clean.personalNotes = clampStr(patch.personalNotes, LIMITS.NOTES);
  if (patch.sourceType !== undefined) clean.sourceType = patch.sourceType;

  try {
    await updateDoc(doc(db, path), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteChapter(uid: string, chapterId: string): Promise<void> {
  const path = `users/${uid}/chapters/${chapterId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function replaceTasksBatch(
  uid: string,
  oldTaskIdsToDelete: string[],
  newTasks: Array<Omit<DailyTaskDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  try {
    let batch = writeBatch(db);
    let count = 0;

    const flush = async () => {
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };

    for (const oldId of oldTaskIdsToDelete) {
      batch.delete(doc(db, `users/${uid}/tasks`, oldId));
      count++;
      await flush();
    }

    for (let i = 0; i < newTasks.length; i++) {
      const t = newTasks[i];
      const taskId = `task-${t.date}-${Date.now()}-${i}`;
      batch.set(doc(db, `users/${uid}/tasks`, taskId), {
        ownerId: uid,
        date: ensureDate(t.date),
        slot: clampStr(t.slot, 40),
        subjectId: t.subjectId ? sanitizeId(t.subjectId) : '',
        subjectName: clampStr(t.subjectName, LIMITS.SUBJECT_NAME),
        chapterId: t.chapterId ? sanitizeId(t.chapterId) : '',
        chapterName: clampStr(t.chapterName, LIMITS.CHAPTER_NAME),
        activity: clampStr(t.activity, 120),
        durationMinutes: clampNum(Math.round(t.durationMinutes), 5, 360),
        priority: t.priority,
        phase: clampStr(t.phase, 80),
        rationale: clampStr(t.rationale || '', 400),
        completed: Boolean(t.completed),
        skipped: Boolean(t.skipped),
        rescheduledFromDate: t.rescheduledFromDate || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await flush();
    }

    if (count > 0) await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/tasks`);
  }
}

export async function updateTask(
  uid: string,
  taskId: string,
  patch: Partial<Pick<DailyTaskDoc, 'date' | 'slot' | 'completed' | 'skipped' | 'rescheduledFromDate' | 'rationale'>>,
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addAssessment(
  uid: string,
  input: Omit<AssessmentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = `as-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const path = `users/${uid}/assessments/${id}`;
  const maxMarks = clampNum(Number(input.maxMarks) || 100, 1, 1000);
  const marksObtained = clampNum(Number(input.marksObtained) || 0, 0, maxMarks);
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      subjectId: input.subjectId ? sanitizeId(input.subjectId) : '',
      subjectName: clampStr(input.subjectName, LIMITS.SUBJECT_NAME),
      chapterId: input.chapterId ? sanitizeId(input.chapterId) : '',
      chapterName: clampStr(input.chapterName || '', LIMITS.CHAPTER_NAME),
      title: clampStr(input.title, 160),
      examType: input.examType,
      examDate: ensureDate(input.examDate),
      maxMarks,
      marksObtained,
      timeTakenMinutes: clampNum(Math.round(input.timeTakenMinutes || 30), 1, 600),
      questionsAttempted: Math.max(0, Math.round(input.questionsAttempted || 0)),
      questionsCorrect: Math.max(0, Math.round(input.questionsCorrect || 0)),
      questionsIncorrect: Math.max(0, Math.round(input.questionsIncorrect || 0)),
      questionsUnanswered: Math.max(0, Math.round(input.questionsUnanswered || 0)),
      isAiEvaluated: Boolean(input.isAiEvaluated),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteAssessment(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/assessments/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addJournalEntry(
  uid: string,
  input: Omit<JournalEntryDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = `jr-${input.date}-${Date.now()}`;
  const path = `users/${uid}/journal/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      date: ensureDate(input.date),
      studied: clampStr(input.studied, LIMITS.JOURNAL),
      understood: clampStr(input.understood || '', LIMITS.JOURNAL),
      difficult: clampStr(input.difficult || '', LIMITS.JOURNAL),
      needsRevision: clampStr(input.needsRevision || '', LIMITS.JOURNAL),
      unsolvedQuestions: clampStr(input.unsolvedQuestions || '', LIMITS.JOURNAL),
      studyHours: clampNum(Number(input.studyHours) || 0, 0, 24),
      productivityRating: clampNum(Math.round(input.productivityRating || 3), 1, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteJournalEntry(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/journal/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveConversation(
  uid: string,
  convId: string | null,
  payload: Omit<ChatConversationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = convId || `conv-${Date.now()}`;
  const path = `users/${uid}/conversations/${id}`;
  const safeMessages = payload.messages.slice(-LIMITS.MAX_MESSAGES).map((m) => ({
    role: m.role,
    content: clampStr(m.content, 8000),
    timestamp: m.timestamp,
  }));
  try {
    if (!convId) {
      await setDoc(doc(db, path), {
        ownerId: uid,
        title: clampStr(payload.title || 'New Doubt Thread', LIMITS.CHAT_TITLE),
        subjectName: clampStr(payload.subjectName, LIMITS.SUBJECT_NAME),
        style: payload.style,
        messages: safeMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, path), {
        title: clampStr(payload.title, LIMITS.CHAT_TITLE),
        subjectName: clampStr(payload.subjectName, LIMITS.SUBJECT_NAME),
        style: payload.style,
        messages: safeMessages,
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, convId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteConversation(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/conversations/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addDocumentRecord(
  uid: string,
  input: Omit<UploadedDocumentDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const path = `users/${uid}/documents/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      title: clampStr(input.title, LIMITS.DOC_TITLE),
      category: input.category,
      subjectName: clampStr(input.subjectName, LIMITS.SUBJECT_NAME),
      year: clampNum(Math.round(input.year), 2000, 2035),
      fileName: clampStr(input.fileName, 200),
      extractedSummary: clampStr(input.extractedSummary || 'Uploaded successfully.', LIMITS.DOC_SUMMARY),
      extractedChaptersCount: Math.max(0, Math.round(input.extractedChaptersCount || 0)),
      repeatedThemes: (input.repeatedThemes || []).slice(0, 30),
      attempted: Boolean(input.attempted),
      ...(typeof input.scoreObtained === 'number' ? { scoreObtained: clampNum(input.scoreObtained, 0, 1000) } : {}),
      ...(typeof input.maxScore === 'number' ? { maxScore: clampNum(input.maxScore, 1, 1000) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDocumentScore(
  uid: string,
  docId: string,
  attempted: boolean,
  scoreObtained: number,
  maxScore: number,
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, path), {
      attempted,
      scoreObtained: clampNum(scoreObtained, 0, 1000),
      maxScore: clampNum(maxScore, 1, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentRecord(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/documents/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createPracticeTest(
  uid: string,
  input: Omit<PracticeTestDoc, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = `test-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const path = `users/${uid}/tests/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      subjectName: clampStr(input.subjectName, LIMITS.SUBJECT_NAME),
      chapterName: clampStr(input.chapterName, LIMITS.CHAPTER_NAME),
      difficulty: input.difficulty,
      testType: clampStr(input.testType, 80),
      timeLimitMinutes: clampNum(Math.round(input.timeLimitMinutes), 5, 240),
      maxMarks: clampNum(Number(input.maxMarks), 1, 200),
      questions: input.questions.slice(0, 40),
      status: 'in_progress',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function completePracticeTest(
  uid: string,
  testId: string,
  payload: Pick<PracticeTestDoc, 'marksObtained' | 'evaluationSummary' | 'studentAnswers' | 'feedbackItems'>,
): Promise<void> {
  const path = `users/${uid}/tests/${testId}`;
  try {
    await updateDoc(doc(db, path), {
      status: 'completed',
      marksObtained: clampNum(Number(payload.marksObtained) || 0, 0, 200),
      evaluationSummary: clampStr(payload.evaluationSummary || '', 4000),
      studentAnswers: payload.studentAnswers || {},
      feedbackItems: (payload.feedbackItems || []).slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveRecommendation(
  uid: string,
  input: Omit<AiRecommendationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = `rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const path = `users/${uid}/recommendations/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      type: input.type,
      question: clampStr(input.question || '', 500),
      responseMarkdown: clampStr(input.responseMarkdown, LIMITS.REC_MARKDOWN),
      focusSubjects: (input.focusSubjects || []).slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
