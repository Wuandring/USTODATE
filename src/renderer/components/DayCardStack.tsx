import React from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Paperclip,
  Sparkles,
} from 'lucide-react';
import { CATEGORY_LABELS_VI } from '../../shared/hcmus-constants';
import type {
  CalendarDayCell,
  CampusCode,
  UnifiedAcademicItem,
} from '../../shared/types';

interface DayCardStackProps {
  dayCell: CalendarDayCell | undefined;
  onOpenUrl: (url: string) => void;
  onMarkRead: (id: string, isRead: boolean) => void;
  onTogglePin: (id: string) => void;
}

function formatViDateHeading(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1,
  ).padStart(2, '0')}/${d.getFullYear()}`;
}

function CampusBadge({ campus, locationText }: { campus: CampusCode; locationText?: string }) {
  const palette: Record<CampusCode, { bg: string; fg: string; label: string }> = {
    CS1: { bg: 'var(--cs1-bg)', fg: 'var(--cs1-fg)', label: 'CS1 • Nguyễn Văn Cừ' },
    CS2: { bg: 'var(--cs2-bg)', fg: 'var(--cs2-fg)', label: 'CS2 • Linh Trung' },
    ONLINE: { bg: 'var(--online-bg)', fg: 'var(--online-fg)', label: 'Trực tuyến' },
    UNKNOWN: { bg: 'var(--paper-soft)', fg: 'var(--ink-muted)', label: 'Chưa rõ cơ sở' },
  };
  const p = palette[campus];
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-extrabold border border-[var(--ink-outline)]"
      style={{ backgroundColor: p.bg, color: p.fg }}
      title={locationText}
    >
      <MapPin className="w-3 h-3" />
      {locationText ? `${p.label} — ${locationText}` : p.label}
    </span>
  );
}

function categoryBg(cat: UnifiedAcademicItem['category']): string {
  switch (cat) {
    case 'DRL':
      return 'var(--sticky-butter)';
    case 'CHUYEN_DE':
      return 'var(--sticky-lavender)';
    case 'DEADLINE':
      return 'var(--sticky-peach)';
    case 'LICH_THI':
      return 'var(--sticky-berry)';
    case 'GIANG_VIEN':
      return 'var(--sticky-sky)';
    default:
      return 'var(--paper-soft)';
  }
}

export const DayCardStack: React.FC<DayCardStackProps> = ({
  dayCell,
  onOpenUrl,
  onMarkRead,
  onTogglePin,
}) => {
  if (!dayCell) {
    return (
      <div className="cel-card p-5 text-center">
        <p className="font-display text-lg font-bold">Chọn một ô ngày trên lịch Locket nhé!</p>
      </div>
    );
  }

  const totalCount =
    dayCell.classes.length + dayCell.exams.length + dayCell.items.length;

  return (
    <div className="cel-card p-4 flex flex-col gap-3 max-h-[680px] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-dashed border-[var(--desk-mat-stitch)]">
        <div>
          <p className="text-xs font-bold opacity-70">Xấp thẻ ngày</p>
          <h3 className="font-display text-xl font-extrabold">
            {formatViDateHeading(dayCell.date)}
          </h3>
        </div>
        <span
          className="px-2.5 py-1 rounded-full border-2 border-[var(--ink-outline)] text-xs font-extrabold"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          {totalCount} hoạt động
        </span>
      </div>

      {/* Campus Conflict Banner */}
      {dayCell.hasCampusConflict && (
        <div className="washi-tape p-2.5 flex items-start gap-2 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">Cảnh báo chạy cơ sở CS1 ↔ CS2!</p>
            <p className="font-semibold opacity-95">
              {dayCell.conflictDetail}
            </p>
          </div>
        </div>
      )}

      {totalCount === 0 && (
        <div
          className="p-6 rounded-2xl border-2 border-dashed border-[var(--ink-outline)] text-center"
          style={{ backgroundColor: 'var(--paper-soft)' }}
        >
          <p className="text-2xl mb-1">🍵</p>
          <p className="font-display text-base font-bold">
            Ngày này trống lịch — chill hoặc tự học thôi!
          </p>
          <p className="text-xs opacity-75 mt-1">
            Bạn có thể thả file PDF/Word/Excel thông báo vào bàn học để app tự ghim lên ngày này.
          </p>
        </div>
      )}

      {/* Exams on this day */}
      {dayCell.exams.map((ex) => (
        <div
          key={ex.id}
          className="p-3 rounded-2xl border-2 border-[var(--ink-outline)]"
          style={{ backgroundColor: 'var(--sticky-berry)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="sticker-chip font-extrabold">
              📝 Thi {ex.examType === 'GIUA_KY' ? 'Giữa kỳ' : 'Cuối kỳ'}
            </span>
            <span className="text-xs font-extrabold">
              ⏰ {ex.startTime} ({ex.durationMinutes ?? 90} phút)
            </span>
          </div>
          <p className="font-display text-base font-extrabold">
            {ex.courseCode} — {ex.courseName}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <CampusBadge campus={ex.campus} locationText={`Phòng ${ex.room}`} />
          </div>
          {ex.notes && (
            <p className="mt-2 text-xs font-semibold bg-[var(--paper-cream)] rounded-lg p-2 border border-[var(--ink-outline)]">
              💡 {ex.notes}
            </p>
          )}
        </div>
      ))}

      {/* Weekly Classes on this day */}
      {dayCell.classes.map((cls) => (
        <div
          key={cls.id}
          className="p-3 rounded-2xl border-2 border-[var(--ink-outline)]"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="sticker-chip font-extrabold">
              📚 Tiết {cls.startPeriod}–{cls.endPeriod}
            </span>
            <span className="text-xs font-extrabold">
              {cls.startTime} – {cls.endTime}
            </span>
          </div>
          <p className="font-display text-base font-extrabold">
            {cls.courseCode} — {cls.courseName}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <CampusBadge campus={cls.campus} locationText={`Phòng ${cls.room}`} />
            {cls.lecturer && (
              <span className="font-bold opacity-80">👩‍🏫 {cls.lecturer}</span>
            )}
          </div>
        </div>
      ))}

      {/* Academic Items (DRL, Seminars, Deadlines, Lecturer Emails, FB Posts) */}
      {dayCell.items.map((item) => (
        <div
          key={item.id}
          className="p-3 rounded-2xl border-2 border-[var(--ink-outline)] flex flex-col gap-2"
          style={{ backgroundColor: categoryBg(item.category) }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="sticker-chip font-extrabold">
              {CATEGORY_LABELS_VI[item.category]} • {item.source}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onTogglePin(item.id)}
                title={item.isPinned ? 'Bỏ ghim' : 'Ghim lại'}
                className="p-1 rounded-lg border border-[var(--ink-outline)] bg-[var(--paper-cream)] cursor-pointer"
              >
                <Bookmark
                  className="w-3.5 h-3.5"
                  fill={item.isPinned ? '#ffb703' : 'none'}
                />
              </button>
              <button
                type="button"
                onClick={() => onMarkRead(item.id, !item.isRead)}
                title={item.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã xem'}
                className="p-1 rounded-lg border border-[var(--ink-outline)] bg-[var(--paper-cream)] cursor-pointer"
              >
                <CheckCircle2
                  className="w-3.5 h-3.5"
                  color={item.isRead ? '#2b8a3e' : '#546a73'}
                />
              </button>
            </div>
          </div>

          <h4 className="font-display text-base font-extrabold leading-snug">
            {item.title}
          </h4>

          {/* Sticky-note AI Summary */}
          <div
            className="p-2.5 rounded-xl border border-[var(--ink-outline)] text-xs leading-relaxed"
            style={{ backgroundColor: 'var(--paper-cream)' }}
          >
            <div className="flex items-center justify-between gap-2 mb-1 font-extrabold text-[11px]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#f59f00]" />
                {item.summarizedBy === 'GEMINI'
                  ? 'Tóm tắt ngữ nghĩa AI'
                  : 'Tóm tắt nhanh cục bộ'}
              </span>
              {item.attachmentNames.length > 0 && (
                <span className="inline-flex items-center gap-1 opacity-80">
                  <Paperclip className="w-3 h-3" />
                  {item.attachmentNames[0]}
                </span>
              )}
            </div>
            <p className="font-semibold">{item.summary}</p>
          </div>

          {/* Campus + Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <CampusBadge campus={item.campus} locationText={item.locationText} />
            <div className="flex items-center gap-1.5">
              {item.registrationUrl && (
                <button
                  type="button"
                  onClick={() => onOpenUrl(item.registrationUrl!)}
                  className="cel-btn px-2.5 py-1 text-xs font-extrabold inline-flex items-center gap-1"
                  style={{ backgroundColor: 'var(--sticky-mint)' }}
                >
                  🔗 Mở Form ĐK
                </button>
              )}
              {item.sourceUrl && (
                <button
                  type="button"
                  onClick={() => onOpenUrl(item.sourceUrl!)}
                  className="cel-btn px-2 py-1 text-xs font-bold inline-flex items-center gap-1"
                  style={{ backgroundColor: 'var(--paper-cream)' }}
                >
                  <ExternalLink className="w-3 h-3" /> Nguồn
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
