import React, { useMemo, useState } from 'react';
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
  CampusCode,
  ItemCategory,
  SourceType,
  UnifiedAcademicItem,
} from '../../shared/types';

interface FeedBoardViewProps {
  items: UnifiedAcademicItem[];
  onOpenUrl: (url: string) => void;
  onMarkRead: (id: string, isRead: boolean) => void;
  onTogglePin: (id: string) => void;
  onDeleteItem: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onCreateManualItem: (input: ManualItemInput) => Promise<void>;
  onJumpToDate: (date: string) => void;
}

const CATEGORY_TABS: Array<{ id: ItemCategory | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'DRL', label: 'Điểm rèn luyện' },
  { id: 'CHUYEN_DE', label: 'Chuyên đề' },
  { id: 'HOC_PHI', label: 'Học phí & ĐKHP' },
  { id: 'GIANG_VIEN', label: 'Giảng viên' },
  { id: 'DEADLINE', label: 'Deadline' },
  { id: 'LICH_THI', label: 'Lịch thi' },
];

export const FeedBoardView: React.FC<FeedBoardViewProps> = ({
  items,
  onOpenUrl,
  onMarkRead,
  onTogglePin,
  onDeleteItem,
  onMarkAllRead,
  onCreateManualItem,
  onJumpToDate,
}) => {
  const [selectedCat, setSelectedCat] = useState<ItemCategory | 'ALL'>('ALL');
  const [selectedCampus, setSelectedCampus] = useState<CampusCode | 'ALL'>('ALL');
  const [selectedSource, setSelectedSource] = useState<SourceType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNREAD' | 'IMPORTANT' | 'PINNED'>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [manualTitle, setManualTitle] = useState('');
  const [manualDate, setManualDate] = useState(todayVietnamDateKey());
  const [manualTime, setManualTime] = useState('23:55');
  const [manualCategory, setManualCategory] = useState<ItemCategory>('DEADLINE');
  const [manualCampus, setManualCampus] = useState<CampusCode>('UNKNOWN');
  const [manualNote, setManualNote] = useState('');

  const unreadCount = useMemo(
    () => items.filter((it) => !it.isRead).length,
    [items],
  );

  const [visibleCount, setVisibleCount] = useState(60);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedCat !== 'ALL' && it.category !== selectedCat) return false;
      if (selectedCampus !== 'ALL' && it.campus !== selectedCampus) return false;
      if (selectedSource !== 'ALL' && it.source !== selectedSource) return false;
      if (statusFilter === 'UNREAD' && it.isRead) return false;
      if (statusFilter === 'IMPORTANT' && (!it.isImportant || it.isRead)) return false;
      if (statusFilter === 'PINNED' && !it.isPinned) return false;
      if (q) {
        const hay = `${it.title} ${it.summary} ${it.courseCode ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCat, selectedCampus, selectedSource, statusFilter, query]);

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    await onCreateManualItem({
      title: manualTitle.trim(),
      category: manualCategory,
      date: manualDate,
      time: manualTime,
      campus: manualCampus,
      note: manualNote.trim() || undefined,
    });
    setManualTitle('');
    setManualNote('');
    setShowAddForm(false);
  };

  return (
    <section className="px-panel p-4 md:p-5 flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 pb-3 border-b border-[var(--line-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[19px] font-bold">Hộp tin đã lọc ({filtered.length})</h1>
            <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
              Thông báo học tập, điểm rèn luyện, chuyên đề và học phí từ các kênh đã nối
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkAllRead()}
                className="px-btn text-[12.5px]"
              >
                Đánh dấu đã xem hết ({unreadCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-btn px-btn-primary text-[12.5px]"
            >
              {showAddForm ? 'Đóng' : '+ Thêm việc'}
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={(e) => void handleSaveManual(e)}
            className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Tiêu đề việc hoặc hạn nộp..."
                className="px-input text-[13px] sm:col-span-2"
                required
              />
              <input
                type="date"
                aria-label="Ngày"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="px-input text-[12.5px]"
                required
              />
              <input
                type="time"
                aria-label="Giờ"
                value={manualTime}
                onChange={(e) => setManualTime(e.target.value)}
                className="px-input text-[12.5px]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
              <select
                aria-label="Loại"
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value as ItemCategory)}
                className="px-input text-[12.5px]"
              >
                <option value="DEADLINE">Hạn nộp</option>
                <option value="HOC_PHI">Học phí</option>
                <option value="CHUYEN_DE">Chuyên đề</option>
                <option value="DRL">Điểm rèn luyện</option>
                <option value="OTHER">Việc khác</option>
              </select>
              <select
                aria-label="Cơ sở"
                value={manualCampus}
                onChange={(e) => setManualCampus(e.target.value as CampusCode)}
                className="px-input text-[12.5px]"
              >
                <option value="UNKNOWN">Không rõ cơ sở</option>
                <option value="CS1">CS1 Nguyễn Văn Cừ</option>
                <option value="CS2">CS2 Linh Trung</option>
                <option value="ONLINE">Trực tuyến</option>
              </select>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Ghi chú ngắn (tùy chọn)"
                className="px-input text-[12.5px]"
              />
              <button type="submit" className="px-btn px-btn-primary text-[12.5px]">
                Lưu mục mới
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-segment-group" role="group" aria-label="Lọc theo loại tin">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCat(tab.id)}
                  className={`px-segment-btn ${selectedCat === tab.id ? 'is-active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Lọc nhanh hộp tin"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Lọc nhanh theo tiêu đề, mã môn..."
              className="px-input text-[13px] py-1.5 flex-1 min-w-[200px]"
            />

            <select
              aria-label="Lọc theo nguồn"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value as SourceType | 'ALL')}
              className="px-input text-[13px] font-semibold py-1.5"
            >
              <option value="ALL">Mọi nguồn</option>
              <option value="HCMUS_MOODLE">Moodle Trường</option>
              <option value="FIT_MOODLE">Moodle Khoa CNTT</option>
              <option value="OUTLOOK">Mail trường</option>
              <option value="FB_GROUP">Group FB</option>
              <option value="HCMUS_WEB">Web trường</option>
              <option value="FIT_WEB">Trang tin FIT</option>
              <option value="MANUAL">Tự thêm</option>
            </select>

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'UNREAD' | 'IMPORTANT' | 'PINNED')
              }
              className="px-input text-[13px] font-semibold py-1.5"
            >
              <option value="ALL">Tất cả tin</option>
              <option value="IMPORTANT">Quan trọng chưa xem</option>
              <option value="UNREAD">Chưa xem</option>
              <option value="PINNED">Đã ghim</option>
            </select>

            <select
              aria-label="Lọc theo cơ sở"
              value={selectedCampus}
              onChange={(e) => setSelectedCampus(e.target.value as CampusCode | 'ALL')}
              className="px-input text-[13px] font-semibold py-1.5"
            >
              <option value="ALL">Mọi cơ sở</option>
              <option value="CS1">CS1 · Nguyễn Văn Cừ</option>
              <option value="CS2">CS2 · Linh Trung</option>
              <option value="ONLINE">Trực tuyến</option>
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-[14px] text-[var(--ink-muted)]">
          <p className="font-semibold text-[var(--ink-outline)]">
            Không có thông báo nào khớp bộ lọc hiện tại
          </p>
          <p className="mt-1 text-[13px]">
            Thử đổi bộ lọc hoặc bấm Làm mới ở thanh trên.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.slice(0, visibleCount).map((item) => {
            const targetDate = toVietnamDateKey(
              item.deadlineAt ?? item.eventStartAt ?? item.publishedAt,
            );
            const isExpanded = expandedId === item.id;
            return (
              <article
                key={item.id}
                className="px-stagger-card p-4 rounded-[4px] border border-[var(--line-subtle)] flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: item.isRead
                    ? 'var(--paper-soft)'
                    : 'var(--paper-cream)',
                  opacity: item.isRead ? 0.8 : 1,
                }}
              >
                <div className="flex flex-col gap-1.5">
                  <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
                    {CATEGORY_LABELS_VI[item.category]} · {SOURCE_LABELS_VI[item.source]}
                    {item.campus !== 'UNKNOWN' ? ` · ${item.campus}` : ''}
                  </p>

                  <h2 className="text-[15.5px] font-semibold leading-snug">
                    {item.title}
                  </h2>

                  <p className="text-[14px] font-normal leading-relaxed">
                    {item.summary}
                  </p>

                  {item.attachmentNames.length > 0 && (
                    <p className="text-[12.5px] text-[var(--ink-muted)]">
                      Đính kèm: {item.attachmentNames.join(', ')}
                    </p>
                  )}

                  {isExpanded && (
                    <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] max-h-48 overflow-y-auto mt-1">
                      {item.rawContent}
                    </pre>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line-subtle)] text-[12.5px]">
                  <div className="flex items-center gap-3">
                    {item.registrationUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenUrl(item.registrationUrl!)}
                        className="px-btn px-btn-primary py-1 text-[12.5px]"
                      >
                        Mở form ĐK
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onJumpToDate(targetDate)}
                      className="font-semibold underline underline-offset-2 text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 p-0"
                    >
                      Lịch {formatVietnamDateShort(targetDate)}
                    </button>
                  </div>

                  <div className="flex items-center gap-3 font-medium text-[var(--ink-muted)]">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="cursor-pointer bg-transparent border-0 p-0 text-inherit hover:text-[var(--ink-outline)]"
                    >
                      {isExpanded ? 'Thu gọn' : 'Chi tiết'}
                    </button>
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
                      {item.isRead ? 'Đã xem ✓' : 'Đã xem'}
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
                          Xác nhận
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
        </div>
      )}
      {filtered.length > visibleCount && (
        <button type="button" className="px-btn self-center" onClick={() => setVisibleCount(count => count + 60)}>
          Xem thêm tin ({filtered.length - visibleCount} còn lại)
        </button>
      )}
    </section>
  );
};
