import React from 'react';
import { Award, BookOpen, CalendarClock, MapPin } from 'lucide-react';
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
      {/* Top Row: GPA Card + Exam Countdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* GPA & Credits Summary Notebook */}
        <div className="cel-card p-5 lg:col-span-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5" />
              <h2 className="font-display text-xl font-extrabold">
                Tổng kết Điểm (Portal)
              </h2>
            </div>
            <button
              type="button"
              onClick={onSyncPortal}
              className="cel-btn px-3 py-1 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              Đồng bộ Portal
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="p-3 rounded-2xl border-2 border-[var(--ink-outline)] text-center"
              style={{ backgroundColor: 'var(--sticky-butter)' }}
            >
              <p className="text-[11px] font-bold opacity-80">GPA Thang 4</p>
              <p className="font-display text-3xl font-extrabold">{transcript.gpa4.toFixed(2)}</p>
            </div>
            <div
              className="p-3 rounded-2xl border-2 border-[var(--ink-outline)] text-center"
              style={{ backgroundColor: 'var(--sticky-sky)' }}
            >
              <p className="text-[11px] font-bold opacity-80">GPA Thang 10</p>
              <p className="font-display text-3xl font-extrabold">{transcript.gpa10.toFixed(2)}</p>
            </div>
            <div
              className="p-3 rounded-2xl border-2 border-[var(--ink-outline)] text-center"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              <p className="text-[11px] font-bold opacity-80">Tín chỉ tích lũy</p>
              <p className="font-display text-3xl font-extrabold">
                {transcript.totalCreditsEarned}
              </p>
            </div>
          </div>

          <div className="text-xs font-semibold opacity-80">
            Tự động loại trừ GDTC / GDQP khỏi mẫu số GPA và giữ điểm cao nhất đối với môn học cải thiện.
          </div>
        </div>

        {/* Exam Countdown Tickets */}
        <div className="cel-card p-5 lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5" />
            <h2 className="font-display text-xl font-extrabold">
              Vé đếm ngược Lịch thi ({exams.length})
            </h2>
          </div>

          {exams.length === 0 ? (
            <p className="text-sm font-semibold opacity-75">
              Chưa có lịch thi nào được đồng bộ từ Portal.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {exams.map((ex) => {
                const remain = daysUntil(ex.examDate);
                return (
                  <div
                    key={ex.id}
                    className="p-3.5 rounded-2xl border-2 border-[var(--ink-outline)] flex flex-col gap-1.5"
                    style={{ backgroundColor: 'var(--sticky-berry)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="sticker-chip font-extrabold">
                        {ex.examType === 'GIUA_KY' ? 'Giữa kỳ' : 'Cuối kỳ'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#243238] text-[#fff2a6] text-[11px] font-extrabold">
                        {remain >= 0 ? `Còn ${remain} ngày` : 'Đã thi'}
                      </span>
                    </div>
                    <p className="font-display text-base font-extrabold">
                      {ex.courseCode} — {ex.courseName}
                    </p>
                    <p className="text-xs font-bold">
                      📅 {ex.examDate} • ⏰ {ex.startTime} • Phòng {ex.room}
                    </p>
                    <p className="text-xs font-extrabold inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {ex.campus === 'CS1' ? 'CS1 (227 NVC)' : 'CS2 (Linh Trung)'}
                    </p>
                    {ex.notes && (
                      <p className="text-[11px] font-semibold bg-[var(--paper-cream)] rounded-lg p-1.5 border border-[var(--ink-outline)]">
                        {ex.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Weekly Timetable */}
      <div className="cel-card p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5" />
          <h2 className="font-display text-xl font-extrabold">
            Thời khóa biểu tuần (Lọc sẵn Cơ sở 1 & Cơ sở 2)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[1, 2, 3, 4, 5, 6].map((dow) => {
            const dayClasses = classes.filter((c) => c.dayOfWeek === dow);
            return (
              <div
                key={dow}
                className="p-3 rounded-2xl border-2 border-[var(--ink-outline)] flex flex-col gap-2"
                style={{ backgroundColor: 'var(--paper-soft)' }}
              >
                <p className="font-display text-base font-extrabold border-b-2 border-dashed border-[var(--desk-mat-stitch)] pb-1">
                  {DAY_NAMES[dow]}
                </p>
                {dayClasses.length === 0 ? (
                  <p className="text-xs font-semibold opacity-60">Trống lịch</p>
                ) : (
                  dayClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="p-2 rounded-xl border border-[var(--ink-outline)] text-xs flex flex-col gap-1"
                      style={{
                        backgroundColor:
                          cls.campus === 'CS1' ? 'var(--cs1-bg)' : 'var(--cs2-bg)',
                      }}
                    >
                      <span className="font-extrabold">
                        Tiết {cls.startPeriod}–{cls.endPeriod} ({cls.startTime})
                      </span>
                      <span className="font-bold">{cls.courseName}</span>
                      <span className="font-extrabold">
                        📍 {cls.campus} • P.{cls.room}
                      </span>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Transcript Table */}
      <div className="cel-card p-5 flex flex-col gap-3">
        <h2 className="font-display text-xl font-extrabold">
          Bảng điểm chi tiết ({transcript.courses.length} môn)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[var(--ink-outline)] text-xs font-extrabold">
                <th className="py-2 pr-3">Học kỳ</th>
                <th className="py-2 pr-3">Mã HP</th>
                <th className="py-2 pr-3">Tên môn học</th>
                <th className="py-2 pr-3">TC</th>
                <th className="py-2 pr-3">Hệ 10</th>
                <th className="py-2 pr-3">Hệ 4</th>
                <th className="py-2">Ghi chú GPA</th>
              </tr>
            </thead>
            <tbody>
              {transcript.courses.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-[var(--desk-mat-stitch)] font-semibold"
                >
                  <td className="py-2 pr-3 text-xs">{c.semester}</td>
                  <td className="py-2 pr-3 font-extrabold">{c.courseCode}</td>
                  <td className="py-2 pr-3">{c.courseName}</td>
                  <td className="py-2 pr-3">{c.credits}</td>
                  <td className="py-2 pr-3 font-extrabold">{c.score10.toFixed(1)}</td>
                  <td className="py-2 pr-3 font-extrabold">
                    {c.score4.toFixed(1)} ({c.letterGrade})
                  </td>
                  <td className="py-2 text-xs">
                    {c.excludedFromGpa ? (
                      <span className="px-2 py-0.5 rounded bg-[var(--sticky-butter)] border border-[var(--ink-outline)]">
                        {c.excludeReason ?? 'Không tính GPA'}
                      </span>
                    ) : (
                      'Tính GPA'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
