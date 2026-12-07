import React, { useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, ExternalLink, MapPin, Paperclip } from 'lucide-react';
import { CATEGORY_LABELS_VI } from '../../shared/hcmus-constants';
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
    <div className="cel-card p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold">
            Hộp thư & Tin tức đã lọc ({filtered.length})
          </h2>
          <p className="text-xs font-bold opacity-75">
            Gom đủ ĐRL, Chuyên đề, Mail Giảng viên, FIT Moodle và Group Facebook
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'CS1', 'CS2', 'ONLINE'] as Array<CampusCode | 'ALL'>).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedCampus(c)}
              className="cel-btn px-2.5 py-1 text-xs font-extrabold"
              style={{
                backgroundColor:
                  selectedCampus === c ? 'var(--sticky-mint)' : 'var(--paper-soft)',
              }}
            >
              {c === 'ALL' ? 'Mọi cơ sở' : c}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCat('ALL')}
          className="cel-btn px-3 py-1 text-xs font-extrabold"
          style={{
            backgroundColor:
              selectedCat === 'ALL' ? 'var(--sticky-butter)' : 'var(--paper-soft)',
          }}
        >
          Tất cả ({items.length})
        </button>
        {(
          ['DRL', 'CHUYEN_DE', 'GIANG_VIEN', 'DEADLINE', 'LICH_THI', 'HOC_VU'] as ItemCategory[]
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
            className="cel-btn px-3 py-1 text-xs font-extrabold"
            style={{
              backgroundColor:
                selectedCat === cat ? 'var(--sticky-butter)' : 'var(--paper-soft)',
            }}
          >
            {CATEGORY_LABELS_VI[cat]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div
          className="p-8 rounded-2xl border-2 border-dashed border-[var(--ink-outline)] text-center"
          style={{ backgroundColor: 'var(--paper-soft)' }}
        >
          <p className="font-display text-lg font-bold">Chưa có tin nào trong mục này</p>
          <p className="text-xs opacity-75 mt-1">
            Thử bấm "Đồng bộ ngay" hoặc thả file PDF/DOCX/XLSX vào bàn học để app tự phân loại.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => {
            const targetDate = (
              item.deadlineAt ??
              item.eventStartAt ??
              item.publishedAt
            ).slice(0, 10);
            const isExpanded = expandedId === item.id;
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl border-2 border-[var(--ink-outline)] flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: item.isRead
                    ? 'var(--paper-soft)'
                    : 'var(--paper-cream)',
                }}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="sticker-chip font-extrabold">
                      {CATEGORY_LABELS_VI[item.category]} • {item.source}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePin(item.id)}
                        className="p-1 rounded-lg border border-[var(--ink-outline)] bg-[var(--paper-cream)] cursor-pointer"
                        title="Ghim tin"
                      >
                        <Bookmark
                          className="w-3.5 h-3.5"
                          fill={item.isPinned ? '#ffb703' : 'none'}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id, !item.isRead)}
                        className="p-1 rounded-lg border border-[var(--ink-outline)] bg-[var(--paper-cream)] cursor-pointer"
                        title="Đánh dấu đã đọc"
                      >
                        <CheckCircle2
                          className="w-3.5 h-3.5"
                          color={item.isRead ? '#2b8a3e' : '#546a73'}
                        />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display text-base font-extrabold leading-snug">
                    {item.title}
                  </h3>

                  <div
                    className="p-2.5 rounded-xl border border-[var(--ink-outline)] text-xs font-semibold"
                    style={{ backgroundColor: 'var(--sticky-butter)' }}
                  >
                    {item.summary}
                  </div>

                  {isExpanded && (
                    <pre
                      className="whitespace-pre-wrap font-sans text-xs p-2.5 rounded-xl border border-[var(--ink-outline)] max-h-48 overflow-y-auto"
                      style={{ backgroundColor: 'var(--paper-soft)' }}
                    >
                      {item.rawContent}
                    </pre>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-[11px] font-extrabold">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {item.campus}
                    </span>
                    {item.attachmentNames.length > 0 && (
                      <span className="inline-flex items-center gap-1 opacity-75">
                        <Paperclip className="w-3 h-3" />
                        {item.attachmentNames.length} tệp
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : item.id)
                      }
                      className="cel-btn px-2 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--paper-soft)' }}
                    >
                      {isExpanded ? 'Thu gọn' : 'Xem gốc'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToDate(targetDate)}
                      className="cel-btn px-2 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--sticky-mint)' }}
                    >
                      📅 {targetDate}
                    </button>
                    {item.registrationUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenUrl(item.registrationUrl!)}
                        className="cel-btn px-2 py-1 text-[11px] font-extrabold inline-flex items-center gap-1"
                        style={{ backgroundColor: 'var(--sticky-peach)' }}
                      >
                        <ExternalLink className="w-3 h-3" /> Form ĐK
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
