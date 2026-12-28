import React, { useMemo } from 'react';
import type { CalendarDayCell, CampusCode, StickerType } from '../../shared/types';
import { PixelPip } from './PixelSprites';

export type CalendarFilterMode =
  | 'ALL'
  | 'CLASS'
  | 'OVERRIDE'
  | 'TUITION_DEADLINE'
  | 'DRL'
  | 'SEMINAR'
  | 'EXAM'
  | 'CONFLICT';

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

function cellMatchesLegend(
  cell: CalendarDayCell,
  mode: CalendarFilterMode,
): boolean {
  if (mode === 'ALL') return true;
  if (mode === 'CLASS') {
    return cell.classes.some((c) => c.override?.overrideType !== 'CANCELLED');
  }
  if (mode === 'OVERRIDE') return cell.overrides.length > 0;
  if (mode === 'TUITION_DEADLINE') {
    return (
      cell.stickers.includes('TUITION') ||
      cell.stickers.includes('DEADLINE') ||
      cell.items.some((i) => i.category === 'HOC_PHI' || i.category === 'DEADLINE')
    );
  }
  if (mode === 'DRL') return cell.stickers.includes('DRL');
  if (mode === 'SEMINAR') return cell.stickers.includes('SEMINAR');
  if (mode === 'EXAM') return cell.exams.length > 0 || cell.stickers.includes('EXAM');
  if (mode === 'CONFLICT') return cell.hasCampusConflict;
  return true;
}

interface HighlightInfo {
  label: string;
  badgeBg: string;
  badgeFg: string;
  cellTint?: string;
  isUrgent: boolean;
}

function getPrimaryHighlight(cell: CalendarDayCell): HighlightInfo | null {
  if (cell.exams.length > 0) {
    return {
      label: `Thi ${cell.exams[0].courseCode}`,
      badgeBg: 'var(--sticky-berry)',
      badgeFg: 'var(--ink-outline)',
      cellTint: 'var(--sticky-berry)',
      isUrgent: true,
    };
  }
  if (cell.items.some((i) => i.category === 'HOC_PHI')) {
    return {
      label: 'Hạn Học phí',
      badgeBg: 'var(--sticky-butter)',
      badgeFg: 'var(--ink-outline)',
      cellTint: 'var(--hl-urgent-bg)',
      isUrgent: true,
    };
  }
  if (cell.overrides.length > 0) {
    const ov = cell.overrides[0];
    const tag =
      ov.overrideType === 'CANCELLED'
        ? `Nghỉ ${ov.courseCode}`
        : ov.overrideType === 'MAKEUP_CLASS'
          ? `Bù ${ov.courseCode}`
          : `Đổi P.${ov.newRoom ?? ''}`;
    return {
      label: tag,
      badgeBg: 'var(--sticky-sky)',
      badgeFg: 'var(--ink-outline)',
      isUrgent: true,
    };
  }

  const entries = cell.itemEntries ?? [];
  const dlEntry = entries.find((e) => e.milestoneType === 'DEADLINE_MILESTONE');
  if (dlEntry) {
    const label =
      dlEntry.item.category === 'CHUYEN_DE'
        ? 'Hạn ĐK CĐ'
        : dlEntry.item.category === 'DRL'
          ? 'Hạn nộp ĐRL'
          : dlEntry.item.courseCode
            ? `Nộp ${dlEntry.item.courseCode}`
            : 'Deadline';
    return {
      label,
      badgeBg: 'var(--sticky-peach)',
      badgeFg: 'var(--ink-outline)',
      isUrgent: true,
    };
  }

  if (cell.items.some((i) => i.category === 'CHUYEN_DE')) {
    return {
      label: 'Chuyên đề',
      badgeBg: 'var(--sticky-lavender)',
      badgeFg: 'var(--ink-outline)',
      isUrgent: false,
    };
  }
  if (cell.items.some((i) => i.category === 'DRL')) {
    return {
      label: 'Điểm rèn luyện',
      badgeBg: 'var(--sticky-butter)',
      badgeFg: 'var(--ink-outline)',
      isUrgent: false,
    };
  }
  if (cell.classes.length > 0) {
    return {
      label: cell.classes[0].courseName,
      badgeBg: 'transparent',
      badgeFg: 'var(--ink-muted)',
      isUrgent: false,
    };
  }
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
  const legendCounts = useMemo(() => {
    const inMonth = cells.filter((c) => c.inCurrentMonth);
    const countFor = (m: CalendarFilterMode) =>
      inMonth.filter((c) => cellMatchesLegend(c, m)).length;
    return {
      ALL: inMonth.length,
      CLASS: countFor('CLASS'),
      OVERRIDE: countFor('OVERRIDE'),
      TUITION_DEADLINE: countFor('TUITION_DEADLINE'),
      DRL: countFor('DRL'),
      SEMINAR: countFor('SEMINAR'),
      EXAM: countFor('EXAM'),
      CONFLICT: countFor('CONFLICT'),
    };
  }, [cells]);

  const legendButtons: Array<{
    mode: CalendarFilterMode;
    pip?: StickerType;
    label: string;
    count: number;
  }> = [
    { mode: 'ALL', label: 'Tất cả', count: legendCounts.ALL },
    { mode: 'OVERRIDE', pip: 'OVERRIDE', label: 'Đổi lịch/Phòng', count: legendCounts.OVERRIDE },
    { mode: 'TUITION_DEADLINE', pip: 'TUITION', label: 'Học phí & Deadline', count: legendCounts.TUITION_DEADLINE },
    { mode: 'DRL', pip: 'DRL', label: 'Điểm rèn luyện', count: legendCounts.DRL },
    { mode: 'SEMINAR', pip: 'SEMINAR', label: 'Chuyên đề', count: legendCounts.SEMINAR },
    { mode: 'EXAM', pip: 'EXAM', label: 'Lịch thi', count: legendCounts.EXAM },
    { mode: 'CLASS', pip: 'CLASS', label: 'Lịch học', count: legendCounts.CLASS },
    { mode: 'CONFLICT', pip: 'CONFLICT', label: 'Chạy CS1↔CS2', count: legendCounts.CONFLICT },
  ];

  return (
    <section className="px-panel p-3 xl:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-[20px] font-bold tracking-tight">
          Tháng {month1Based}, {year}
        </h1>

        <div className="px-segment-group" role="group" aria-label="Chuyển tháng">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Tháng trước"
            className="px-segment-btn px-3"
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
            className="px-segment-btn px-3"
          >
            ›
          </button>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid grid-cols-7 gap-1 xl:gap-2 mb-1.5 text-center text-[12.5px] font-semibold text-[var(--ink-muted)]">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      {/* Highlighted Pixel Grid */}
      <div className="grid grid-cols-7 gap-1 xl:gap-2">
        {cells.map((cell) => {
          const isSelected = cell.date === selectedDate;
          const visibleMatch = cellMatchesLegend(cell, filterMode);
          const pips = cell.stickers.filter((s) => s !== 'CONFLICT').slice(0, 4);
          const campusLabel = formatCampusCompact(cell.campusesPresent);
          const highlight = getPrimaryHighlight(cell);
          const cellItemTotal =
            cell.classes.length +
            cell.exams.length +
            (cell.itemEntries?.length ?? cell.items.length);

          let cls =
            'px-day-cell min-h-[72px] p-1 xl:min-h-[86px] xl:p-2 flex flex-col justify-between text-left';
          if (isSelected) cls += ' is-selected';
          else if (cell.isToday) cls += ' is-today';

          const bgOverride =
            !isSelected && !cell.isToday && highlight?.cellTint
              ? highlight.cellTint
              : undefined;

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(cell.date)}
              aria-label={`Ngày ${cell.date}`}
              className={cls}
              style={{
                backgroundColor: bgOverride,
                opacity: cell.inCurrentMonth ? (visibleMatch ? 1 : 0.25) : 0.3,
                borderTop: cell.hasCampusConflict
                  ? '3px solid var(--conflict-border)'
                  : undefined,
                borderLeft:
                  !isSelected && highlight?.isUrgent
                    ? '3px solid var(--hl-selected-border)'
                    : undefined,
              }}
            >
              {/* Top Row: Day number + TODAY or Campus tag */}
              <div className="flex flex-wrap items-center justify-between w-full gap-1">
                <div className="flex items-center gap-1">
                  <span className="font-mono-px text-[14px] font-bold leading-none">
                    {cell.dayOfMonth}
                  </span>
                  {cell.isToday && (
                    <span
                      className="text-[9.5px] font-bold px-1 py-0.5 rounded-[2px] leading-none"
                      style={{
                        backgroundColor: 'var(--hl-today-badge-bg)',
                        color: 'var(--hl-today-badge-fg)',
                      }}
                    >
                      NAY
                    </span>
                  )}
                </div>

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

              {/* Middle: Highlight Pill for special events, or quiet class name */}
              <div className="my-1 min-h-[20px]">
                {highlight && (
                  <span
                    className="block text-[11.5px] leading-tight truncate px-1.5 py-0.5 rounded-[3px]"
                    style={{
                      backgroundColor: highlight.badgeBg,
                      color: highlight.badgeFg,
                      fontWeight: highlight.badgeBg !== 'transparent' ? 600 : 500,
                      paddingLeft: highlight.badgeBg === 'transparent' ? 0 : undefined,
                    }}
                  >
                    {highlight.label}
                  </span>
                )}
              </div>

              {/* Bottom: Crisp Pixel Pips + Overflow Count */}
              <div className="flex items-center justify-between gap-1.5 min-h-[12px]">
                <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                  {pips.map((st) => (
                    <PixelPip key={st} type={st} size={10} />
                  ))}
                  {cell.hasCampusConflict && <PixelPip type="CONFLICT" size={10} />}
                </div>
                {cellItemTotal > 1 && (
                  <span className="shrink-0 font-mono-px text-[10px] font-semibold text-[var(--ink-muted)] leading-none">
                    +{cellItemTotal - 1}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Larger Interactive Legend Filter Buttons */}
      <div className="mt-4 pt-3 border-t border-[var(--line-subtle)] flex flex-wrap items-center gap-2">
        {legendButtons.map((btn) => {
          const active = filterMode === btn.mode;
          return (
            <button
              key={btn.mode}
              type="button"
              onClick={() =>
                onChangeFilter(active && btn.mode !== 'ALL' ? 'ALL' : btn.mode)
              }
              className={`px-btn py-1 px-2.5 text-[12.5px] ${
                active ? 'px-btn-primary' : ''
              }`}
              style={{
                backgroundColor: active ? 'var(--accent-active)' : 'var(--paper-soft)',
                opacity: !active && btn.mode !== 'ALL' && btn.count === 0 ? 0.65 : 1,
              }}
            >
              {btn.pip && <PixelPip type={btn.pip} size={12} />}
              <span>{btn.label}</span>
              {btn.mode !== 'ALL' && (
                <span className="font-mono-px text-[11px] opacity-75">
                  ({btn.count})
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
