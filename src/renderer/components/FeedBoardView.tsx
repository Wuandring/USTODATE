import React, { useMemo, useState } from 'react';
import { toVietnamDateKey } from '../../shared/date-utils';
import {
  CATEGORY_LABELS_VI,
  SOURCE_LABELS_VI,
} from '../../shared/hcmus-constants';
import type {
  CampusCode,
  ItemCategory,
  UnifiedAcademicItem,
} from '../../shared/types';

interface FeedBoardViewProps {
  items: UnifiedAcademicItem[];
  onOpenUrl: (url: string) => void;
  onMarkRead: (id: string, isRead: boolean) => void;
  onTogglePin: (id: string) => void;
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
  onJumpToDate,
}) => {
  const [selectedCat, setSelectedCat] = useState<ItemCategory | 'ALL'>('ALL');
  const [selectedCampus, setSelectedCampus] = useState<CampusCode | 'ALL'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (selectedCat !== 'ALL' && it.category !== selectedCat) return false;
      if (selectedCampus !== 'ALL' && it.campus !== selectedCampus) return false;
      return true;
    });
  }, [items, selectedCat, selectedCampus]);

  return (
    <section className="px-panel p-4 md:p-5 flex flex-col gap-4">
      {/* Single Clean Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line-subtle)]">
        <div>
          <h1 className="text-[19px] font-bold">Hộp tin đã lọc ({filtered.length})</h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
            Chỉ giữ lại thông báo học tập, điểm rèn luyện, chuyên đề và học phí từ các kênh trường
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-[14px] text-[var(--ink-muted)]">
          <p className="font-semibold text-[var(--ink-outline)]">
            Không có thông báo nào khớp bộ lọc hiện tại
          </p>
          <p className="mt-1 text-[13px]">
            Thử chọn lại &ldquo;Tất cả&rdquo; hoặc bấm Đồng bộ trên thanh công cụ.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item, idx) => {
            const targetDate = toVietnamDateKey(
              item.deadlineAt ?? item.eventStartAt ?? item.publishedAt,
            );
            const isExpanded = expandedId === item.id;
            return (
              <article
                key={item.id}
                className="px-stagger-card p-4 rounded-[4px] border border-[var(--line-subtle)] flex flex-col justify-between gap-3"
                style={
                  {
                    '--stagger-idx': idx,
                    backgroundColor: item.isRead
                      ? 'var(--paper-soft)'
                      : 'var(--paper-cream)',
                    opacity: item.isRead ? 0.8 : 1,
                  } as React.CSSProperties
                }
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
                      Lịch {targetDate}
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
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
