import React from 'react';
import type {
  ExamScheduleItem,
  TranscriptOverview,
  WeeklyClassSession,
} from '../../shared/types';

interface AcademicSheetsViewProps {
  classes: WeeklyClassSession[];
  exams: ExamScheduleItem[];
  transcript: TranscriptOverview;
  onSyncPortal: () => void;
}

const DAY_NAMES: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

function daysUntil(dateStr: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  return Math.round((target - today) / 86_400_000);
}

export const AcademicSheetsView: React.FC<AcademicSheetsViewProps> = ({
  classes,
  exams,
  transcript,
  onSyncPortal,
}) => {
  return (
    <div className="flex flex-col gap-4">
      {/* Top Row: GPA Overview + Upcoming Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* GPA Panel */}
        <section className="px-panel p-4 md:p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[18px] font-bold">Tổng kết Điểm (Portal)</h1>
            <button
              type="button"
              onClick={onSyncPortal}
              className="px-btn px-btn-primary text-[12.5px]"
            >
              Đồng bộ Portal
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="p-3 rounded-[4px] border border-[var(--line-subtle)]"
              style={{ backgroundColor: 'var(--sticky-butter)' }}
            >
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">GPA hệ 4</p>
              <p className="font-mono-px text-[26px] font-bold leading-tight mt-0.5">
                {transcript.gpa4.toFixed(2)}
              </p>
            </div>
            <div
              className="p-3 rounded-[4px] border border-[var(--line-subtle)]"
              style={{ backgroundColor: 'var(--sticky-sky)' }}
            >
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">GPA hệ 10</p>
              <p className="font-mono-px text-[26px] font-bold leading-tight mt-0.5">
                {transcript.gpa10.toFixed(2)}
              </p>
            </div>
            <div
              className="p-3 rounded-[4px] border border-[var(--line-subtle)]"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">Tín chỉ</p>
              <p className="font-mono-px text-[26px] font-bold leading-tight mt-0.5">
                {transcript.totalCreditsEarned}
              </p>
            </div>
          </div>

          <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed">
            Tự động loại GDTC / GDQP khỏi mẫu số GPA và giữ điểm cao nhất đối với các học phần học cải thiện.
          </p>
        </section>

        {/* Exams Panel */}
        <section className="px-panel p-4 md:p-5 lg:col-span-7 flex flex-col gap-3">
          <h2 className="text-[18px] font-bold">Lịch thi sắp tới ({exams.length})</h2>

          {exams.length === 0 ? (
            <p className="text-[14px] text-[var(--ink-muted)]">
              Chưa có lịch thi nào được đồng bộ từ Portal HCMUS.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {exams.map((ex, idx) => {
                const remain = daysUntil(ex.examDate);
                return (
                  <article
                    key={ex.id}
                    className="px-stagger-card p-3.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-1"
                    style={
                      {
                        '--stagger-idx': idx,
                        backgroundColor: 'var(--paper-soft)',
                        borderLeft: '4px solid #9333EA',
                      } as React.CSSProperties
                    }
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--ink-muted)]">
                      <span>{ex.examType === 'GIUA_KY' ? 'Giữa kỳ' : 'Cuối kỳ'}</span>
                      <span className="font-mono-px text-[var(--ink-outline)]">
                        {remain >= 0 ? `Còn ${remain} ngày` : 'Đã thi'}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold">
                      {ex.courseCode} — {ex.courseName}
                    </h3>
                    <p className="font-mono-px text-[12.5px] text-[var(--ink-muted)]">
                      {ex.examDate} · {ex.startTime} · Phòng {ex.room} ({ex.campus})
                    </p>
                    {ex.notes && (
                      <p className="text-[13px] text-[var(--ink-outline)] mt-1">
                        {ex.notes}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Weekly Timetable */}
      <section className="px-panel p-4 md:p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">Thời khóa biểu tuần</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[1, 2, 3, 4, 5, 6].map((dow) => {
            const dayClasses = classes.filter((c) => c.dayOfWeek === dow);
            return (
              <div
                key={dow}
                className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2"
              >
                <p className="text-[13.5px] font-bold border-b border-[var(--line-subtle)] pb-1">
                  {DAY_NAMES[dow]}
                </p>
                {dayClasses.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--ink-muted)]">Trống lịch</p>
                ) : (
                  dayClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="p-2.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-0.5"
                      style={{
                        backgroundColor:
                          cls.campus === 'CS1' ? 'var(--cs1-bg)' : 'var(--cs2-bg)',
                      }}
                    >
                      <span className="font-mono-px text-[11.5px] font-semibold text-[var(--ink-muted)]">
                        Tiết {cls.startPeriod}–{cls.endPeriod} · {cls.startTime}
                      </span>
                      <span className="text-[13.5px] font-semibold leading-snug">
                        {cls.courseName}
                      </span>
                      <span className="font-mono-px text-[12px] font-semibold">
                        {cls.campus} · P.{cls.room}
                      </span>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Transcript Table */}
      <section className="px-panel p-4 md:p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">
          Bảng điểm chi tiết ({transcript.courses.length} môn)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b-2 border-[var(--ink-outline)] text-[12.5px] font-semibold text-[var(--ink-muted)]">
                <th className="py-2 pr-3">Học kỳ</th>
                <th className="py-2 pr-3">Mã HP</th>
                <th className="py-2 pr-3">Tên môn học</th>
                <th className="py-2 pr-3">TC</th>
                <th className="py-2 pr-3">Hệ 10</th>
                <th className="py-2 pr-3">Hệ 4</th>
                <th className="py-2">Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {transcript.courses.map((c) => (
                <tr key={c.id} className="border-b border-[var(--line-subtle)]">
                  <td className="py-2 pr-3 text-[12.5px] text-[var(--ink-muted)]">
                    {c.semester}
                  </td>
                  <td className="py-2 pr-3 font-mono-px font-semibold">{c.courseCode}</td>
                  <td className="py-2 pr-3 font-medium">{c.courseName}</td>
                  <td className="py-2 pr-3 font-mono-px">{c.credits}</td>
                  <td className="py-2 pr-3 font-mono-px font-semibold">
                    {c.score10.toFixed(1)}
                  </td>
                  <td className="py-2 pr-3 font-mono-px font-semibold">
                    {c.score4.toFixed(1)} ({c.letterGrade})
                  </td>
                  <td className="py-2 text-[12.5px] text-[var(--ink-muted)]">
                    {c.excludedFromGpa ? c.excludeReason ?? 'Không tính GPA' : 'Tính GPA'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
