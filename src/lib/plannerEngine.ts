import { addDays, differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import type {
  AssessmentDoc,
  DailyTaskDoc,
  JournalEntryDoc,
  PriorityLevel,
  StudentProfile,
  SyllabusChapterDoc,
} from '../types';

export interface SubjectMetric {
  name: string;
  chaptersTotal: number;
  chaptersCompleted: number;
  completionPercent: number;
  avgScore: number | null;
  avgAccuracy: number | null;
  revisionPending: number;
  isStrong: boolean;
  isWeak: boolean;
  attentionScore: number; // Higher = needs more focus right now
}

export interface PriorityChapter {
  chapter: SyllabusChapterDoc;
  priority: PriorityLevel;
  score: number;
  reason: string;
}

export interface RevisionReminder {
  chapter: SyllabusChapterDoc;
  daysSinceRevision: number | null;
  urgency: 'Critical' | 'High' | 'Medium';
  reason: string;
}

export function getTodayStr(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function getDaysRemaining(examStartDate: string | undefined): number {
  if (!examStartDate) return 0;
  try {
    const diff = differenceInCalendarDays(parseISO(examStartDate), new Date());
    return Math.max(0, diff);
  } catch {
    return 0;
  }
}

export function getOverallCompletion(chapters: SyllabusChapterDoc[]): number {
  if (chapters.length === 0) return 0;
  const total = chapters.reduce((sum, ch) => sum + (Number(ch.completionPercent) || 0), 0);
  return Math.round(total / chapters.length);
}

export function computeAssessmentPct(a: AssessmentDoc): number {
  if (!a.maxMarks || a.maxMarks <= 0) return 0;
  return Math.round((a.marksObtained / a.maxMarks) * 100);
}

export function computeAssessmentAccuracy(a: AssessmentDoc): number | null {
  if (!a.questionsAttempted || a.questionsAttempted <= 0) return null;
  return Math.round((a.questionsCorrect / a.questionsAttempted) * 100);
}

export function computeSubjectMetrics(
  profile: StudentProfile | null,
  chapters: SyllabusChapterDoc[],
  assessments: AssessmentDoc[],
): SubjectMetric[] {
  const subjectSet = new Set<string>(profile?.selectedSubjects || []);
  for (const ch of chapters) subjectSet.add(ch.subjectName);
  for (const a of assessments) subjectSet.add(a.subjectName);

  const weakSet = new Set(profile?.weakSubjects || []);
  const strongSet = new Set(profile?.strongSubjects || []);

  const metrics: SubjectMetric[] = [];
  for (const name of subjectSet) {
    const subCh = chapters.filter((c) => c.subjectName === name);
    const subAs = assessments.filter((a) => a.subjectName === name);
    const chaptersTotal = subCh.length;
    const chaptersCompleted = subCh.filter(
      (c) => c.status === 'Completed' || c.status === 'Mastered',
    ).length;
    const completionPercent =
      chaptersTotal > 0
        ? Math.round(subCh.reduce((s, c) => s + c.completionPercent, 0) / chaptersTotal)
        : 0;
    const revisionPending = subCh.filter((c) => c.status === 'Revision Required').length;

    const avgScore =
      subAs.length > 0
        ? Math.round(subAs.reduce((s, a) => s + computeAssessmentPct(a), 0) / subAs.length)
        : null;

    const accItems = subAs
      .map(computeAssessmentAccuracy)
      .filter((v): v is number => v !== null);
    const avgAccuracy =
      accItems.length > 0
        ? Math.round(accItems.reduce((s, v) => s + v, 0) / accItems.length)
        : null;

    const isWeak = weakSet.has(name) || (avgScore !== null && avgScore < 60);
    const isStrong = strongSet.has(name) && (avgScore === null || avgScore >= 75);

    // Intelligent Recommendation Score (Module 13):
    // Notice: if completion is 80% AND score is 42%, attentionScore is VERY HIGH!
    const scorePenalty = avgScore !== null ? (100 - avgScore) * 0.65 : 22;
    const completionGap = (100 - completionPercent) * 0.35;
    const weakBonus = weakSet.has(name) ? 14 : 0;
    const revBonus = revisionPending * 4;
    const strongDiscount = isStrong && (avgScore ?? 80) >= 80 ? -12 : 0;

    const attentionScore = Math.max(
      0,
      Math.round(scorePenalty + completionGap + weakBonus + revBonus + strongDiscount),
    );

    metrics.push({
      name,
      chaptersTotal,
      chaptersCompleted,
      completionPercent,
      avgScore,
      avgAccuracy,
      revisionPending,
      isStrong,
      isWeak,
      attentionScore,
    });
  }

  return metrics.sort((a, b) => b.attentionScore - a.attentionScore);
}

export function getPriorityChapters(
  chapters: SyllabusChapterDoc[],
  assessments: AssessmentDoc[],
  profile: StudentProfile | null,
  limitCount = 3,
): PriorityChapter[] {
  if (chapters.length === 0) return [];
  const subMetrics = new Map(
    computeSubjectMetrics(profile, chapters, assessments).map((m) => [m.name, m]),
  );
  const daysLeft = getDaysRemaining(profile?.examStartDate);
  const today = new Date();

  const scored: PriorityChapter[] = chapters.map((ch) => {
    const sub = subMetrics.get(ch.subjectName);
    const chAs = assessments.filter(
      (a) => a.chapterId === ch.id || (a.subjectName === ch.subjectName && a.chapterName === ch.name),
    );
    const latestScore =
      chAs.length > 0
        ? computeAssessmentPct(chAs.sort((a, b) => b.examDate.localeCompare(a.examDate))[0])
        : typeof ch.testScore === 'number'
          ? ch.testScore
          : null;

    let score = 0;
    const reasons: string[] = [];

    if (latestScore !== null && latestScore < 60) {
      score += 48 + (60 - latestScore) * 0.6;
      reasons.push(`low recent test score (${latestScore}%)`);
    } else if (sub && sub.avgScore !== null && sub.avgScore < 60) {
      score += 24;
      reasons.push(`${ch.subjectName} average is ${sub.avgScore}%`);
    }

    if (ch.status === 'Revision Required') {
      score += 34;
      reasons.push('marked for revision');
    } else if (ch.status === 'Test Pending') {
      score += 28;
      reasons.push('test pending');
    } else if (ch.status === 'Currently Studying') {
      score += 22;
      reasons.push(`in progress (${ch.completionPercent}%)`);
    } else if (ch.status === 'Not Started') {
      score += 26;
      reasons.push('not started yet');
    } else if (ch.status === 'Mastered') {
      score -= 22;
    }

    if (ch.confidence <= 2) {
      score += 24;
      reasons.push(`low confidence (${ch.confidence}/5)`);
    } else if (ch.confidence === 3) {
      score += 10;
    }

    if (ch.difficulty === 'Hard') {
      score += 12;
      reasons.push('high difficulty');
    }

    if (ch.lastRevisionDate) {
      try {
        const daysAgo = differenceInCalendarDays(today, parseISO(ch.lastRevisionDate));
        if (daysAgo >= 14 && ch.completionPercent >= 60) {
          score += Math.min(20, Math.round(daysAgo * 0.8));
          reasons.push(`not revised in ${daysAgo} days`);
        }
      } catch {
        // ignore invalid date
      }
    }

    if (sub?.isWeak) {
      score += 15;
    }

    if (daysLeft > 0 && daysLeft <= 25 && ch.completionPercent < 100 && ch.status !== 'Mastered') {
      score += 16;
    }

    const priority: PriorityLevel =
      score >= 62 ? 'Critical' : score >= 40 ? 'High' : score >= 20 ? 'Medium' : 'Low';

    return {
      chapter: ch,
      priority,
      score: Math.round(score),
      reason:
        reasons.length > 0
          ? `Prioritized due to ${reasons.slice(0, 2).join(' and ')}.`
          : 'Recommended for steady maintenance revision.',
    };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount);
}

export function getRevisionReminders(chapters: SyllabusChapterDoc[]): RevisionReminder[] {
  const today = new Date();
  const list: RevisionReminder[] = [];

  for (const ch of chapters) {
    if (ch.status === 'Not Started') continue;
    let daysSince: number | null = null;
    if (ch.lastRevisionDate) {
      try {
        daysSince = Math.max(0, differenceInCalendarDays(today, parseISO(ch.lastRevisionDate)));
      } catch {
        daysSince = null;
      }
    }

    const needsByFlag = ch.status === 'Revision Required';
    const needsByScore = typeof ch.testScore === 'number' && ch.testScore < 65;
    const needsByConf = ch.confidence <= 2;
    const needsByAge = daysSince !== null && daysSince >= 10;

    if (needsByFlag || needsByScore || needsByConf || needsByAge) {
      const urgency: 'Critical' | 'High' | 'Medium' =
        (needsByScore && needsByConf) || (daysSince !== null && daysSince >= 21)
          ? 'Critical'
          : needsByFlag || needsByScore || needsByConf
            ? 'High'
            : 'Medium';

      const parts: string[] = [];
      if (needsByFlag) parts.push('flagged for revision');
      if (needsByScore) parts.push(`test score ${ch.testScore}%`);
      if (needsByConf) parts.push(`confidence ${ch.confidence}/5`);
      if (needsByAge && daysSince !== null) parts.push(`${daysSince} days since last revision`);

      list.push({
        chapter: ch,
        daysSinceRevision: daysSince,
        urgency,
        reason: parts.join(' · '),
      });
    }
  }

  return list.sort((a, b) => {
    const rank = { Critical: 3, High: 2, Medium: 1 };
    return rank[b.urgency] - rank[a.urgency];
  });
}

export interface StudyPhaseInfo {
  name: string;
  description: string;
  daysLeft: number;
}

export function determineStudyPhase(
  daysRemaining: number,
  overallCompletion: number,
): StudyPhaseInfo {
  if (daysRemaining <= 10) {
    return {
      name: 'Final Mock & Targeted Revision',
      description: 'Focus on full-length timed papers, formula sheets, and high-error chapters.',
      daysLeft: daysRemaining,
    };
  }
  if (daysRemaining <= 25 && overallCompletion >= 70) {
    return {
      name: 'PYQ & Specimen Paper Practice',
      description: 'Solve timed past-paper themes, evaluate mistakes, and strengthen weak units.',
      daysLeft: daysRemaining,
    };
  }
  if (overallCompletion >= 80) {
    return {
      name: 'Structured Revision Phase',
      description: 'Consolidate completed chapters, clear pending tests, and close score gaps.',
      daysLeft: daysRemaining,
    };
  }
  return {
    name: 'Syllabus Completion Phase',
    description: 'Complete pending chapters systematically while retaining weekly revision slots.',
    daysLeft: daysRemaining,
  };
}

export type NewTaskPayload = Omit<DailyTaskDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

/**
 * Generates a realistic multi-day adaptive study timetable from today onward (default 7 days),
 * balancing remaining syllabus, assessment scores, weak subjects, confidence, and holidays.
 */
export function generateAdaptiveSchedule(
  profile: StudentProfile,
  chapters: SyllabusChapterDoc[],
  assessments: AssessmentDoc[],
  daysToGenerate = 7,
  startOffsetDays = 0,
): NewTaskPayload[] {
  if (chapters.length === 0) return [];
  const daysRemaining = getDaysRemaining(profile.examStartDate);
  const overallCompletion = getOverallCompletion(chapters);
  const phase = determineStudyPhase(daysRemaining, overallCompletion);
  const ranked = getPriorityChapters(chapters, assessments, profile, chapters.length);

  const totalMinutesPerDay = Math.max(60, Math.round((profile.dailyStudyHours || 3) * 60));
  const holidays = new Set((profile.weeklyHolidays || []).map((d) => d.toLowerCase()));
  const slots =
    profile.preferredTimings && profile.preferredTimings.length > 0
      ? profile.preferredTimings
      : ['Morning', 'Afternoon', 'Evening', 'Night'];

  const tasks: NewTaskPayload[] = [];
  let cursor = 0;

  for (let d = 0; d < daysToGenerate; d++) {
    const dateObj = addDays(new Date(), d + startOffsetDays);
    const dateStr = format(dateObj, 'yyyy-MM-dd');
    const dayName = format(dateObj, 'EEEE').toLowerCase();

    if (holidays.has(dayName)) {
      continue;
    }

    // Decide 2–4 balanced blocks so student is never overloaded
    const maxBlocks = totalMinutesPerDay >= 240 ? 4 : totalMinutesPerDay >= 150 ? 3 : 2;
    const baseDuration = Math.max(30, Math.floor(totalMinutesPerDay / maxBlocks / 15) * 15);
    let remainingMins = totalMinutesPerDay;
    const usedSubjectsToday = new Set<string>();

    for (let b = 0; b < maxBlocks && remainingMins >= 30; b++) {
      // Pick highest priority chapter avoiding duplicate subject on the same day if possible
      let picked = ranked[(cursor + b) % ranked.length];
      for (let attempt = 0; attempt < ranked.length; attempt++) {
        const candidate = ranked[(cursor + attempt) % ranked.length];
        if (!usedSubjectsToday.has(candidate.chapter.subjectName)) {
          picked = candidate;
          cursor = (cursor + attempt + 1) % ranked.length;
          break;
        }
      }
      usedSubjectsToday.add(picked.chapter.subjectName);

      const dur =
        b === maxBlocks - 1
          ? Math.min(90, Math.max(30, remainingMins))
          : Math.min(90, Math.max(30, baseDuration));
      remainingMins -= dur;

      const ch = picked.chapter;
      let activity = 'Concept Study & Notes';
      if (phase.name.includes('Final Mock')) {
        activity = b === 0 ? 'Timed Mock Practice' : 'Targeted Error Review';
      } else if (phase.name.includes('PYQ')) {
        activity = b % 2 === 0 ? 'Past-Paper Theme Practice' : 'Structured Revision';
      } else if (ch.status === 'Revision Required' || (ch.testScore !== undefined && ch.testScore < 60)) {
        activity = 'Problem Solving & Revision';
      } else if (ch.status === 'Test Pending' || ch.completionPercent >= 85) {
        activity = 'Chapter Practice Test';
      } else if (ch.status === 'Mastered') {
        activity = 'Quick Maintenance Revision';
      } else if (ch.status === 'Currently Studying') {
        activity = 'Complete Pending Topics & Questions';
      }

      tasks.push({
        date: dateStr,
        slot: slots[b % slots.length],
        subjectId: ch.subjectId,
        subjectName: ch.subjectName,
        chapterId: ch.id,
        chapterName: ch.name,
        activity,
        durationMinutes: dur,
        priority: picked.priority,
        phase: phase.name,
        rationale: picked.reason,
        completed: false,
        skipped: false,
      });
    }
  }

  return tasks;
}

export function getWeeklyStudyHours(
  tasks: DailyTaskDoc[],
  journal: JournalEntryDoc[],
): number {
  const cutoff = format(subDays(new Date(), 6), 'yyyy-MM-dd');
  const taskMins = tasks
    .filter((t) => t.completed && t.date >= cutoff)
    .reduce((sum, t) => sum + t.durationMinutes, 0);
  const journalHours = journal
    .filter((j) => j.date >= cutoff)
    .reduce((sum, j) => sum + (Number(j.studyHours) || 0), 0);
  // Avoid double counting if both exist; use whichever reflects higher recorded effort
  const fromTasks = Number((taskMins / 60).toFixed(1));
  return Math.max(fromTasks, Number(journalHours.toFixed(1)));
}

export function getDailyHoursSeries(
  tasks: DailyTaskDoc[],
  journal: JournalEntryDoc[],
): Array<{ day: string; date: string; hours: number }> {
  const out: Array<{ day: string; date: string; hours: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = subDays(new Date(), i);
    const dateStr = format(d, 'yyyy-MM-dd');
    const dayLabel = format(d, 'EEE');
    const taskHrs =
      tasks
        .filter((t) => t.completed && t.date === dateStr)
        .reduce((s, t) => s + t.durationMinutes, 0) / 60;
    const jHrs = journal
      .filter((j) => j.date === dateStr)
      .reduce((s, j) => s + (Number(j.studyHours) || 0), 0);
    out.push({
      day: dayLabel,
      date: dateStr,
      hours: Number(Math.max(taskHrs, jHrs).toFixed(1)),
    });
  }
  return out;
}

export function getIndicativeScoreRange(
  assessments: AssessmentDoc[],
): { low: number; high: number; avg: number; sampleSize: number } | null {
  if (assessments.length < 2) return null;
  const pcts = assessments.map(computeAssessmentPct);
  const avg = Math.round(pcts.reduce((s, v) => s + v, 0) / pcts.length);
  const variance =
    pcts.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / pcts.length;
  const spread = Math.max(4, Math.min(10, Math.round(Math.sqrt(variance) * 0.65)));
  return {
    low: Math.max(0, avg - spread),
    high: Math.min(100, avg + spread),
    avg,
    sampleSize: assessments.length,
  };
}
