import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { SecretUpdatePayload } from '../shared/preload-api';
import type {
  AppSettings,
  CalendarDayCell,
  ExamScheduleItem,
  SyncStatusOverview,
  TranscriptOverview,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../shared/types';
import { AcademicSheetsView } from './components/AcademicSheetsView';
import { CozyDeskLamp } from './components/CozyDeskLamp';
import { DayCardStack } from './components/DayCardStack';
import { FeedBoardView } from './components/FeedBoardView';
import {
  type CalendarFilterMode,
  LocketDeskCalendar,
} from './components/LocketDeskCalendar';
import { PixelDeskLogo, PixelSearchIcon } from './components/PixelSprites';
import { SettingsNotebookView } from './components/SettingsNotebookView';
import { SpotlightSearchModal } from './components/SpotlightSearchModal';
import { getBridge } from './lib/bridge';

type DeskTab = 'CALENDAR' | 'FEED' | 'ACADEMIC' | 'SETTINGS';

function todayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export const App: React.FC = () => {
  const bridge = useMemo(() => getBridge(), []);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month1Based, setMonth1Based] = useState(now.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(todayDateStr());
  const [activeTab, setActiveTab] = useState<DeskTab>('CALENDAR');
  const [calendarFilter, setCalendarFilter] = useState<CalendarFilterMode>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);

  const [cells, setCells] = useState<CalendarDayCell[]>([]);
  const [feedItems, setFeedItems] = useState<UnifiedAcademicItem[]>([]);
  const [classes, setClasses] = useState<WeeklyClassSession[]>([]);
  const [exams, setExams] = useState<ExamScheduleItem[]>([]);
  const [transcript, setTranscript] = useState<TranscriptOverview>({
    gpa10: 0,
    gpa4: 0,
    totalCreditsEarned: 0,
    totalCreditsAttempted: 0,
    semesterSummaries: [],
    courses: [],
  });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusOverview | null>(null);
  const [toastBanner, setToastBanner] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const refreshAll = useCallback(async () => {
    const [cal, feed, cls, ex, tr, st, sync] = await Promise.all([
      bridge.getMonthCalendar(year, month1Based),
      bridge.getFeedItems({ limit: 150 }),
      bridge.getWeeklySchedule(),
      bridge.getExamSchedules(),
      bridge.getTranscript(),
      bridge.getSettings(),
      bridge.getSyncStatus(),
    ]);
    setCells(cal);
    setFeedItems(feed);
    setClasses(cls);
    setExams(ex);
    setTranscript(tr);
    setSettings(st);
    setSyncStatus(sync);
  }, [bridge, year, month1Based]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const unsubs = [
      bridge.onQuickSearchRequested(() => setSearchOpen(true)),
      bridge.onDomainUpdated(() => void refreshAll()),
      bridge.onSyncStatusChanged((status) => setSyncStatus(status)),
      bridge.onFocusItemRequested(async (itemId) => {
        const list = await bridge.getFeedItems({ limit: 200 });
        const found = list.find((i) => i.id === itemId);
        if (found) {
          const dt = (found.deadlineAt ?? found.eventStartAt ?? found.publishedAt).slice(
            0,
            10,
          );
          const [y, m] = dt.split('-').map(Number);
          if (y && m) {
            setYear(y);
            setMonth1Based(m);
            setSelectedDate(dt);
            setActiveTab('CALENDAR');
          }
        }
      }),
    ];

    const keyHandler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', keyHandler);
    return () => {
      unsubs.forEach((u) => u());
      window.removeEventListener('keydown', keyHandler);
    };
  }, [bridge, refreshAll]);

  const themeMode = settings?.themeMode ?? 'MORNING';

  const selectedDayCell = useMemo(() => {
    return (
      cells.find((c) => c.date === selectedDate) ??
      cells.find((c) => c.isToday) ??
      cells[0]
    );
  }, [cells, selectedDate]);

  const jumpToDate = (dateStr: string) => {
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setYear(y);
      setMonth1Based(m);
      setSelectedDate(dateStr);
      setActiveTab('CALENDAR');
    }
  };

  const handleIngestFiles = async (paths: string[]) => {
    const res = await bridge.ingestLocalFiles(paths);
    if (res.processed > 0) {
      setToastBanner(`Đã tóm tắt và ghim ${res.processed} tài liệu lên lịch.`);
      setTimeout(() => setToastBanner(''), 3500);
      await refreshAll();
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files)
      .map((f) => (f as File & { path?: string }).path)
      .filter((p): p is string => Boolean(p));
    if (files.length > 0) {
      await handleIngestFiles(files);
    }
  };

  const unreadImportant = feedItems.filter((i) => !i.isRead && i.isImportant).length;

  return (
    <div
      data-theme={themeMode}
      className="indie-desk-backdrop p-3 md:p-5"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      <div className="max-w-[1340px] mx-auto flex flex-col gap-3.5">
        {/* Single Unified Top Bar */}
        <header className="px-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Segmented Navigation */}
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="flex items-center gap-2">
              <PixelDeskLogo size={26} />
              <span className="font-mono-px text-[16px] font-bold tracking-tight">
                USTODATE
              </span>
            </div>

            <nav className="px-segment-group" aria-label="Điều hướng chính">
              {(
                [
                  ['CALENDAR', 'Lịch'],
                  ['FEED', unreadImportant > 0 ? `Hộp tin (${unreadImportant})` : 'Hộp tin'],
                  ['ACADEMIC', 'Học vụ'],
                  ['SETTINGS', 'Cài đặt'],
                ] as Array<[DeskTab, string]>
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`px-segment-btn ${activeTab === tabId ? 'is-active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>

          {/* Inline Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex-1 min-w-[220px] max-w-sm px-3 py-1.5 flex items-center justify-between gap-2 text-[13px] rounded-[5px] border-[1.5px] border-[var(--ink-outline)] bg-[var(--paper-soft)] text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <PixelSearchIcon size={14} />
              <span>Tìm nhanh không dấu...</span>
            </span>
            <kbd className="font-mono-px text-[11px] font-semibold px-1.5 py-0.5 rounded-[3px] border border-[var(--line-subtle)] bg-[var(--paper-cream)] text-[var(--ink-outline)]">
              Ctrl+Shift+U
            </kbd>
          </button>

          {/* Grouped Utility Controls + Pixel Lamp */}
          <div className="flex items-center gap-2">
            <div className="px-segment-group">
              <button
                type="button"
                onClick={() => void handleIngestFiles([])}
                className="px-segment-btn"
                title="Chọn hoặc kéo thả file .pdf, .docx, .xlsx vào màn hình để tóm tắt"
              >
                + Tệp
              </button>
              <button
                type="button"
                onClick={async () => {
                  const st = await bridge.triggerSyncAll();
                  setSyncStatus(st);
                  await refreshAll();
                }}
                className="px-segment-btn"
              >
                {syncStatus?.isSyncing ? 'Đang quét...' : 'Đồng bộ'}
              </button>
            </div>

            <CozyDeskLamp
              mode={themeMode}
              onToggle={async () => {
                const next = themeMode === 'MORNING' ? 'NIGHT_LAMP' : 'MORNING';
                const updated = await bridge.updateSettings({ themeMode: next });
                setSettings(updated);
              }}
            />
          </div>
        </header>

        {/* Dropzone / Toast Feedback Banner */}
        {(isDraggingFile || toastBanner) && (
          <div
            className="px-panel px-4 py-2 text-[13.5px] font-medium text-center"
            style={{ backgroundColor: 'var(--sticky-butter)' }}
          >
            {isDraggingFile
              ? 'Thả tệp PDF / Word / Excel vào đây để USTODATE tóm tắt và ghim lên lịch.'
              : toastBanner}
          </div>
        )}

        {/* Main Pixel Desk Mat */}
        <main className="px-desk-surface p-3.5 md:p-4">
          {activeTab === 'CALENDAR' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7">
                <LocketDeskCalendar
                  year={year}
                  month1Based={month1Based}
                  cells={cells}
                  selectedDate={selectedDayCell?.date ?? selectedDate}
                  filterMode={calendarFilter}
                  onSelectDate={setSelectedDate}
                  onPrevMonth={() => {
                    if (month1Based === 1) {
                      setYear((y) => y - 1);
                      setMonth1Based(12);
                    } else {
                      setMonth1Based((m) => m - 1);
                    }
                  }}
                  onNextMonth={() => {
                    if (month1Based === 12) {
                      setYear((y) => y + 1);
                      setMonth1Based(1);
                    } else {
                      setMonth1Based((m) => m + 1);
                    }
                  }}
                  onJumpToday={() => jumpToDate(todayDateStr())}
                  onChangeFilter={setCalendarFilter}
                />
              </div>

              <div className="lg:col-span-5">
                <DayCardStack
                  dayCell={selectedDayCell}
                  onOpenUrl={(url) => void bridge.openExternalUrl(url)}
                  onMarkRead={async (id, r) => {
                    await bridge.markItemRead(id, r);
                    await refreshAll();
                  }}
                  onTogglePin={async (id) => {
                    await bridge.toggleItemPin(id);
                    await refreshAll();
                  }}
                />
              </div>
            </div>
          )}

          {activeTab === 'FEED' && (
            <FeedBoardView
              items={feedItems}
              onOpenUrl={(url) => void bridge.openExternalUrl(url)}
              onMarkRead={async (id, r) => {
                await bridge.markItemRead(id, r);
                await refreshAll();
              }}
              onTogglePin={async (id) => {
                await bridge.toggleItemPin(id);
                await refreshAll();
              }}
              onJumpToDate={jumpToDate}
            />
          )}

          {activeTab === 'ACADEMIC' && (
            <AcademicSheetsView
              classes={classes}
              exams={exams}
              transcript={transcript}
              onSyncPortal={async () => {
                await bridge.openInteractiveAuth('PORTAL');
                await refreshAll();
              }}
            />
          )}

          {activeTab === 'SETTINGS' && settings && (
            <SettingsNotebookView
              settings={settings}
              syncStatus={syncStatus}
              onSaveSettings={async (patch) => {
                const updated = await bridge.updateSettings(patch);
                setSettings(updated);
              }}
              onSaveSecrets={async (payload: SecretUpdatePayload) => {
                const updated = await bridge.saveSecrets(payload);
                setSettings(updated);
              }}
              onToggleDemoData={async (enabled) => {
                const updated = await bridge.toggleDemoData(enabled);
                setSettings(updated);
                await refreshAll();
              }}
              onOpenAuth={async (channel) => {
                await bridge.openInteractiveAuth(channel);
                await refreshAll();
              }}
              onSyncAll={async () => {
                const st = await bridge.triggerSyncAll();
                setSyncStatus(st);
                await refreshAll();
              }}
            />
          )}
        </main>
      </div>

      <SpotlightSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectDateFromItem={jumpToDate}
        onOpenUrl={(url) => void bridge.openExternalUrl(url)}
      />
    </div>
  );
};
