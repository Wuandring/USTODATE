import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { todayVietnamDateKey, toVietnamDateKey } from '../shared/date-utils';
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
import {
  PixelSearchIcon,
  UstodateLogoMark,
  UstodatePixelWordmark,
} from './components/PixelSprites';
import { SettingsNotebookView } from './components/SettingsNotebookView';
import { SpotlightSearchModal } from './components/SpotlightSearchModal';
import { getBridge } from './lib/bridge';
import {
  SAIL_CURSOR_DEFAULT,
  SAIL_CURSOR_POINTER,
} from './lib/sailCursor';

type DeskTab = 'CALENDAR' | 'FEED' | 'ACADEMIC' | 'SETTINGS';

export const App: React.FC = () => {
  const bridge = useMemo(() => getBridge(), []);
  const todayStr = todayVietnamDateKey();
  const [initY, initM] = todayStr.split('-').map(Number);
  const [year, setYear] = useState(initY || new Date().getFullYear());
  const [month1Based, setMonth1Based] = useState(initM || new Date().getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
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
          const dt = toVietnamDateKey(
            found.deadlineAt ?? found.eventStartAt ?? found.publishedAt,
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
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'k' ||
          (e.shiftKey && e.key.toLowerCase() === 'u'))
      ) {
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
  const useCustomCursor = settings?.useCustomCursor ?? true;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--cursor-sail-default', SAIL_CURSOR_DEFAULT);
    root.style.setProperty('--cursor-sail-pointer', SAIL_CURSOR_POINTER);
    root.setAttribute('data-cursor', useCustomCursor ? 'sail' : 'system');
  }, [useCustomCursor]);

  const selectedDayCell = useMemo(() => {
    return (
      cells.find((c) => c.date === selectedDate) ??
      cells.find((c) => c.isToday) ??
      cells[0]
    );
  }, [cells, selectedDate]);

  const upcomingAlerts = useMemo(() => {
    const nowMs = Date.now();
    return feedItems.filter((it) => {
      if (it.isRead) return false;
      const target = it.deadlineAt ?? it.eventStartAt;
      if (!target) return false;
      const diffHours = (new Date(target).getTime() - nowMs) / 3_600_000;
      if (diffHours < -6) return false;
      if (it.category === 'HOC_PHI' && diffHours <= 14 * 24) return true;
      return diffHours <= 72;
    });
  }, [feedItems]);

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
      setToastBanner(`Đã đọc và ghim ${res.processed} tài liệu lên lịch.`);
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
  const isFirstRunEmpty =
    Boolean(settings) &&
    !settings?.useDemoData &&
    feedItems.length === 0 &&
    classes.length === 0 &&
    exams.length === 0;
  const connectedChannelsCount =
    syncStatus?.connectors.filter((c) => c.connected).length ?? 0;
  const erroredChannelsCount =
    syncStatus?.connectors.filter((c) => c.connected && Boolean(c.lastError))
      .length ?? 0;

  return (
    <div
      data-theme={themeMode}
      data-cursor={useCustomCursor ? 'sail' : 'system'}
      className="indie-desk-backdrop p-3 md:p-5"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      <div className="max-w-[1340px] mx-auto flex flex-col gap-3">
        {/* Single Unified Top Bar */}
        <header className="px-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="px-brand-lockup flex items-center gap-2.5 select-none">
              <UstodateLogoMark
                height={30}
                syncing={Boolean(syncStatus?.isSyncing)}
              />
              <UstodatePixelWordmark
                height={14}
                isNight={themeMode === 'NIGHT_LAMP'}
              />
              <span className="sr-only">USTODATE</span>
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

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex-1 min-w-[220px] max-w-sm px-3 py-1.5 flex items-center justify-between gap-2 text-[13px] rounded-[5px] border-[1.5px] border-[var(--border-panel)] bg-[var(--paper-soft)] text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <PixelSearchIcon size={14} />
              <span>Tìm môn học, thầy cô, đrl...</span>
            </span>
            <kbd className="font-mono-px text-[11px] font-semibold px-1.5 py-0.5 rounded-[3px] border border-[var(--line-subtle)] bg-[var(--paper-cream)] text-[var(--ink-outline)]">
              Ctrl+K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            {syncStatus && (
              <button
                type="button"
                onClick={() => setActiveTab('SETTINGS')}
                title={
                  erroredChannelsCount > 0
                    ? `${erroredChannelsCount} kênh đang lỗi — bấm để kiểm tra`
                    : `${connectedChannelsCount} kênh đang hoạt động — bấm để xem Cài đặt`
                }
                aria-label="Trạng thái kết nối kênh"
                className="w-7 h-7 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex items-center justify-center cursor-pointer"
              >
                <span
                  className="inline-block w-2.5 h-2.5 rounded-xs"
                  style={{
                    backgroundColor:
                      erroredChannelsCount > 0
                        ? '#E11D48'
                        : connectedChannelsCount > 0
                          ? '#16A34A'
                          : '#94A3B8',
                  }}
                />
              </button>
            )}
            <div className="px-segment-group">
              <button
                type="button"
                onClick={() => void handleIngestFiles([])}
                className="px-segment-btn"
                title="Chọn hoặc kéo thả file PDF, Word, Excel để tóm tắt"
              >
                Đọc file
              </button>
              <button
                type="button"
                onClick={async () => {
                  const st = await bridge.triggerSyncAll();
                  setSyncStatus(st);
                  await refreshAll();
                }}
                className={`px-segment-btn ${syncStatus?.isSyncing ? 'px-sync-pulse' : ''}`}
              >
                {syncStatus?.isSyncing ? 'Đang cập nhật...' : 'Làm mới'}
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

        {/* Demo Indicator & Urgent Tuition / Deadline Reminder */}
        {(settings?.useDemoData || upcomingAlerts.length > 0) && (
          <div className="px-banner-slide flex flex-wrap items-center justify-between gap-2 px-1 text-[13px]">
            {upcomingAlerts.length > 0 ? (
              <div
                className="flex-1 min-w-[280px] px-3 py-1.5 rounded-[4px] border border-[var(--conflict-border)] flex flex-wrap items-center justify-between gap-2"
                style={{ backgroundColor: 'var(--hl-urgent-bg)' }}
              >
                <span className="font-semibold">
                  Sắp tới hạn: {upcomingAlerts[0].title}
                  {upcomingAlerts.length > 1 && (
                    <span className="font-normal text-[var(--ink-muted)] ml-1.5">
                      (+{upcomingAlerts.length - 1} mục khác)
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-3 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() =>
                      jumpToDate(
                        toVietnamDateKey(
                          upcomingAlerts[0].deadlineAt ??
                            upcomingAlerts[0].eventStartAt ??
                            upcomingAlerts[0].publishedAt,
                        ),
                      )
                    }
                    className="font-semibold underline cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-outline)]"
                  >
                    Xem trên lịch
                  </button>
                  {upcomingAlerts[0].registrationUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void bridge.openExternalUrl(upcomingAlerts[0].registrationUrl!)
                      }
                      className="font-semibold underline cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-outline)]"
                    >
                      Mở cổng / biểu mẫu
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div />
            )}

            {settings?.useDemoData && (
              <div
                className="px-3 py-1.5 rounded-[4px] border border-[var(--line-subtle)] flex items-center gap-3 text-[12.5px]"
                style={{ backgroundColor: 'var(--sticky-butter)' }}
              >
                <span>Đang dùng dữ liệu ví dụ</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('SETTINGS')}
                  className="font-semibold underline cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-outline)]"
                >
                  Thiết lập tài khoản
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await bridge.toggleDemoData(false);
                    setSettings(updated);
                    await refreshAll();
                  }}
                  className="font-medium underline cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-muted)] hover:text-[var(--ink-outline)]"
                >
                  Tắt dữ liệu ví dụ
                </button>
              </div>
            )}
          </div>
        )}

        {/* Dropzone / Toast Feedback Banner */}
        {(isDraggingFile || toastBanner) && (
          <div
            className="px-panel px-banner-slide px-4 py-2 text-[13.5px] font-medium text-center"
            style={{ backgroundColor: 'var(--sticky-butter)' }}
          >
            {isDraggingFile
              ? 'Thả tệp PDF, Word hoặc Excel vào đây để đọc nhanh và ghim lên lịch.'
              : toastBanner}
          </div>
        )}

        {/* Main Pixel Desk Mat */}
        <main key={activeTab} className="px-desk-surface px-animate-in p-3.5 md:p-4">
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
                  onJumpToday={() => jumpToDate(todayVietnamDateKey())}
                  onChangeFilter={setCalendarFilter}
                />
              </div>

              <div className="lg:col-span-5">
                <DayCardStack
                  dayCell={selectedDayCell}
                  upcomingFocusItems={upcomingAlerts}
                  isFirstRunEmpty={isFirstRunEmpty}
                  onOpenSettings={() => setActiveTab('SETTINGS')}
                  onEnableDemo={async () => {
                    const updated = await bridge.toggleDemoData(true);
                    setSettings(updated);
                    await refreshAll();
                  }}
                  onCreateManualItem={async (input) => {
                    await bridge.createManualItem(input);
                    await refreshAll();
                  }}
                  onDeleteItem={async (id) => {
                    await bridge.deleteItem(id);
                    await refreshAll();
                  }}
                  onOpenUrl={(url) => void bridge.openExternalUrl(url)}
                  onMarkRead={async (id, r) => {
                    await bridge.markItemRead(id, r);
                    await refreshAll();
                  }}
                  onTogglePin={async (id) => {
                    await bridge.toggleItemPin(id);
                    await refreshAll();
                  }}
                  onQuickOverrideClass={async (cls, date, type, roomDetails) => {
                    await bridge.upsertScheduleOverride({
                      courseCode: cls.courseCode,
                      courseName: cls.courseName,
                      targetDate: date,
                      overrideType: type,
                      newRoom:
                        type === 'ONLINE_SWITCH'
                          ? 'Online'
                          : roomDetails?.newRoom,
                      newCampus:
                        type === 'ONLINE_SWITCH'
                          ? 'ONLINE'
                          : (roomDetails?.newCampus ?? cls.campus),
                      note:
                        type === 'CANCELLED'
                          ? 'Đã đánh dấu nghỉ buổi này'
                          : type === 'ROOM_CHANGE'
                            ? `Đổi từ phòng ${cls.room} sang ${roomDetails?.newRoom ?? 'mới'}`
                            : 'Chuyển sang học trực tuyến',
                    });
                    await refreshAll();
                  }}
                  onRemoveOverride={async (id) => {
                    await bridge.deleteScheduleOverride(id);
                    await refreshAll();
                  }}
                  onJumpToDate={jumpToDate}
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
              onDeleteItem={async (id) => {
                await bridge.deleteItem(id);
                await refreshAll();
              }}
              onMarkAllRead={async () => {
                await bridge.markAllItemsRead();
                await refreshAll();
              }}
              onCreateManualItem={async (input) => {
                await bridge.createManualItem(input);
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
              onAddClass={async (cls) => {
                await bridge.upsertWeeklyClass(cls);
                await refreshAll();
              }}
              onDeleteClass={async (id) => {
                await bridge.deleteWeeklyClass(id);
                await refreshAll();
              }}
              onAddExam={async (ex) => {
                await bridge.upsertExamSchedule(ex);
                await refreshAll();
              }}
              onDeleteExam={async (id) => {
                await bridge.deleteExamSchedule(id);
                await refreshAll();
              }}
              onAddGrade={async (grade) => {
                const updated = await bridge.upsertCourseGrade(grade);
                setTranscript(updated);
                await refreshAll();
              }}
              onDeleteGrade={async (id) => {
                const updated = await bridge.deleteCourseGrade(id);
                setTranscript(updated);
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
                const res = await bridge.openInteractiveAuth(channel);
                await refreshAll();
                return res;
              }}
              onOpenUrl={(url) => void bridge.openExternalUrl(url)}
              onTestGeneralMoodle={() => bridge.testGeneralMoodleConnection()}
              onTestFitMoodle={() => bridge.testFitMoodleConnection()}
              onDisconnectChannel={async (channel) => {
                const res = await bridge.disconnectChannel(channel);
                setSettings(res.settings);
                await refreshAll();
                return res;
              }}
              onClearCachedItems={async (mode) => {
                const res = await bridge.clearCachedItems(mode);
                await refreshAll();
                return res;
              }}
              onExportCalendarIcs={() => bridge.exportCalendarIcs()}
              onExportDataBackup={() => bridge.exportDataBackup()}
              onRevealExtensionFolder={() => bridge.revealExtensionFolder()}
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
