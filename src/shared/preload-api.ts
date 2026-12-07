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

export interface UstodateBridgeApi {
  getMonthCalendar(year: number, month1Based: number): Promise<CalendarDayCell[]>;
  searchItems(options: SearchFilterOptions): Promise<SearchHit[]>;
  getFeedItems(options?: {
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
    channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK',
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
  onQuickSearchRequested(cb: () => void): () => void;
  onFocusItemRequested(cb: (itemId: string) => void): () => void;
  onDomainUpdated(cb: () => void): () => void;
  onSyncStatusChanged(cb: (status: SyncStatusOverview) => void): () => void;
}
