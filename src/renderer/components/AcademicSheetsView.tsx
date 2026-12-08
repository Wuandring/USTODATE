import React, { useState } from 'react';
import {
  formatVietnamDateShort,
  todayVietnamDateKey,
} from '../../shared/date-utils';
import { HCMUS_PERIOD_SCHEDULE } from '../../shared/hcmus-constants';
import type { ManualCourseGradeInput } from '../../shared/preload-api';
import type {
  CampusCode,
  ExamScheduleItem,
  TranscriptOverview,
  WeeklyClassSession,
} from '../../shared/types';

interface AcademicSheetsViewProps {
  classes: WeeklyClassSession[];
  exams: ExamScheduleItem[];
  transcript: TranscriptOverview;
  onSyncPortal: () => void;
  onAddClass: (cls: Omit<WeeklyClassSession, 'id'>) => Promise<void>;
  onDeleteClass: (id: string) => Promise<void>;
  onAddExam: (exam: Omit<ExamScheduleItem, 'id'>) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onAddGrade: (grade: ManualCourseGradeInput) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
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
  const todayKey = todayVietnamDateKey();
  const todayMs = new Date(`${todayKey}T00:00:00Z`).getTime();
  const targetMs = new Date(`${dateStr}T00:00:00Z`).getTime();
  return Math.round((targetMs - todayMs) / 86_400_000);
}

function formatExamCountdown(remain: number): string {
  if (remain < 0) return 'Đã thi';
  if (remain === 0) return 'Hôm nay';
  if (remain === 1) return 'Ngày mai';
  return `Còn ${remain} ngày`;
}

export const AcademicSheetsView: React.FC<AcademicSheetsViewProps> = ({
  classes,
  exams,
  transcript,
  onSyncPortal,
  onAddClass,
  onDeleteClass,
  onAddExam,
  onDeleteExam,
  onAddGrade,
  onDeleteGrade,
}) => {
  const [showExamForm, setShowExamForm] = useState(false);
  const [exCode, setExCode] = useState('');
  const [exName, setExName] = useState('');
  const [exDate, setExDate] = useState(todayVietnamDateKey());
  const [exTime, setExTime] = useState('07:30');
  const [exRoom, setExRoom] = useState('');
  const [exCampus, setExCampus] = useState<CampusCode>('CS2');
  const [exType, setExType] = useState<ExamScheduleItem['examType']>('CUOI_KY');

  const [showClassForm, setShowClassForm] = useState(false);
  const [clsCode, setClsCode] = useState('');
  const [clsName, setClsName] = useState('');
  const [clsDow, setClsDow] = useState<WeeklyClassSession['dayOfWeek']>(1);
  const [clsStartP, setClsStartP] = useState(1);
  const [clsEndP, setClsEndP] = useState(3);
  const [clsRoom, setClsRoom] = useState('');
  const [clsCampus, setClsCampus] = useState<CampusCode>('CS2');
  const [clsLecturer, setClsLecturer] = useState('');

  const [showGradeForm, setShowGradeForm] = useState(false);
  const [grSemester, setGrSemester] = useState('HK1 2026-2027');
  const [grCode, setGrCode] = useState('');
  const [grName, setGrName] = useState('');
  const [grCredits, setGrCredits] = useState('3');
  const [grScore, setGrScore] = useState('8.5');

  const hasSundayClass = classes.some((c) => c.dayOfWeek === 7);
  const visibleDays = hasSundayClass ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exCode.trim() || !exName.trim()) return;
    await onAddExam({
      courseCode: exCode.trim().toUpperCase(),
      courseName: exName.trim(),
      examDate: exDate,
      startTime: exTime || '07:30',
      durationMinutes: 90,
      room: exRoom.trim() || 'Phòng thi',
      campus: exCampus,
      examType: exType,
    });
    setExCode('');
    setExName('');
    setExRoom('');
    setShowExamForm(false);
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsCode.trim() || !clsName.trim()) return;
    const pStart = Math.max(1, Math.min(13, clsStartP));
    const pEnd = Math.max(pStart, Math.min(13, clsEndP));
    await onAddClass({
      courseCode: clsCode.trim().toUpperCase(),
      courseName: clsName.trim(),
      dayOfWeek: clsDow,
      startPeriod: pStart,
      endPeriod: pEnd,
      startTime: HCMUS_PERIOD_SCHEDULE[pStart]?.start ?? '07:30',
      endTime: HCMUS_PERIOD_SCHEDULE[pEnd]?.end ?? '11:00',
      room: clsRoom.trim() || 'P. Học',
      campus: clsCampus,
      lecturer: clsLecturer.trim() || undefined,
      semester: grSemester.trim() || 'HK1 2026-2027',
    });
    setClsCode('');
    setClsName('');
    setClsRoom('');
    setClsLecturer('');
    setShowClassForm(false);
  };

  const handleCreateGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const credits = Number(grCredits);
    const score10 = Number(grScore);
    if (!grCode.trim() || !grName.trim() || Number.isNaN(credits) || Number.isNaN(score10)) {
      return;
    }
    await onAddGrade({
      semester: grSemester.trim() || 'Học kỳ hiện tại',
      courseCode: grCode.trim().toUpperCase(),
      courseName: grName.trim(),
      credits: Math.max(0.5, credits),
      score10: Math.max(0, Math.min(10, score10)),
    });
    setGrCode('');
    setGrName('');
    setShowGradeForm(false);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Top Row: GPA Overview + Upcoming Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* GPA Panel */}
        <section className="px-panel p-4 md:p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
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

            {transcript.semesterSummaries.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-1">
                <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                  Theo từng học kỳ
                </p>
                <div className="flex flex-col gap-1">
                  {transcript.semesterSummaries.map((sem) => (
                    <div
                      key={sem.semester}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] text-[12.5px]"
                    >
                      <span className="font-semibold">{sem.semester}</span>
                      <span className="font-mono-px text-[var(--ink-muted)]">
                        {sem.gpa4.toFixed(2)} / {sem.gpa10.toFixed(2)} ({sem.creditsEarned} TC)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed">
            Đã loại GDTC, GDQP khỏi GPA và giữ điểm cao nhất nếu học cải thiện.
          </p>
        </section>

        {/* Exams Panel */}
        <section className="px-panel p-4 md:p-5 lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold">Lịch thi sắp tới ({exams.length})</h2>
            <button
              type="button"
              onClick={() => setShowExamForm((v) => !v)}
              className="px-btn text-[12.5px]"
            >
              {showExamForm ? 'Đóng' : '+ Thêm lịch thi'}
            </button>
          </div>

          {showExamForm && (
            <form
              onSubmit={(e) => void handleCreateExam(e)}
              className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={exCode}
                  onChange={(e) => setExCode(e.target.value)}
                  placeholder="Mã HP (vd: MTH00030)"
                  className="px-input text-[12.5px]"
                  required
                />
                <input
                  type="text"
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="Tên môn học..."
                  className="px-input text-[12.5px] sm:col-span-2"
                  required
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <input
                  type="date"
                  aria-label="Ngày thi"
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="px-input text-[12.5px]"
                  required
                />
                <input
                  type="time"
                  aria-label="Giờ thi"
                  value={exTime}
                  onChange={(e) => setExTime(e.target.value)}
                  className="px-input text-[12.5px]"
                />
                <input
                  type="text"
                  value={exRoom}
                  onChange={(e) => setExRoom(e.target.value)}
                  placeholder="Phòng thi"
                  className="px-input text-[12.5px]"
                />
                <select
                  aria-label="Cơ sở thi"
                  value={exCampus}
                  onChange={(e) => setExCampus(e.target.value as CampusCode)}
                  className="px-input text-[12.5px]"
                >
                  <option value="CS2">CS2</option>
                  <option value="CS1">CS1</option>
                  <option value="ONLINE">Online</option>
                </select>
                <select
                  aria-label="Loại kỳ thi"
                  value={exType}
                  onChange={(e) =>
                    setExType(e.target.value as ExamScheduleItem['examType'])
                  }
                  className="px-input text-[12.5px]"
                >
                  <option value="CUOI_KY">Cuối kỳ</option>
                  <option value="GIUA_KY">Giữa kỳ</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowExamForm(false)}
                  className="px-btn py-1 text-[12.5px]"
                >
                  Hủy
                </button>
                <button type="submit" className="px-btn px-btn-primary py-1 text-[12.5px]">
                  Lưu lịch thi
                </button>
              </div>
            </form>
          )}

          {exams.length === 0 ? (
            <div className="p-4 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-wrap items-center justify-between gap-2 text-[13.5px] text-[var(--ink-muted)]">
              <span>Chưa có lịch thi nào được lưu.</span>
              <button
                type="button"
                onClick={onSyncPortal}
                className="font-semibold underline text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 p-0"
              >
                Lấy từ Portal
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {exams.map((ex) => {
                const remain = daysUntil(ex.examDate);
                return (
                  <article
                    key={ex.id}
                    className="px-stagger-card p-3.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-1"
                    style={{
                      backgroundColor: 'var(--paper-soft)',
                      borderLeft: '4px solid #9333EA',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--ink-muted)]">
                      <span>{ex.examType === 'GIUA_KY' ? 'Giữa kỳ' : 'Cuối kỳ'}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-px text-[var(--ink-outline)]">
                          {formatExamCountdown(remain)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void onDeleteExam(ex.id)}
                          aria-label={`Xóa lịch thi ${ex.courseCode}`}
                          className="cursor-pointer bg-transparent border-0 p-0 text-[12px] text-[var(--ink-muted)] hover:text-[var(--conflict-fg)]"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                    <h3 className="text-[15px] font-semibold">
                      {ex.courseCode} — {ex.courseName}
                    </h3>
                    <p className="font-mono-px text-[12.5px] text-[var(--ink-muted)]">
                      {formatVietnamDateShort(ex.examDate)} · {ex.startTime} · Phòng {ex.room} ({ex.campus})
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold">Thời khóa biểu tuần</h2>
          <button
            type="button"
            onClick={() => setShowClassForm((v) => !v)}
            className="px-btn text-[12.5px]"
          >
            {showClassForm ? 'Đóng' : '+ Thêm lớp'}
          </button>
        </div>

        {showClassForm && (
          <form
            onSubmit={(e) => void handleCreateClass(e)}
            className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={clsCode}
                onChange={(e) => setClsCode(e.target.value)}
                placeholder="Mã HP (vd: CSC10004)"
                className="px-input text-[12.5px]"
                required
              />
              <input
                type="text"
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder="Tên môn học..."
                className="px-input text-[12.5px] sm:col-span-2"
                required
              />
              <input
                type="text"
                value={clsLecturer}
                onChange={(e) => setClsLecturer(e.target.value)}
                placeholder="Giảng viên (tùy chọn)"
                className="px-input text-[12.5px]"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <select
                aria-label="Thứ học"
                value={clsDow}
                onChange={(e) =>
                  setClsDow(Number(e.target.value) as WeeklyClassSession['dayOfWeek'])
                }
                className="px-input text-[12.5px]"
              >
                <option value={1}>Thứ 2</option>
                <option value={2}>Thứ 3</option>
                <option value={3}>Thứ 4</option>
                <option value={4}>Thứ 5</option>
                <option value={5}>Thứ 6</option>
                <option value={6}>Thứ 7</option>
                <option value={7}>Chủ nhật</option>
              </select>
              <input
                type="number"
                aria-label="Tiết bắt đầu"
                min={1}
                max={13}
                value={clsStartP}
                onChange={(e) => setClsStartP(Number(e.target.value))}
                placeholder="Tiết BĐ"
                className="px-input text-[12.5px]"
              />
              <input
                type="number"
                aria-label="Tiết kết thúc"
                min={1}
                max={13}
                value={clsEndP}
                onChange={(e) => setClsEndP(Number(e.target.value))}
                placeholder="Tiết KT"
                className="px-input text-[12.5px]"
              />
              <input
                type="text"
                value={clsRoom}
                onChange={(e) => setClsRoom(e.target.value)}
                placeholder="Phòng (vd: I42)"
                className="px-input text-[12.5px]"
              />
              <select
                aria-label="Cơ sở lớp"
                value={clsCampus}
                onChange={(e) => setClsCampus(e.target.value as CampusCode)}
                className="px-input text-[12.5px]"
              >
                <option value="CS2">CS2 Linh Trung</option>
                <option value="CS1">CS1 Nguyễn Văn Cừ</option>
                <option value="ONLINE">Trực tuyến</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClassForm(false)}
                className="px-btn py-1 text-[12.5px]"
              >
                Hủy
              </button>
              <button type="submit" className="px-btn px-btn-primary py-1 text-[12.5px]">
                Lưu lớp học
              </button>
            </div>
          </form>
        )}

        <div
          className={`grid grid-cols-1 md:grid-cols-3 ${
            hasSundayClass ? 'lg:grid-cols-7' : 'lg:grid-cols-6'
          } gap-2.5`}
        >
          {visibleDays.map((dow) => {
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
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-px text-[11.5px] font-semibold text-[var(--ink-muted)]">
                          Tiết {cls.startPeriod}–{cls.endPeriod} · {cls.startTime}
                        </span>
                        <button
                          type="button"
                          onClick={() => void onDeleteClass(cls.id)}
                          aria-label={`Xóa lớp ${cls.courseCode}`}
                          className="cursor-pointer bg-transparent border-0 px-1 text-[12px] font-bold text-[var(--ink-muted)] hover:text-[var(--conflict-fg)]"
                        >
                          ×
                        </button>
                      </div>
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold">
            Bảng điểm chi tiết ({transcript.courses.length} môn)
          </h2>
          <button
            type="button"
            onClick={() => setShowGradeForm((v) => !v)}
            className="px-btn text-[12.5px]"
          >
            {showGradeForm ? 'Đóng' : '+ Thêm môn'}
          </button>
        </div>

        {showGradeForm && (
          <form
            onSubmit={(e) => void handleCreateGrade(e)}
            className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] grid grid-cols-1 sm:grid-cols-6 gap-2 items-center"
          >
            <input
              type="text"
              value={grSemester}
              onChange={(e) => setGrSemester(e.target.value)}
              placeholder="Học kỳ"
              className="px-input text-[12.5px]"
              required
            />
            <input
              type="text"
              value={grCode}
              onChange={(e) => setGrCode(e.target.value)}
              placeholder="Mã HP"
              className="px-input text-[12.5px]"
              required
            />
            <input
              type="text"
              value={grName}
              onChange={(e) => setGrName(e.target.value)}
              placeholder="Tên môn học..."
              className="px-input text-[12.5px] sm:col-span-2"
              required
            />
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                aria-label="Số tín chỉ"
                step="0.5"
                min="0.5"
                value={grCredits}
                onChange={(e) => setGrCredits(e.target.value)}
                placeholder="TC"
                className="px-input text-[12.5px]"
                required
              />
              <input
                type="number"
                aria-label="Điểm hệ 10"
                step="0.1"
                min="0"
                max="10"
                value={grScore}
                onChange={(e) => setGrScore(e.target.value)}
                placeholder="Điểm"
                className="px-input text-[12.5px]"
                required
              />
            </div>
            <button type="submit" className="px-btn px-btn-primary text-[12.5px]">
              Lưu môn
            </button>
          </form>
        )}

        {transcript.courses.length === 0 ? (
          <div className="py-6 text-center text-[13.5px] text-[var(--ink-muted)] border border-dashed border-[var(--line-subtle)] rounded-[4px]">
            Chưa có bảng điểm. Bấm Đồng bộ Portal hoặc + Thêm môn để tính GPA ngay trên máy.
          </div>
        ) : (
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
                  <th className="py-2 pr-3">Ghi chú</th>
                  <th className="py-2 text-right">Thao tác</th>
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
                    <td className="py-2 pr-3 text-[12.5px] text-[var(--ink-muted)]">
                      {c.excludedFromGpa ? c.excludeReason ?? 'Không tính GPA' : 'Tính GPA'}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteGrade(c.id)}
                        className="text-[12px] text-[var(--ink-muted)] hover:text-[var(--conflict-fg)] cursor-pointer bg-transparent border-0 p-0"
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
