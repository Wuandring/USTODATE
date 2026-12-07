import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarDayCell, CampusCode, StickerType } from '../../shared/types';

export type CalendarFilterMode = 'ALL' | 'DRL_SEMINAR' | 'DEADLINE_EXAM' | 'CLASSES';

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

const STICKER_ICON: Record<StickerType, { emoji: string; label: string }> = {
  CLASS: { emoji: '📚', label: 'Lịch học' },
  DEADLINE: { emoji: '⏰', label: 'Deadline' },
  SEMINAR: { emoji: '🎤', label: 'Chuyên đề' },
  DRL: { emoji: '⭐', label: 'ĐRL' },
  EXAM: { emoji: '📝', label: 'Lịch thi' },
  LECTURER: { emoji: '👩‍🏫', label: 'Giảng viên' },
  CONFLICT: { emoji: '⚡', label: 'Chạy CS1↔CS2' },
};

function CampusMiniBadge({ campus }: { campus: CampusCode }) {
  if (campus === 'UNKNOWN') return null;
  const styles: Record<Exclude<CampusCode, 'UNKNOWN'>, { bg: string; fg: string; label: string }> = {
    CS1: { bg: 'var(--cs1-bg)', fg: 'var(--cs1-fg)', label: 'CS1' },
    CS2: { bg: 'var(--cs2-bg)', fg: 'var(--cs2-fg)', label: 'CS2' },
    ONLINE: { bg: 'var(--online-bg)', fg: 'var(--online-fg)', label: 'ONL' },
  };
  const s = styles[campus];
  return (
    <span
      className="px-1.5 py-0.5 text-[10px] font-extrabold rounded-md border border-[var(--ink-outline)]"
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      {s.label}
    </span>
  );
}

function matchesFilter(cell: CalendarDayCell, mode: CalendarFilterMode): boolean {
  if (mode === 'ALL') return true;
  if (mode === 'CLASSES') return cell.classes.length > 0;
  if (mode === 'DRL_SEMINAR') {
    return cell.items.some((i) => i.category === 'DRL' || i.category === 'CHUYEN_DE');
  }
  if (mode === 'DEADLINE_EXAM') {
    return (
      cell.exams.length > 0 ||
      cell.items.some((i) => i.category === 'DEADLINE' || i.category === 'LICH_THI')
    );
  }
  return true;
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
    <div className="cel-card relative pt-6 pb-4 px-4">
      {/* Realistic Indie Spiral Binding Rings along top edge */}
      <div
        aria-hidden="true"
        className="absolute -top-3 left-6 right-6 flex justify-between pointer-events-none"
      >
        {Array.from({ length: 10 }).map((_, idx) => (
          <div key={idx} className="flex flex-col items-center">
            <div
              className="w-3 h-5 rounded-full border-2"
              style={{
                borderColor: 'var(--ink-outline)',
                backgroundColor: 'var(--sticky-butter)',
              }}
            />
            <div
              className="w-2 h-2 -mt-1.5 rounded-full"
              style={{ backgroundColor: 'var(--ink-outline)' }}
            />
          </div>
        ))}
      </div>

      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-2xl font-extrabold tracking-tight">
            Tháng {month1Based} / {year}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Tháng trước"
            className="cel-btn p-1.5"
            style={{ backgroundColor: 'var(--paper-soft)' }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onJumpToday}
            className="cel-btn px-3 py-1 text-xs font-extrabold"
            style={{ backgroundColor: 'var(--sticky-mint)' }}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Tháng sau"
            className="cel-btn p-1.5"
            style={{ backgroundColor: 'var(--paper-soft)' }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {(
          [
            { id: 'ALL', label: '✨ Tất cả' },
            { id: 'DRL_SEMINAR', label: '⭐ ĐRL & Chuyên đề' },
            { id: 'DEADLINE_EXAM', label: '⏰ Deadline & Thi' },
            { id: 'CLASSES', label: '📚 Lịch học' },
          ] as Array<{ id: CalendarFilterMode; label: string }>
        ).map((pill) => {
          const active = filterMode === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onChangeFilter(pill.id)}
              className="cel-btn px-2.5 py-1 text-xs font-bold"
              style={{
                backgroundColor: active ? 'var(--sticky-butter)' : 'var(--paper-soft)',
              }}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-2 mb-1.5 text-center text-xs font-extrabold opacity-75">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      {/* Squircle Locket Tile Grid */}
      <div className="grid grid-cols-7 gap-2">
        {cells.map((cell) => {
          const isSelected = cell.date === selectedDate;
          const visibleMatch = matchesFilter(cell, filterMode);
          const nonConflictStickers = cell.stickers.filter((s) => s !== 'CONFLICT');

          let tileBg = 'var(--paper-soft)';
          if (!cell.inCurrentMonth) tileBg = 'transparent';
          else if (isSelected) tileBg = 'var(--sticky-butter)';
          else if (cell.isToday) tileBg = 'var(--sticky-mint)';
          else if (cell.hasCampusConflict) tileBg = 'var(--sticky-peach)';

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(cell.date)}
              aria-label={`Ngày ${cell.date}`}
              className={`locket-squircle relative min-h-[82px] p-1.5 flex flex-col justify-between text-left ${
                isSelected ? 'is-selected' : ''
              }`}
              style={{
                backgroundColor: tileBg,
                opacity: cell.inCurrentMonth ? (visibleMatch ? 1 : 0.42) : 0.35,
              }}
            >
              {/* Top Row: Day number + Conflict Washi Tape or Today Spark */}
              <div className="flex items-start justify-between w-full gap-1">
                <span
                  className={`font-display text-base font-extrabold leading-none ${
                    cell.isToday ? 'underline decoration-2' : ''
                  }`}
                >
                  {cell.dayOfMonth}
                </span>

                {cell.hasCampusConflict ? (
                  <span
                    className="washi-tape px-1 py-0.5 text-[9px] leading-none"
                    title={cell.conflictDetail}
                  >
                    ⚡1↔2
                  </span>
                ) : cell.isToday ? (
                  <span className="text-[10px] font-extrabold px-1 rounded bg-[#243238] text-[#fff2a6]">
                    Nay
                  </span>
                ) : null}
              </div>

              {/* Middle: Die-cut Stickers */}
              <div className="flex flex-wrap gap-1 my-1">
                {nonConflictStickers.slice(0, 3).map((st) => (
                  <span
                    key={st}
                    className="sticker-chip"
                    title={STICKER_ICON[st].label}
                  >
                    {STICKER_ICON[st].emoji}
                  </span>
                ))}
                {nonConflictStickers.length > 3 && (
                  <span className="text-[10px] font-extrabold opacity-75">
                    +{nonConflictStickers.length - 3}
                  </span>
                )}
              </div>

              {/* Bottom: Campus Mini Stamps */}
              <div className="flex flex-wrap gap-1">
                {cell.campusesPresent
                  .filter((c) => c !== 'UNKNOWN')
                  .slice(0, 2)
                  .map((campus) => (
                    <CampusMiniBadge key={campus} campus={campus} />
                  ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Sticker Legend */}
      <div className="mt-3 pt-2.5 border-t-2 border-dashed border-[var(--desk-mat-stitch)] flex flex-wrap gap-3 text-[11px] font-bold opacity-85">
        <span>📚 Lịch học</span>
        <span>⭐ ĐRL</span>
        <span>🎤 Chuyên đề</span>
        <span>⏰ Deadline</span>
        <span>📝 Lịch thi</span>
        <span>👩‍🏫 Giảng viên</span>
        <span className="font-extrabold" style={{ color: 'var(--conflict-text)' }}>
          ⚡ Chạy CS1↔CS2 trong ngày
        </span>
      </div>
    </div>
  );
};
