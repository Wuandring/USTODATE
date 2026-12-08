import React, { useEffect, useRef, useState } from 'react';
import {
  formatVietnamDateShort,
  toVietnamDateKey,
} from '../../shared/date-utils';
import {
  CATEGORY_LABELS_VI,
  SOURCE_LABELS_VI,
} from '../../shared/hcmus-constants';
import type { SearchHit } from '../../shared/types';
import { getBridge } from '../lib/bridge';
import { PixelSearchIcon } from './PixelSprites';

interface SpotlightSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectDateFromItem: (isoOrDate: string) => void;
  onOpenUrl: (url: string) => void;
}

const QUICK_HINTS = ['chuyen de', 'drl', 'hoc phi', 'doi phong', 'cs2'];

export const SpotlightSearchModal: React.FC<SpotlightSearchModalProps> = ({
  open,
  onClose,
  onSelectDateFromItem,
  onOpenUrl,
}) => {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 30);
    let active = true;
    void getBridge()
      .searchItems({ query, limit: 20 })
      .then((res) => {
        if (active) {
          setHits(res);
          setActiveIndex(0);
        }
      });
    return () => {
      active = false;
    };
  }, [open, query]);

  if (!open) return null;

  const openHitAt = (index: number) => {
    const selected = hits[index];
    if (!selected) return;
    const targetDate = toVietnamDateKey(
      selected.item.deadlineAt ??
        selected.item.eventStartAt ??
        selected.item.publishedAt,
    );
    onSelectDateFromItem(targetDate);
    onClose();
  };

  return (
    <div
      className="px-modal-backdrop fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="px-panel px-modal-pop w-full max-w-2xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--line-subtle)]">
          <PixelSearchIcon size={16} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((idx) =>
                  hits.length > 0 ? Math.min(idx + 1, hits.length - 1) : 0,
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((idx) => Math.max(idx - 1, 0));
              } else if (e.key === 'Enter' && hits.length > 0) {
                e.preventDefault();
                openHitAt(activeIndex);
              }
            }}
            placeholder="Tìm không dấu: drl, chuyên đề cs2, học phí, tên thầy cô..."
            className="w-full bg-transparent outline-none text-[15px] font-medium"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="px-btn py-1 px-2.5 text-[12.5px]"
          >
            Esc
          </button>
        </div>

        {/* Hint Strip + Keyboard Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--ink-muted)] font-medium">Gợi ý:</span>
            {QUICK_HINTS.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => setQuery(hint)}
                className="font-mono-px px-2 py-0.5 rounded-[3px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] hover:bg-[var(--accent-active)] cursor-pointer text-[var(--ink-outline)]"
              >
                {hint}
              </button>
            ))}
          </div>
          <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
            ↑↓ chọn · Enter mở · Esc đóng
          </span>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto flex flex-col gap-2.5 pr-1">
          {hits.length === 0 ? (
            <p className="text-center py-8 text-[14px] text-[var(--ink-muted)]">
              Không tìm thấy mục nào khớp với &ldquo;{query}&rdquo;.
            </p>
          ) : (
            hits.map(({ item }, idx) => {
              const targetDate = toVietnamDateKey(
                item.deadlineAt ?? item.eventStartAt ?? item.publishedAt,
              );
              const isSelected = idx === activeIndex;
              return (
                <article
                  key={item.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className="p-3.5 rounded-[4px] border flex flex-col gap-1.5 transition-colors"
                  style={{
                    borderColor: isSelected
                      ? 'var(--hl-selected-border)'
                      : 'var(--line-subtle)',
                    backgroundColor: isSelected
                      ? 'var(--hl-selected-bg)'
                      : 'var(--paper-soft)',
                  }}
                >
                  <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
                    {CATEGORY_LABELS_VI[item.category]} · {SOURCE_LABELS_VI[item.source]}
                    {item.campus !== 'UNKNOWN' ? ` · ${item.campus}` : ''}
                  </p>
                  <h3 className="text-[15px] font-semibold">{item.title}</h3>
                  <p className="text-[14px] font-normal leading-relaxed">
                    {item.summary}
                  </p>
                  <div className="flex items-center justify-end gap-3 pt-1 text-[12.5px]">
                    <button
                      type="button"
                      onClick={() => openHitAt(idx)}
                      className="px-btn px-btn-primary py-1 text-[12.5px]"
                    >
                      Mở ngày {formatVietnamDateShort(targetDate)}
                    </button>
                    {item.registrationUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenUrl(item.registrationUrl!)}
                        className="font-semibold underline underline-offset-2 text-[var(--ink-outline)] cursor-pointer bg-transparent border-0 p-0"
                      >
                        Form đăng ký
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
