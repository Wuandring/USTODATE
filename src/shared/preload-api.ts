import type {
  AppSettings,
  CalendarDayCell,
  CampusCode,
  ExamScheduleItem,
  ItemCategory,
  ScheduleOverrideItem,
  SearchFilterOptions,
  SearchHit,
  SyncStatusOverview,
  TranscriptOverview,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from './types';

export interface SecretUpdatePayload {
  geminiApiKey?: string;
  moodleToken?: string;
  moodleCookie?: string;
  moodlePassword?: string;
  generalMoodleToken?: string;
}

export interface ManualItemInput {
  title: string;
  category: ItemCategory;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  campus: CampusCode;
  locationText?: string;
  note?: string;
  registrationUrl?: string;
  courseCode?: string;
}

export interface ManualCourseGradeInput {
  id?: string;
  semester: string;
  courseCode: string;
  courseName: string;
  credits: number;
  score10: number;
}

export interface UstodateBridgeApi {
  getMonthCalendar(year: number, month1Based: number): Promise<CalendarDayCell[]>;
  searchItems(options: SearchFilterOptions): Promise<SearchHit[]>;
  getFeedItems(options?: {
    includeUnread?: boolean;
    id?: string;
    upcoming?: boolean;
    now?: number;
    categories?: ItemCategory[];
    campuses?: CampusCode[];
    onlyImportant?: boolean;
    limit?: number;
  }): Promise<UnifiedAcademicItem[]>;
  markItemRead(id: string, isRead: boolean): Promise<void>;
  toggleItemPin(id: string): Promise<UnifiedAcademicItem | undefined>;
  getTranscript(): Promise<TranscriptOverview>;
  getWeeklySchedule(): Promise<WeeklyClassSession[]>;
  getExamSchedules(): Promise<ExamScheduleItem[]>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  saveSecrets(payload: SecretUpdatePayload): Promise<AppSettings>;
  toggleDemoData(enabled: boolean): Promise<AppSettings>;
  triggerSyncAll(): Promise<SyncStatusOverview>;
  getSyncStatus(): Promise<SyncStatusOverview>;
  openInteractiveAuth(
    channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK' | 'FACEBOOK',
  ): Promise<{ ok: boolean; message: string }>;
  ingestLocalFiles(
    filePaths: string[],
  ): Promise<{ processed: number; titles: string[] }>;
  openExternalUrl(url: string): Promise<void>;
  testGeneralMoodleConnection(): Promise<{ ok: boolean; message: string }>;
  testFitMoodleConnection(): Promise<{ ok: boolean; message: string }>;
  disconnectChannel(
    channel: 'HCMUS_MOODLE' | 'FIT_MOODLE' | 'OUTLOOK' | 'HCMUS_PORTAL' | 'FB_GROUP',
  ): Promise<{ ok: boolean; removedCount: number; settings: AppSettings }>;
  clearCachedItems(
    mode: 'EXPIRED_ONLY' | 'ALL_SYNCED',
  ): Promise<{ removedCount: number }>;
  revealExtensionFolder(): Promise<void>;
  upsertScheduleOverride(
    override: Omit<ScheduleOverrideItem, 'id'> & { id?: string },
  ): Promise<ScheduleOverrideItem>;
  deleteScheduleOverride(id: string): Promise<void>;
  createManualItem(input: ManualItemInput): Promise<UnifiedAcademicItem>;
  deleteItem(id: string): Promise<void>;
  markAllItemsRead(): Promise<number>;
  upsertWeeklyClass(
    cls: Omit<WeeklyClassSession, 'id'> & { id?: string },
  ): Promise<WeeklyClassSession>;
  deleteWeeklyClass(id: string): Promise<void>;
  upsertExamSchedule(
    exam: Omit<ExamScheduleItem, 'id'> & { id?: string },
  ): Promise<ExamScheduleItem>;
  deleteExamSchedule(id: string): Promise<void>;
  upsertCourseGrade(grade: ManualCourseGradeInput): Promise<TranscriptOverview>;
  deleteCourseGrade(id: string): Promise<TranscriptOverview>;
  exportCalendarIcs(): Promise<{
    ok: boolean;
    count: number;
    path?: string;
    canceled?: boolean;
  }>;
  exportDataBackup(): Promise<{
    ok: boolean;
    path?: string;
    canceled?: boolean;
  }>;
  onQuickSearchRequested(cb: () => void): () => void;
  onFocusItemRequested(cb: (itemId: string) => void): () => void;
  onDomainUpdated(cb: () => void): () => void;
  onSyncStatusChanged(cb: (status: SyncStatusOverview) => void): () => void;
}
