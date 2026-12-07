import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileUp,
  RefreshCw,
  Search,
  Sprout,
} from 'lucide-react';
import type {
  AppSettings,
  CalendarDayCell,
  ExamScheduleItem,
  SyncStatusOverview,
  TranscriptOverview,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../shared/types';
import type { SecretUpdatePayload } from '../shared/preload-api';
import { AcademicSheetsView } from './components/AcademicSheetsView';
import { CozyDeskLamp } from './components/CozyDeskLamp';
import { DayCardStack } from './components/DayCardStack';
import { FeedBoardView } from './components/FeedBoardView';
import {
  type CalendarFilterMode,
  LocketDeskCalendar,
} from './components/LocketDeskCalendar';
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
      setToastBanner(`Đã tóm tắt & ghim ${res.processed} tài liệu lên bàn học!`);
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
      <div className="max-w-[1360px] mx-auto flex flex-col gap-3">
        {/* Top Study Desk Shelf */}
        <header className="cel-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Student ID Badge + GPA Pill */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl border-2 border-[var(--ink-outline)] flex items-center justify-center shadow-[0_3px_0_var(--shadow-cel)]"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              <Sprout className="w-6 h-6 text-[#1e6b48]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold leading-none">
                  USTODATE
                </h1>
                <span
                  className="px-2 py-0.5 rounded-full border border-[var(--ink-outline)] text-[11px] font-extrabold"
                  style={{ backgroundColor: 'var(--sticky-butter)' }}
                >
                  FIT@HCMUS
                </span>
              </div>
              <p className="text-xs font-bold opacity-80 mt-0.5">
                🎓 GPA: <strong>{transcript.gpa4.toFixed(2)}</strong>/4.0 ({transcript.gpa10.toFixed(2)}) • {transcript.totalCreditsEarned} TC • 🔔 {unreadImportant} tin mới
              </p>
            </div>
          </div>

          {/* Smart Search Pill */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="cel-btn flex-1 min-w-[230px] max-w-md px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold"
            style={{ backgroundColor: 'var(--paper-soft)' }}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-4 h-4 shrink-0" />
              Tìm nhanh không dấu (drl, chuyên đề cs2, giảng viên...)
            </span>
            <kbd className="px-1.5 py-0.5 rounded border border-[var(--ink-outline)] text-[10px] font-extrabold bg-[var(--sticky-butter)]">
              Ctrl+Shift+U
            </kbd>
          </button>

          {/* Desk Props: Campus Switcher, File Drop, Sync, Lamp */}
          <div className="flex flex-wrap items-center gap-2">
            {settings && (
              <button
                type="button"
                onClick={async () => {
                  const order: AppSettings['preferredCampus'][] = ['CS2', 'CS1', 'BOTH'];
                  const next =
                    order[(order.indexOf(settings.preferredCampus) + 1) % order.length];
                  const updated = await bridge.updateSettings({ preferredCampus: next });
                  setSettings(updated);
                }}
                className="cel-btn px-2.5 py-1.5 text-xs font-extrabold"
                style={{
                  backgroundColor:
                    settings.preferredCampus === 'CS1'
                      ? 'var(--cs1-bg)'
                      : settings.preferredCampus === 'CS2'
                        ? 'var(--cs2-bg)'
                        : 'var(--sticky-lavender)',
                }}
                title="Bấm để đổi cơ sở học chính"
              >
                📍 Ưu tiên:{' '}
                {settings.preferredCampus === 'BOTH'
                  ? 'CS1 & CS2'
                  : settings.preferredCampus}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleIngestFiles([])}
              className="cel-btn px-2.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
              style={{ backgroundColor: 'var(--sticky-peach)' }}
              title="Chọn hoặc kéo thả file .pdf, .docx, .xlsx vào bàn học để tóm tắt"
            >
              <FileUp className="w-3.5 h-3.5" /> Tóm tắt File
            </button>

            <button
              type="button"
              onClick={async () => {
                const st = await bridge.triggerSyncAll();
                setSyncStatus(st);
                await refreshAll();
              }}
              className="cel-btn px-2.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncStatus?.isSyncing ? 'animate-spin' : ''}`}
              />
              {syncStatus?.isSyncing ? 'Đang quét...' : 'Đồng bộ'}
            </button>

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
            className="cel-card px-4 py-2.5 text-sm font-extrabold text-center"
            style={{ backgroundColor: 'var(--sticky-butter)' }}
          >
            {isDraggingFile
              ? '📎 Thả file PDF / Word / Excel vào đây để USTODATE tóm tắt và ghim lên lịch!'
              : `✨ ${toastBanner}`}
          </div>
        )}

        {/* Main Mint Study Desk Mat + Notebook Divider Tabs */}
        <div>
          {/* Notebook Divider Tabs */}
          <nav className="flex flex-wrap gap-1.5 px-5">
            {(
              [
                ['CALENDAR', '📅 Lịch Bàn Locket'],
                ['FEED', `📬 Hộp Thư & Tin (${feedItems.length})`],
                ['ACADEMIC', '🎓 Lịch Học • Lịch Thi • GPA'],
                ['SETTINGS', '⚙️ Sổ Cài Đặt & Bộ Lọc'],
              ] as Array<[DeskTab, string]>
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`notebook-tab font-display text-sm ${
                  activeTab === tabId ? 'active' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Desk Mat Surface */}
          <main className="indie-desk-mat p-4 md:p-5">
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
