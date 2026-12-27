import { jsPDF } from 'jspdf';
import { format, subDays } from 'date-fns';
import type { AppDataState } from '../types';
import {
  computeAssessmentPct,
  computeSubjectMetrics,
  getDaysRemaining,
  getOverallCompletion,
  getPriorityChapters,
  getWeeklyStudyHours,
} from './plannerEngine';

export function downloadWeeklyReportPdf(data: AppDataState): void {
  if (!data.profile) return;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 52;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxW = pageWidth - margin * 2;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      y = 50;
    }
  };

  const today = new Date();
  const weekStart = format(subDays(today, 6), 'yyyy-MM-dd');
  const daysLeft = getDaysRemaining(data.profile.examStartDate);
  const overallCompletion = getOverallCompletion(data.chapters);
  const weeklyHours = getWeeklyStudyHours(data.tasks, data.journal);
  const recentTasks = data.tasks.filter((t) => t.date >= weekStart && t.date <= format(today, 'yyyy-MM-dd'));
  const completedTasks = recentTasks.filter((t) => t.completed).length;
  const missedTasks = recentTasks.filter((t) => t.skipped || (!t.completed && t.date < format(today, 'yyyy-MM-dd'))).length;
  const recentAssessments = data.assessments.filter((a) => a.examDate >= weekStart);
  const allAvg =
    data.assessments.length > 0
      ? Math.round(data.assessments.reduce((s, a) => s + computeAssessmentPct(a), 0) / data.assessments.length)
      : null;

  const metrics = computeSubjectMetrics(data.profile, data.chapters, data.assessments);
  const priorities = getPriorityChapters(data.chapters, data.assessments, data.profile, 5);
  const chaptersCompleted = data.chapters.filter((c) => c.status === 'Completed' || c.status === 'Mastered').length;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text('StudyPilot AI — Weekly Progress Report', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${data.profile.name}  ·  ICSE Class 10 (${data.profile.examYear})  ·  Generated ${format(today, 'dd MMM yyyy')}`,
    margin,
    y,
  );
  y += 14;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Summary KPIs
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Weekly Snapshot', margin, y);
  y += 18;

  const kpis = [
    `Days Until Board Exams: ${daysLeft}`,
    `Overall Syllabus Completion: ${overallCompletion}% (${chaptersCompleted}/${data.chapters.length} chapters)`,
    `Weekly Study Hours Logged: ${weeklyHours} hrs`,
    `Targets Completed This Week: ${completedTasks}/${recentTasks.length} (${missedTasks} missed/pending)`,
    `Tests Recorded This Week: ${recentAssessments.length}`,
    `Overall Assessment Average: ${allAvg !== null ? `${allAvg}%` : 'No tests recorded yet'}`,
    `Target Percentage: ${data.profile.targetPercentage}%`,
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  for (const line of kpis) {
    doc.text(`• ${line}`, margin + 6, y);
    y += 16;
  }

  y += 14;
  ensureSpace(120);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Subject-wise Progress', margin, y);
  y += 18;

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subject', margin, y);
  doc.text('Completion', margin + 210, y);
  doc.text('Chapters Done', margin + 295, y);
  doc.text('Avg Score', margin + 390, y);
  doc.text('Priority', margin + 455, y);
  y += 8;
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  for (const m of metrics) {
    ensureSpace(22);
    const label = m.attentionScore >= 60 ? 'High Focus' : m.attentionScore >= 38 ? 'Moderate' : 'Maintain';
    doc.text(m.name.slice(0, 32), margin, y);
    doc.text(`${m.completionPercent}%`, margin + 210, y);
    doc.text(`${m.chaptersCompleted}/${m.chaptersTotal}`, margin + 295, y);
    doc.text(m.avgScore !== null ? `${m.avgScore}%` : '—', margin + 390, y);
    doc.text(label, margin + 455, y);
    y += 16;
  }

  y += 16;
  ensureSpace(100);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Recommended Focus for Next Week', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  if (priorities.length === 0) {
    doc.text('Add chapters in My Syllabus to receive chapter-level recommendations.', margin, y);
    y += 16;
  } else {
    for (const p of priorities) {
      ensureSpace(34);
      const line = `${p.priority}: ${p.chapter.subjectName} — ${p.chapter.name} (${p.chapter.completionPercent}%)`;
      doc.setFont('helvetica', 'bold');
      doc.text(line, margin, y);
      y += 13;
      doc.setFont('helvetica', 'normal');
      const wrapped = doc.splitTextToSize(p.reason, maxW - 12);
      doc.text(wrapped, margin + 10, y);
      y += wrapped.length * 13 + 6;
    }
  }

  y += 18;
  ensureSpace(40);
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const note = doc.splitTextToSize(
    'Note: All metrics in this report are computed strictly from recorded student data inside StudyPilot AI. Any indicative score references are projections based on past assessments and are not guaranteed board examination results.',
    maxW,
  );
  doc.text(note, margin, y);

  doc.save(`StudyPilot-Report-${format(today, 'yyyy-MM-dd')}.pdf`);
}
