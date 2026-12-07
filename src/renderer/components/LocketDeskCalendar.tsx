import React from 'react';
import type { CalendarDayCell, CampusCode, StickerType } from '../../shared/types';
import { PixelPip } from './PixelSprites';

export type CalendarFilterMode = 'ALL' | 'DRL_SEMINAR' | 'CLASS_EXAM';

interface LocketDeskCalendarProps {
  year: number;
  month1Based: number;
  cells: CalendarDayCell[];
  selectedDate: string;
  filterMode: CalendarFilterMode;
  onSelectDate: (date: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onChangeFilter: (mode: CalendarFilterMode) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function matchesFilter(cell: CalendarDayCell, mode: CalendarFilterMode): boolean {
  if (mode === 'ALL') return true;
  if (mode === 'DRL_SEMINAR') {
    return cell.items.some((i) => i.category === 'DRL' || i.category === 'CHUYEN_DE');
  }
  if (mode === 'CLASS_EXAM') {
    return (
      cell.classes.length > 0 ||
      cell.exams.length > 0 ||
      cell.items.some((i) => i.category === 'DEADLINE' || i.category === 'LICH_THI')
    );
  }
  return true;
}

function getPreviewLabel(cell: CalendarDayCell): string | null {
  if (cell.exams.length > 0) return `Thi ${cell.exams[0].courseName}`;
  if (cell.items.length > 0) {
    const first = cell.items[0];
    if (first.category === 'CHUYEN_DE') return 'Chuyên đề';
    if (first.category === 'DRL') return 'Điểm rèn luyện';
    if (first.category === 'DEADLINE') return first.courseCode ?? 'Deadline';
    if (first.category === 'GIANG_VIEN') return first.courseCode ?? 'Tin GV';
    return first.title;
  }
  if (cell.classes.length > 0) return cell.classes[0].courseName;
  return null;
}

function formatCampusCompact(campuses: CampusCode[]): string {
  const valid = campuses.filter((c) => c !== 'UNKNOWN');
  if (valid.length === 0) return '';
  if (valid.includes('CS1') && valid.includes('CS2')) return 'CS1↔2';
  return valid[0] === 'ONLINE' ? 'ONL' : valid[0];
}

export const LocketDeskCalendar: React.FC<LocketDeskCalendarProps> = ({
  year,
  month1Based,
  cells,
  selectedDate,
  filterMode,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onChangeFilter,
}) => {
  return (
    <section className="px-panel p-4 md:p-5">
      {/* Single Clean Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-[19px] font-bold tracking-tight">
          Tháng {month1Based}, {year}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-segment-group" role="group" aria-label="Lọc lịch">
            {(
              [
                { id: 'ALL', label: 'Tất cả' },
                { id: 'DRL_SEMINAR', label: 'ĐRL & CĐ' },
                { id: 'CLASS_EXAM', label: 'Học & Thi' },
              ] as Array<{ id: CalendarFilterMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFilter(opt.id)}
                className={`px-segment-btn ${filterMode === opt.id ? 'is-active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="px-segment-group" role="group" aria-label="Chuyển tháng">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Tháng trước"
              className="px-segment-btn px-2.5"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={onJumpToday}
              className="px-segment-btn"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Tháng sau"
              className="px-segment-btn px-2.5"
            >
              ›
            </button>
          </div>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid grid-cols-7 gap-2 mb-1.5 text-center text-[12px] font-semibold text-[var(--ink-muted)]">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      {/* Calm Pixel Grid */}
      <div className="grid grid-cols-7 gap-2">
        {cells.map((cell) => {
          const isSelected = cell.date === selectedDate;
          const visibleMatch = matchesFilter(cell, filterMode);
          const pips = cell.stickers.filter((s) => s !== 'CONFLICT').slice(0, 4);
          const campusLabel = formatCampusCompact(cell.campusesPresent);
          const preview = getPreviewLabel(cell);

          let cls = 'px-day-cell min-h-[78px] p-2 flex flex-col justify-between text-left';
          if (isSelected) cls += ' is-selected';
          else if (cell.isToday) cls += ' is-today';

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(cell.date)}
              aria-label={`Ngày ${cell.date}`}
              className={cls}
              style={{
                opacity: cell.inCurrentMonth ? (visibleMatch ? 1 : 0.38) : 0.35,
                borderTop: cell.hasCampusConflict
                  ? '3px solid var(--conflict-border)'
                  : undefined,
              }}
            >
              {/* Top Row: Numeral + Quiet Campus Label */}
              <div className="flex items-center justify-between w-full gap-1">
                <span className="font-mono-px text-[13.5px] font-bold leading-none">
                  {cell.dayOfMonth}
                </span>

                {campusLabel && (
                  <span
                    className="font-mono-px text-[10.5px] font-semibold leading-none"
                    style={{
                      color: cell.hasCampusConflict
                        ? 'var(--conflict-fg)'
                        : 'var(--ink-muted)',
                    }}
                  >
                    {campusLabel}
                  </span>
                )}
              </div>

              {/* Middle: 12px Clean Preview Text */}
              <div className="my-1 min-h-[16px]">
                {preview && (
                  <p className="text-[11.5px] font-medium leading-tight truncate text-[var(--ink-outline)]">
                    {preview}
                  </p>
                )}
              </div>

              {/* Bottom: 8x8 Pixel Pips */}
              <div className="flex items-center gap-1 min-h-[10px]">
                {pips.map((st) => (
                  <PixelPip key={st} type={st} size={9} />
                ))}
                {cell.hasCampusConflict && <PixelPip type="CONFLICT" size={9} />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quiet Pixel Legend */}
      <div className="mt-4 pt-3 border-t border-[var(--line-subtle)] flex flex-wrap items-center gap-4 text-[12px] font-medium text-[var(--ink-muted)]">
        {(
          [
            ['CLASS', 'Lịch học'],
            ['DRL', 'Điểm rèn luyện'],
            ['SEMINAR', 'Chuyên đề'],
            ['DEADLINE', 'Deadline'],
            ['EXAM', 'Lịch thi'],
            ['LECTURER', 'Giảng viên'],
            ['CONFLICT', 'Chạy CS1↔CS2'],
          ] as Array<[StickerType, string]>
        ).map(([type, label]) => (
          <span key={type} className="inline-flex items-center gap-1.5">
            <PixelPip type={type} size={9} />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </section>
  );
};
