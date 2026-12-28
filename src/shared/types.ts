export type SourceType =
  | 'HCMUS_MOODLE'
  | 'FIT_MOODLE'
  | 'FIT_WEB'
  | 'HCMUS_PORTAL'
  | 'OUTLOOK'
  | 'HCMUS_WEB'
  | 'FB_GROUP'
  | 'MANUAL';

export type ItemCategory =
  | 'DRL'
  | 'CHUYEN_DE'
  | 'DEADLINE'
  | 'LICH_THI'
  | 'LICH_HOC'
  | 'GIANG_VIEN'
  | 'HOC_VU'
  | 'HOC_PHI'
  | 'OTHER';

export type CampusCode = 'CS1' | 'CS2' | 'ONLINE' | 'UNKNOWN';

export type StickerType =
  | 'CLASS'
  | 'DEADLINE'
  | 'SEMINAR'
  | 'DRL'
  | 'EXAM'
  | 'LECTURER'
  | 'OVERRIDE'
  | 'TUITION'
  | 'CONFLICT';

export type ScheduleOverrideType =
  | 'ROOM_CHANGE'
  | 'CANCELLED'
  | 'MAKEUP_CLASS'
  | 'ONLINE_SWITCH';

export interface ScheduleOverrideItem {
  id: string;
  courseCode: string;
  courseName?: string;
  targetDate: string; // YYYY-MM-DD
  overrideType: ScheduleOverrideType;
  newRoom?: string;
  newCampus?: CampusCode;
  startPeriod?: number;
  endPeriod?: number;
  startTime?: string;
  endTime?: string;
  note: string;
  sourceItemId?: string;
}

export interface RawAttachment {
  fileName: string;
  mimeType?: string;
  content: Buffer;
}

export type FbAuthorRole = 'ADMIN' | 'MODERATOR' | 'MEMBER' | 'ANONYMOUS';

export interface FbPostMetadata {
  authorRole?: FbAuthorRole;
  isPinnedOrFeatured?: boolean;
  isManualPin?: boolean;
}

export interface RawAcademicItem {
  externalId: string;
  source: SourceType;
  title: string;
  rawContent: string;
  courseCode?: string;
  lecturerName?: string;
  senderEmail?: string;
  publishedAt: string; // ISO string
  eventStartAt?: string;
  eventEndAt?: string;
  deadlineAt?: string;
  locationHint?: string;
  sourceUrl?: string;
  attachments?: RawAttachment[];
  preDetectedCategory?: ItemCategory;
  tags?: string[];
  fbMeta?: FbPostMetadata;
  rawMetadata?: Record<string, unknown>;
}

export interface UnifiedAcademicItem {
  id: string;
  externalId: string;
  source: SourceType;
  category: ItemCategory;
  title: string;
  rawContent: string;
  summary: string;
  courseCode?: string;
  lecturerName?: string;
  senderEmail?: string;
  publishedAt: string;
  eventStartAt?: string;
  eventEndAt?: string;
  deadlineAt?: string;
  campus: CampusCode;
  locationText?: string;
  registrationUrl?: string;
  sourceUrl?: string;
  attachmentNames: string[];
  tags: string[];
  priorityScore: number;
  isRead: boolean;
  isPinned: boolean;
  isImportant: boolean;
  summarizedBy: 'GEMINI' | 'LOCAL_HEURISTIC';
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyClassSession {
  id: string;
  courseCode: string;
  courseName: string;
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = Monday ... 7 = Sunday
  startPeriod: number;
  endPeriod: number;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  room: string;
  campus: CampusCode;
  lecturer?: string;
  semester: string;
}

export interface ExamScheduleItem {
  id: string;
  courseCode: string;
  courseName: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes?: number;
  room: string;
  campus: CampusCode;
  examType: 'GIUA_KY' | 'CUOI_KY';
  notes?: string;
}

export interface CourseGradeItem {
  id: string;
  semester: string;
  courseCode: string;
  courseName: string;
  credits: number;
  score10: number;
  score4: number;
  letterGrade: string;
  excludedFromGpa: boolean;
  excludeReason?: string;
}

export interface SemesterGpa {
  semester: string;
  gpa10: number;
  gpa4: number;
  creditsAttempted: number;
  creditsEarned: number;
}

export interface TranscriptOverview {
  gpa10: number;
  gpa4: number;
  totalCreditsEarned: number;
  totalCreditsAttempted: number;
  semesterSummaries: SemesterGpa[];
  courses: CourseGradeItem[];
}

export interface CalendarClassInstance extends WeeklyClassSession {
  override?: ScheduleOverrideItem;
  isMakeup?: boolean;
}

export interface CalendarItemEntry {
  item: UnifiedAcademicItem;
  milestoneType: 'DEADLINE_MILESTONE' | 'EVENT_OCCURRENCE';
}

export interface CalendarDayCell {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  items: UnifiedAcademicItem[];
  itemEntries: CalendarItemEntry[];
  classes: CalendarClassInstance[];
  exams: ExamScheduleItem[];
  overrides: ScheduleOverrideItem[];
  campusesPresent: CampusCode[];
  hasCampusConflict: boolean;
  conflictDetail?: string;
  stickers: StickerType[];
}

export type FilterRuleNode =
  | { type: 'AND'; children: FilterRuleNode[] }
  | { type: 'OR'; children: FilterRuleNode[] }
  | { type: 'NOT'; child: FilterRuleNode }
  | { type: 'CATEGORY'; categories: ItemCategory[] }
  | { type: 'CAMPUS'; campuses: CampusCode[] }
  | { type: 'SENDER'; patterns: string[] }
  | { type: 'KEYWORD'; keywords: string[] }
  | { type: 'HAS_FORM' }
  | { type: 'MIN_PRIORITY'; minScore: number };

export interface ConnectorStatus {
  source: SourceType;
  label: string;
  connected: boolean;
  lastSyncedAt?: string;
  lastError?: string;
  itemsSyncedLastRun: number;
  cachedItemCount?: number;
}

export interface SyncStatusOverview {
  isSyncing: boolean;
  connectors: ConnectorStatus[];
  extensionPort: number;
  extensionConnectedRecently: boolean;
  activeWindowCount: number;
}

export interface AppSettings {
  preferredCampus: 'CS1' | 'CS2' | 'BOTH';
  openAtStartup: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // HH:mm
  quietHoursEnd: string;   // HH:mm
  syncIntervalMinutes: number;
  geminiEnabled: boolean;
  hasGeminiApiKey: boolean;
  useDemoData: boolean;
  lecturerEmails: string[];
  pinnedFbGroups: string[];
  trustedFbAuthors?: string[];
  moodleUsername?: string;
  hasMoodlePassword?: boolean;
  hasMoodleToken?: boolean;
  hasMoodleCookie?: boolean;
  generalMoodleUrl?: string;
  generalMoodleIcsUrl?: string;
  moodleSessionConnected?: boolean;
  hasGeneralMoodleToken?: boolean;
  enableFitMoodle?: boolean;
  fitMoodleUrl?: string;
  fitMoodleIcsUrl?: string;
  fitMoodleSessionConnected?: boolean;
  outlookSessionConnected?: boolean;
  portalSessionConnected?: boolean;
  facebookSessionConnected?: boolean;
  facebookGroupUrls?: string[];
  fitNewsEnabled?: boolean;
  useCustomCursor?: boolean;
  extensionPairToken: string;
  customFilterRule: FilterRuleNode;
  themeMode: 'MORNING' | 'NIGHT_LAMP';
}

export interface SearchFilterOptions {
  query: string;
  categories?: ItemCategory[];
  campuses?: CampusCode[];
  sources?: SourceType[];
  onlyImportant?: boolean;
  limit?: number;
}

export interface SearchHit {
  item: UnifiedAcademicItem;
  rank: number;
  matchedTerms: string[];
}
