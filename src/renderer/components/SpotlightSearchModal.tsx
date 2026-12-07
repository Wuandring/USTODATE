import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, MapPin, Search, X } from 'lucide-react';
import { CATEGORY_LABELS_VI } from '../../shared/hcmus-constants';
import type { SearchHit } from '../../shared/types';
import { getBridge } from '../lib/bridge';

interface SpotlightSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectDateFromItem: (isoOrDate: string) => void;
  onOpenUrl: (url: string) => void;
}

const QUICK_HINTS = [
  'chuyen de cs2',
  'drl',
  'cs1',
  'doi phong',
  'lab 03',
];

export const SpotlightSearchModal: React.FC<SpotlightSearchModalProps> = ({
  open,
  onClose,
  onSelectDateFromItem,
  onOpenUrl,
}) => {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 30);
    let active = true;
    void getBridge()
      .searchItems({ query, limit: 20 })
      .then((res) => {
        if (active) setHits(res);
      });
    return () => {
      active = false;
    };
  }, [open, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="cel-card w-full max-w-2xl p-4"
        style={{ backgroundColor: 'var(--paper-cream)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 pb-3 border-b-2 border-[var(--ink-outline)]">
          <Search className="w-5 h-5 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Tìm thông minh không dấu: drl, chuyen de cs2, ten giang vien, ma mon..."
            className="w-full bg-transparent outline-none text-base font-bold"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="cel-btn p-1"
            style={{ backgroundColor: 'var(--paper-soft)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hint chips */}
        <div className="flex flex-wrap items-center gap-1.5 py-2.5">
          <span className="text-[11px] font-bold opacity-70">Gợi ý nhanh:</span>
          {QUICK_HINTS.map((hint) => (
            <button
              key={hint}
              type="button"
              onClick={() => setQuery(hint)}
              className="px-2 py-0.5 rounded-full border border-[var(--ink-outline)] text-[11px] font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--sticky-butter)' }}
            >
              {hint}
            </button>
          ))}
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto flex flex-col gap-2 pr-1">
          {hits.length === 0 ? (
            <p className="text-center py-8 text-sm font-bold opacity-70">
              Không tìm thấy mục nào khớp với "{query}".
            </p>
          ) : (
            hits.map(({ item }) => {
              const targetDate = (
                item.deadlineAt ??
                item.eventStartAt ??
                item.publishedAt
              ).slice(0, 10);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border-2 border-[var(--ink-outline)] flex flex-col gap-1.5"
                  style={{ backgroundColor: 'var(--paper-soft)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="sticker-chip font-extrabold">
                      {CATEGORY_LABELS_VI[item.category]} • {item.source}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold">
                      <MapPin className="w-3 h-3" />
                      {item.campus}
                    </span>
                  </div>
                  <p className="font-display text-base font-extrabold">{item.title}</p>
                  <p className="text-xs font-semibold opacity-90">{item.summary}</p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDateFromItem(targetDate);
                        onClose();
                      }}
                      className="cel-btn px-2.5 py-1 text-xs font-extrabold"
                      style={{ backgroundColor: 'var(--sticky-mint)' }}
                    >
                      📅 Xem trên Lịch ({targetDate})
                    </button>
                    {item.registrationUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenUrl(item.registrationUrl!)}
                        className="cel-btn px-2.5 py-1 text-xs font-extrabold inline-flex items-center gap-1"
                        style={{ backgroundColor: 'var(--sticky-butter)' }}
                      >
                        <ExternalLink className="w-3 h-3" /> Form ĐK
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
