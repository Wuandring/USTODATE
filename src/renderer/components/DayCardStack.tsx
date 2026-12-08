import React, { useState } from 'react';
import {
  formatVietnamDateShort,
  todayVietnamDateKey,
  toVietnamDateKey,
} from '../../shared/date-utils';
import {
  CATEGORY_LABELS_VI,
  SOURCE_LABELS_VI,
} from '../../shared/hcmus-constants';
import type { ManualItemInput } from '../../shared/preload-api';
import type {
  CalendarClassInstance,
  CalendarDayCell,
  CampusCode,
  ItemCategory,
  ScheduleOverrideItem,
  UnifiedAcademicItem,
} from '../../shared/types';
import { PixelCoffeeMug, PixelPinFlag } from './PixelSprites';

interface DayCardStackProps {
  dayCell: CalendarDayCell | undefined;
  upcomingFocusItems?: UnifiedAcademicItem[];
  isFirstRunEmpty?: boolean;
  onOpenSettings?: () => void;
  onEnableDemo?: () => void;
  onCreateManualItem: (input: ManualItemInput) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onOpenUrl: (url: string) => void;
  onMarkRead: (id: string, isRead: boolean) => void;
  onTogglePin: (id: string) => void;
  onQuickOverrideClass: (
    cls: CalendarClassInstance,
    date: string,
    type: ScheduleOverrideItem['overrideType'],
    roomDetails?: { newRoom?: string; newCampus?: CampusCode },
  ) => void;
  onRemoveOverride: (overrideId: string) => void;
  onJumpToDate?: (dateStr: string) => void;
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

function formatCleanLocation(campus: CampusCode, locationText?: string): string {
  const campusShort =
    campus === 'CS1'
      ? 'CS1'
      : campus === 'CS2'
        ? 'CS2'
        : campus === 'ONLINE'
          ? 'Online'
          : '';
  if (!locationText) {
    if (campus === 'CS1') return 'CS1 Nguyễn Văn Cừ';
    if (campus === 'CS2') return 'CS2 Linh Trung';
    if (campus === 'ONLINE') return 'Trực tuyến';
    return '';
  }
  const cleanLoc = locationText.trim();
  const lower = cleanLoc.toLowerCase();
  if (
    !campusShort ||
    lower.includes('cs1') ||
    lower.includes('cs2') ||
    lower.includes('nguyễn văn cừ') ||
    lower.includes('linh trung') ||
    lower.includes('online') ||
    lower.includes('trực tuyến')
  ) {
    return cleanLoc;
  }
  return `${cleanLoc} (${campusShort})`;
}

function normalizeSummaryCompareText(raw: string): string {
  return raw
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(
      /\s*(?:[-–—]\s*)?(?:is due|closes|closed|opened|opens|should be completed|tới hạn|đến hạn|hết hạn|đóng lại|đóng|kết thúc|cần hoàn thành)\s*$/iu,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isSummaryRepeatingTitle(title: string, summary: string): boolean {
  const normSummary = normalizeSummaryCompareText(summary);
  if (!normSummary) return true;
  return normSummary === normalizeSummaryCompareText(title);
}

function categoryAccentColor(cat: UnifiedAcademicItem['category']): string {
  switch (cat) {
    case 'DRL':
      return '#D97706';
    case 'CHUYEN_DE':
      return '#4F46E5';
    case 'DEADLINE':
      return '#E11D48';
    case 'LICH_THI':
      return '#9333EA';
    case 'GIANG_VIEN':
      return '#0284C7';
    case 'HOC_PHI':
      return '#EA580C';
    default:
      return '#2563EB';
  }
}

function formatCountdownVi(isoStr?: string): string | null {
  if (!isoStr) return null;
  const targetMs = new Date(isoStr).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - Date.now();
  if (diffMs < 0) return 'Đã qua hạn';
  const totalHours = diffMs / 3_600_000;
  if (totalHours < 1) return 'Còn dưới 1 giờ';
  if (totalHours < 24) return `Còn ${Math.floor(totalHours)} giờ`;

  const todayKey = todayVietnamDateKey();
  const targetKey = toVietnamDateKey(isoStr);
  const diffDays = Math.round(
    (new Date(`${targetKey}T00:00:00Z`).getTime() -
      new Date(`${todayKey}T00:00:00Z`).getTime()) /
      86_400_000,
  );
  return diffDays <= 1 ? 'Ngày mai' : `Còn ${diffDays} ngày`;
}

function formatExactViDateTime(isoStr?: string): string | null {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('hour')}:${get('minute')} · ${get('day')}/${get('month')}/${get('year')}`;
  } catch {
    return toVietnamDateKey(isoStr);
  }
}

function formatOverrideLabel(ovr: ScheduleOverrideItem): string {
  switch (ovr.overrideType) {
    case 'CANCELLED':
      return 'Báo nghỉ';
    case 'ROOM_CHANGE':
      return `Đổi sang P.${ovr.newRoom ?? 'mới'}`;
    case 'ONLINE_SWITCH':
      return 'Học online';
    case 'MAKEUP_CLASS':
      return 'Học bù';
  }
}

export const DayCardStack: React.FC<DayCardStackProps> = ({
  dayCell,
  upcomingFocusItems = [],
  isFirstRunEmpty = false,
  onOpenSettings,
  onEnableDemo,
  onCreateManualItem,
  onDeleteItem,
  onOpenUrl,
  onMarkRead,
  onTogglePin,
  onQuickOverrideClass,
  onRemoveOverride,
  onJumpToDate,
}) => {
  const [editingRoomClassId, setEditingRoomClassId] = useState<string | null>(null);
  const [roomInput, setRoomInput] = useState('');
  const [campusInput, setCampusInput] = useState<CampusCode>('CS2');
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualCourseCode, setManualCourseCode] = useState('');
  const [manualCategory, setManualCategory] = useState<ItemCategory>('DEADLINE');
  const [manualTime, setManualTime] = useState('23:55');
  const [manualCampus, setManualCampus] = useState<CampusCode>('UNKNOWN');
  const [manualLocation, setManualLocation] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!dayCell) {
    return (
      <section className="px-panel p-5">
        <p className="text-[14px] text-[var(--ink-muted)]">
          Chọn một ngày trên lịch để xem chi tiết.
        </p>
      </section>
    );
  }

  const entries =
    dayCell.itemEntries && dayCell.itemEntries.length > 0
      ? dayCell.itemEntries
      : dayCell.items.map((item) => ({
          item,
          milestoneType: 'EVENT_OCCURRENCE' as const,
        }));

  const totalCount =
    dayCell.classes.length + dayCell.exams.length + entries.length;

  const entryItemIds = new Set(entries.map((e) => e.item.id));
  const nearbyUpcoming =
    totalCount === 0
      ? upcomingFocusItems
          .slice(1) // index 0 is already displayed in the top urgent alert banner
          .filter((it) => !entryItemIds.has(it.id))
          .slice(0, 2)
      : [];

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    await onCreateManualItem({
      title: manualTitle.trim(),
      courseCode: manualCourseCode.trim() || undefined,
      category: manualCategory,
      date: dayCell.date,
      time: manualTime,
      campus: manualCampus,
      locationText: manualLocation.trim() || undefined,
      note: manualNote.trim() || undefined,
    });
    setManualTitle('');
    setManualCourseCode('');
    setManualLocation('');
    setManualNote('');
    setShowAddForm(false);
  };

  return (
    <section
      key={dayCell.date}
      className="px-panel px-animate-in p-4 md:p-5 flex flex-col gap-3.5 max-h-[680px] overflow-y-auto"
    >
      {/* Sticky Header */}
      <div className="sticky -top-4 md:-top-5 z-10 bg-[var(--paper-cream)] pt-1 pb-2.5 border-b border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-bold">{formatViDateHeading(dayCell.date)}</h2>
          <span className="font-mono-px text-[12px] font-medium text-[var(--ink-muted)]">
            {totalCount} mục
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="px-btn py-1 px-2.5 text-[12.5px]"
        >
          {showAddForm ? 'Đóng' : '+ Thêm việc'}
        </button>
      </div>

      {/* Inline Add Manual Deadline / Event */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleSaveManual(e)}
          className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2"
        >
          <p className="text-[13px] font-semibold">
            Thêm việc / hạn nộp ngày {formatVietnamDateShort(dayCell.date)}
          </p>
          <input
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Tên bài tập, lịch hẹn hoặc việc cần làm..."
            className="px-input text-[13px]"
            required
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              aria-label="Loại việc"
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value as ItemCategory)}
              className="px-input text-[12.5px] py-1.5"
            >
              <option value="DEADLINE">Hạn nộp</option>
              <option value="HOC_PHI">Học phí</option>
              <option value="CHUYEN_DE">Chuyên đề</option>
              <option value="DRL">Điểm rèn luyện</option>
              <option value="LICH_THI">Lịch thi</option>
              <option value="OTHER">Ghi chú khác</option>
            </select>
            <input
              type="time"
              aria-label="Giờ"
              value={manualTime}
              onChange={(e) => setManualTime(e.target.value)}
              className="px-input text-[12.5px] py-1.5"
            />
            <select
              aria-label="Cơ sở"
              value={manualCampus}
              onChange={(e) => setManualCampus(e.target.value as CampusCode)}
              className="px-input text-[12.5px] py-1.5"
            >
              <option value="UNKNOWN">Không rõ cơ sở</option>
              <option value="CS1">CS1 Nguyễn Văn Cừ</option>
              <option value="CS2">CS2 Linh Trung</option>
              <option value="ONLINE">Trực tuyến</option>
            </select>
            <input
              type="text"
              value={manualCourseCode}
              onChange={(e) => setManualCourseCode(e.target.value)}
              placeholder="Mã môn (tùy chọn)"
              className="px-input text-[12.5px] py-1.5"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={manualLocation}
              onChange={(e) => setManualLocation(e.target.value)}
              placeholder="Phòng / địa điểm (tùy chọn)"
              className="px-input text-[12.5px] py-1.5"
            />
            <input
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Ghi chú ngắn (tùy chọn)"
              className="px-input text-[12.5px] py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-btn py-1 text-[12.5px]"
            >
              Hủy
            </button>
            <button type="submit" className="px-btn px-btn-primary py-1 text-[12.5px]">
              Lưu lên lịch
            </button>
          </div>
        </form>
      )}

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
          <p className="font-semibold">Hôm nay có lịch ở cả hai cơ sở</p>
          <p className="mt-0.5 text-[13px] opacity-95">
            Nhớ trừ hao thời gian di chuyển giữa CS1 (Nguyễn Văn Cừ) và CS2 (Linh Trung) nhé.
          </p>
        </div>
      )}

      {totalCount === 0 && isFirstRunEmpty && (
        <div className="p-4 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-3">
          <div>
            <h3 className="text-[15.5px] font-bold">Bắt đầu dùng USTODATE</h3>
            <p className="text-[13px] text-[var(--ink-muted)] mt-1 leading-relaxed">
              Chưa có lịch học hay thông báo nào. Bạn có thể nối Moodle, Outlook, Portal trường hoặc tự thêm việc ngay bằng nút phía trên.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-btn px-btn-primary text-[12.5px]"
              >
                Kết nối kênh trường
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-btn text-[12.5px]"
            >
              + Thêm việc đầu tiên
            </button>
            {onEnableDemo && (
              <button
                type="button"
                onClick={onEnableDemo}
                className="text-[12.5px] font-medium underline text-[var(--ink-muted)] hover:text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 px-1"
              >
                Xem thử dữ liệu mẫu
              </button>
            )}
          </div>
        </div>
      )}

      {totalCount === 0 && !isFirstRunEmpty && (
        <div className="py-8 flex flex-col items-center text-center text-[14px] text-[var(--ink-muted)] px-notebook-rule rounded-[4px]">
          <PixelCoffeeMug size={30} />
          <p className="font-semibold text-[var(--ink-outline)] mt-2">
            Hôm nay trống lịch học và chưa có hạn nộp nào
          </p>
          <p className="mt-1 text-[13px] max-w-xs">
            Bạn có thể kéo thả file PDF, Word, Excel vào cửa sổ hoặc bấm + Thêm việc ở góc trên.
          </p>
        </div>
      )}

      {/* Exams */}
      {dayCell.exams.map((ex, idx) => (
        <article
          key={ex.id}
          className="px-stagger-card p-3.5 rounded-[4px] border border-[var(--line-subtle)]"
          style={
            {
              '--stagger-idx': idx,
              backgroundColor: 'var(--paper-soft)',
              borderLeft: '4px solid #9333EA',
            } as React.CSSProperties
          }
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

      {/* Classes (with Sudden Override Detection & Inline Room Editor) */}
      {dayCell.classes.map((cls, idx) => {
        const isCancelled = cls.override?.overrideType === 'CANCELLED';
        const hasOverride = Boolean(cls.override);
        const isEditingRoom = editingRoomClassId === cls.id;

        return (
          <article
            key={cls.id}
            className="px-stagger-card p-3.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-1.5"
            style={
              {
                '--stagger-idx': dayCell.exams.length + idx,
                backgroundColor: hasOverride
                  ? 'var(--sticky-sky)'
                  : 'var(--paper-soft)',
                borderLeft: `4px solid ${hasOverride ? '#0D9488' : '#2563EB'}`,
                opacity: isCancelled ? 0.72 : 1,
              } as React.CSSProperties
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono-px text-[12.5px] font-medium text-[var(--ink-muted)]">
                Tiết {cls.startPeriod}–{cls.endPeriod} ({cls.startTime} – {cls.endTime}) · Phòng{' '}
                {cls.room} ({cls.campus})
              </p>
              {cls.override && (
                <span
                  className="font-mono-px text-[11px] font-bold px-1.5 py-0.5 rounded-[3px]"
                  style={{
                    backgroundColor: 'var(--sticky-butter)',
                    color: 'var(--ink-outline)',
                  }}
                >
                  {formatOverrideLabel(cls.override)}
                </span>
              )}
            </div>

            <h3
              className={`text-[15.5px] font-semibold ${
                isCancelled ? 'line-through' : ''
              }`}
            >
              {cls.courseCode} — {cls.courseName}
            </h3>

            {cls.override && (
              <p className="text-[13px] text-[var(--ink-outline)]">
                {cls.override.note}
              </p>
            )}
            {cls.lecturer && (
              <p className="text-[13px] text-[var(--ink-muted)]">
                Giảng viên: {cls.lecturer}
              </p>
            )}

            {isEditingRoom ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="Phòng mới (vd: E105)"
                  className="px-input py-1 text-[12.5px] w-36"
                />
                <select
                  aria-label="Cơ sở mới"
                  value={campusInput}
                  onChange={(e) => setCampusInput(e.target.value as CampusCode)}
                  className="px-input py-1 text-[12.5px]"
                >
                  <option value="CS2">CS2</option>
                  <option value="CS1">CS1</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const cleanRoom = roomInput.trim().toUpperCase();
                    if (!cleanRoom) return;
                    onQuickOverrideClass(cls, dayCell.date, 'ROOM_CHANGE', {
                      newRoom: cleanRoom,
                      newCampus: campusInput,
                    });
                    setEditingRoomClassId(null);
                    setRoomInput('');
                  }}
                  className="px-btn px-btn-primary py-1 text-[12px]"
                >
                  Lưu phòng
                </button>
                <button
                  type="button"
                  onClick={() => setEditingRoomClassId(null)}
                  className="text-[12px] text-[var(--ink-muted)] cursor-pointer bg-transparent border-0 px-1"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-[12px] text-[var(--ink-muted)]">
                {cls.override ? (
                  <button
                    type="button"
                    onClick={() => onRemoveOverride(cls.override!.id)}
                    className="underline cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                  >
                    Khôi phục lịch gốc
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoomClassId(cls.id);
                        setRoomInput('');
                        setCampusInput(cls.campus === 'CS1' ? 'CS1' : 'CS2');
                      }}
                      className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                    >
                      Đổi phòng
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickOverrideClass(cls, dayCell.date, 'CANCELLED')}
                      className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                    >
                      Báo nghỉ
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickOverrideClass(cls, dayCell.date, 'ONLINE_SWITCH')}
                      className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                    >
                      Học Online
                    </button>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}

      {/* Announcements / Mail / Seminars / Tuition / Deadlines */}
      {entries.map(({ item, milestoneType }, idx) => {
        const isDeadlineView = milestoneType === 'DEADLINE_MILESTONE';
        const targetIso = isDeadlineView
          ? item.deadlineAt
          : (item.eventStartAt ?? item.deadlineAt);
        const countdown = formatCountdownVi(targetIso);
        const exactTime = formatExactViDateTime(targetIso);
        const cleanLocation = formatCleanLocation(item.campus, item.locationText);
        const showSummary = !isSummaryRepeatingTitle(item.title, item.summary);
        return (
          <article
            key={`${item.id}-${milestoneType}`}
            className="px-stagger-card p-3.5 rounded-[4px] border border-[var(--line-subtle)] flex flex-col gap-2"
            style={
              {
                '--stagger-idx': dayCell.exams.length + dayCell.classes.length + idx,
                backgroundColor: 'var(--paper-soft)',
                borderLeft: `4px solid ${categoryAccentColor(item.category)}`,
              } as React.CSSProperties
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <p className="font-medium text-[var(--ink-muted)]">
                {isDeadlineView ? 'Hạn đăng ký / Nộp' : CATEGORY_LABELS_VI[item.category]} ·{' '}
                {SOURCE_LABELS_VI[item.source]}
                {cleanLocation ? ` · ${cleanLocation}` : ''}
              </p>
              {countdown && (
                <span
                  className="font-mono-px text-[11.5px] font-semibold px-1.5 py-0.5 rounded-[3px]"
                  style={{ backgroundColor: 'var(--sticky-butter)' }}
                >
                  {countdown}
                </span>
              )}
            </div>

            <h3 className="text-[15.5px] font-semibold leading-snug">{item.title}</h3>

            {exactTime && (item.deadlineAt || item.eventStartAt) && (
              <p className="font-mono-px text-[12px] font-semibold text-[var(--ink-muted)]">
                {isDeadlineView ? `Hạn chót: ${exactTime}` : `Thời gian: ${exactTime}`}
              </p>
            )}

            {showSummary && (
              <p className="text-[14px] font-normal leading-relaxed">{item.summary}</p>
            )}

            {item.deadlineAt &&
              item.eventStartAt &&
              toVietnamDateKey(item.deadlineAt) !== toVietnamDateKey(item.eventStartAt) && (
                <p className="font-mono-px text-[12px] text-[var(--ink-muted)]">
                  {isDeadlineView
                    ? `Diễn ra ngày ${formatVietnamDateShort(item.eventStartAt)}`
                    : `Hạn đăng ký/nộp: ${formatVietnamDateShort(item.deadlineAt)}`}
                </p>
              )}

            {expandedItemIds[item.id] && (
              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed p-2.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-cream)] max-h-44 overflow-y-auto">
                {item.rawContent}
              </pre>
            )}

            {item.attachmentNames.length > 0 && (
              <p className="text-[12.5px] text-[var(--ink-muted)]">
                Tệp đính kèm: {item.attachmentNames.join(', ')}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--line-subtle)]">
              <div className="flex items-center gap-3">
                {item.registrationUrl && (
                  <button
                    type="button"
                    onClick={() => onOpenUrl(item.registrationUrl!)}
                    className="px-btn px-btn-primary py-1 text-[12.5px]"
                  >
                    Mở biểu mẫu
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
                {item.rawContent.trim().length > item.summary.trim().length + 20 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedItemIds((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id],
                      }))
                    }
                    className="text-[12.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 p-0"
                  >
                    {expandedItemIds[item.id] ? 'Thu gọn' : 'Chi tiết'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-[12.5px] font-medium text-[var(--ink-muted)]">
                <button
                  type="button"
                  onClick={() => onTogglePin(item.id)}
                  className="inline-flex items-center gap-1 cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                >
                  <PixelPinFlag pinned={item.isPinned} size={10} />
                  <span>{item.isPinned ? 'Đã ghim' : 'Ghim'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMarkRead(item.id, !item.isRead)}
                  className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                >
                  {item.isRead ? 'Đã xem ✓' : 'Đánh dấu đã xem'}
                </button>
                {confirmDeleteId === item.id ? (
                  <span className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteItem(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="cursor-pointer bg-transparent border-0 p-0 font-semibold text-[var(--conflict-fg)]"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="cursor-pointer bg-transparent border-0 p-0 text-inherit"
                    >
                      Hủy
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--conflict-fg)]"
                  >
                    Xóa
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}

      {/* Focus block: Upcoming deadlines within next few days */}
      {nearbyUpcoming.length > 0 && (
        <div className="pt-2 border-t border-[var(--line-subtle)] flex flex-col gap-2">
          <p className="text-[12.5px] font-semibold text-[var(--ink-muted)]">
            Sắp tới hạn trong vài ngày tới
          </p>
          {nearbyUpcoming.map((up) => {
            const target = toVietnamDateKey(
              up.deadlineAt ?? up.eventStartAt ?? up.publishedAt,
            );
            return (
              <div
                key={up.id}
                className="px-3 py-2 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex items-center justify-between gap-2 text-[13px]"
              >
                <span className="truncate font-medium">{up.title}</span>
                {onJumpToDate && (
                  <button
                    type="button"
                    onClick={() => onJumpToDate(target)}
                    className="font-mono-px text-[12px] font-semibold underline shrink-0 cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-outline)]"
                  >
                    {formatVietnamDateShort(target)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
