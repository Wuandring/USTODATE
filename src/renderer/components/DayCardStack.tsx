import React from 'react';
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
  const days = [
    'Chủ nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ];
  return `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1,
  ).padStart(2, '0')}/${d.getFullYear()}`;
}

function campusText(campus: CampusCode, locationText?: string): string {
  const base =
    campus === 'CS1'
      ? 'CS1 Nguyễn Văn Cừ'
      : campus === 'CS2'
        ? 'CS2 Linh Trung'
        : campus === 'ONLINE'
          ? 'Trực tuyến'
          : '';
  if (locationText && base) return `${base} · ${locationText}`;
  return locationText || base || 'Chưa rõ cơ sở';
}

function categoryAccentColor(cat: UnifiedAcademicItem['category']): string {
  switch (cat) {
    case 'DRL':
      return '#E09F1F';
    case 'CHUYEN_DE':
      return '#7B61FF';
    case 'DEADLINE':
      return '#E86A33';
    case 'LICH_THI':
      return '#D6336C';
    case 'GIANG_VIEN':
      return '#2B8A9E';
    default:
      return '#40916C';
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
      <section className="px-panel p-5">
        <p className="text-[14px] text-[var(--ink-muted)]">
          Chọn một ngày trên lịch để xem chi tiết.
        </p>
      </section>
    );
  }

  const totalCount =
    dayCell.classes.length + dayCell.exams.length + dayCell.items.length;

  return (
    <section className="px-panel p-4 md:p-5 flex flex-col gap-3.5 max-h-[660px] overflow-y-auto">
      {/* Header */}
      <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-[var(--line-subtle)]">
        <h2 className="text-[18px] font-bold">{formatViDateHeading(dayCell.date)}</h2>
        <span className="font-mono-px text-[12.5px] font-medium text-[var(--ink-muted)]">
          {totalCount} mục
        </span>
      </div>

      {/* Campus Conflict Warning */}
      {dayCell.hasCampusConflict && (
        <div
          className="p-3 rounded-[4px] border-l-4 text-[13.5px]"
          style={{
            backgroundColor: 'var(--conflict-bg)',
            borderColor: 'var(--conflict-border)',
            color: 'var(--conflict-fg)',
          }}
        >
          <p className="font-semibold">Lưu ý chạy cơ sở CS1 ↔ CS2</p>
          <p className="mt-0.5 text-[13px] opacity-95">{dayCell.conflictDetail}</p>
        </div>
      )}

      {totalCount === 0 && (
        <div className="py-10 text-center text-[14px] text-[var(--ink-muted)]">
          <p className="font-semibold text-[var(--ink-outline)]">
            Ngày này chưa có lịch hoặc thông báo nào
          </p>
          <p className="mt-1 text-[13px]">
            Bạn có thể kéo thả file PDF, Word hoặc Excel vào bàn học để tóm tắt và ghim lên lịch.
          </p>
        </div>
      )}

      {/* Exams */}
      {dayCell.exams.map((ex) => (
        <article
          key={ex.id}
          className="p-3.5 rounded-[4px] border border-[var(--line-subtle)]"
          style={{
            backgroundColor: 'var(--paper-soft)',
            borderLeft: '4px solid #D6336C',
          }}
        >
          <p className="font-mono-px text-[12.5px] font-medium text-[var(--ink-muted)]">
            Thi {ex.examType === 'GIUA_KY' ? 'giữa kỳ' : 'cuối kỳ'} · {ex.startTime} (
            {ex.durationMinutes ?? 90} phút) · Phòng {ex.room} ({ex.campus})
          </p>
          <h3 className="text-[15.5px] font-semibold mt-1">
            {ex.courseCode} — {ex.courseName}
          </h3>
          {ex.notes && (
            <p className="mt-1.5 text-[13.5px] text-[var(--ink-muted)]">
              Ghi chú: {ex.notes}
            </p>
          )}
        </article>
      ))}

      {/* Classes */}
      {dayCell.classes.map((cls) => (
        <article
          key={cls.id}
          className="p-3.5 rounded-[4px] border border-[var(--line-subtle)]"
          style={{
            backgroundColor: 'var(--paper-soft)',
            borderLeft: '4px solid #40916C',
          }}
        >
          <p className="font-mono-px text-[12.5px] font-medium text-[var(--ink-muted)]">
            Tiết {cls.startPeriod}–{cls.endPeriod} ({cls.startTime} – {cls.endTime}) · Phòng{' '}
            {cls.room} ({cls.campus})
          </p>
          <h3 className="text-[15.5px] font-semibold mt-1">
            {cls.courseCode} — {cls.courseName}
          </h3>
          {cls.lecturer && (
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
              Giảng viên: {cls.lecturer}
            </p>
          )}
        </article>
      ))}

      {/* Announcements / Mail / Seminars / Deadlines */}
      {dayCell.items.map((item) => (
        <article
          key={item.id}
          className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--paper-soft)',
            borderLeft: `4px solid ${categoryAccentColor(item.category)}`,
          }}
        >
          {/* Quiet Metadata Line */}
          <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
            {CATEGORY_LABELS_VI[item.category]} · {item.source} ·{' '}
            {campusText(item.campus, item.locationText)}
          </p>

          {/* Clean SemiBold Title */}
          <h3 className="text-[15.5px] font-semibold leading-snug">{item.title}</h3>

          {/* Comfortable 14px Regular Summary Paragraph */}
          <p className="text-[14px] font-normal leading-relaxed">{item.summary}</p>

          {item.attachmentNames.length > 0 && (
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Đính kèm: {item.attachmentNames.join(', ')}
            </p>
          )}

          {/* Minimal Grouped Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--line-subtle)]">
            <div className="flex items-center gap-3">
              {item.registrationUrl && (
                <button
                  type="button"
                  onClick={() => onOpenUrl(item.registrationUrl!)}
                  className="px-btn px-btn-primary py-1 text-[12.5px]"
                >
                  Mở form đăng ký
                </button>
              )}
              {item.sourceUrl && (
                <button
                  type="button"
                  onClick={() => onOpenUrl(item.sourceUrl!)}
                  className="text-[12.5px] font-semibold underline underline-offset-2 text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 p-0"
                >
                  Xem nguồn
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-[12.5px] font-medium text-[var(--ink-muted)]">
              <button
                type="button"
                onClick={() => onTogglePin(item.id)}
                className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
              >
                {item.isPinned ? 'Bỏ ghim' : 'Ghim'}
              </button>
              <button
                type="button"
                onClick={() => onMarkRead(item.id, !item.isRead)}
                className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
              >
                {item.isRead ? 'Đã xem ✓' : 'Đánh dấu đã xem'}
              </button>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
};
