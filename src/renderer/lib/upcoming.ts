import type { ExamScheduleItem, UnifiedAcademicItem } from '../../shared/types';

export function upcomingAgenda(items: UnifiedAcademicItem[], exams: ExamScheduleItem[], now: number) {
  const entries: Array<{ key: string; title: string; at: string; url?: string }> = [];
  function add(key: string, title: string, at?: string, url?: string, days = 3) {
    if (!at) return;
    const delta = Date.parse(at) - now;
    if (delta > 0 && delta <= days * 86400000) entries.push({ key, title, at, url });
  }
  for (const item of items) {
    const days = item.category === 'HOC_PHI' ? 14 : 3;
    add(item.id, item.title, item.deadlineAt, item.registrationUrl, days);
    if (item.eventStartAt && Date.parse(item.eventStartAt) !== Date.parse(item.deadlineAt ?? '')
        && (item.isImportant || item.isPinned || item.source === 'MANUAL' || item.category === 'LICH_THI')) {
      add(item.id + '-event', item.title, item.eventStartAt, item.registrationUrl, days);
    }
  }
  for (const exam of exams) {
    add('exam-' + exam.id, 'Thi ' + exam.courseName + (exam.room ? ' · ' + exam.room : ''),
      exam.examDate + 'T' + exam.startTime.padStart(5, '0') + '+07:00');
  }
  return entries.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
