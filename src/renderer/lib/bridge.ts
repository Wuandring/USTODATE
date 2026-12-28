import { toVietnamDateKey } from '../../shared/date-utils';
import { buildCrossFacultyDemoDataset } from '../../shared/demo-dataset';
import {
  DEFAULT_OFFICIAL_SENDERS,
  DEFAULT_PINNED_FB_GROUPS,
  DEFAULT_TRUSTED_FB_AUTHORS,
  EXTENSION_BRIDGE_PORT,
  HCMUS_PERIOD_SCHEDULE,
  SMART_SEARCH_SYNONYMS,
} from '../../shared/hcmus-constants';
import type {
  ManualCourseGradeInput,
  ManualItemInput,
  UstodateBridgeApi,
} from '../../shared/preload-api';
import type {
  AppSettings,
  CalendarClassInstance,
  CalendarDayCell,
  CalendarItemEntry,
  CampusCode,
  CourseGradeItem,
  ExamScheduleItem,
  ItemCategory,
  ScheduleOverrideItem,
  SearchHit,
  SemesterGpa,
  StickerType,
  SyncStatusOverview,
  TranscriptOverview,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';

declare global {
  interface Window {
    ustodate?: UstodateBridgeApi;
  }
}

function stripVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function convertFallbackScore10(score10: number): {
  score4: number;
  letterGrade: string;
} {
  if (score10 >= 9.0) return { score4: 4.0, letterGrade: 'A+' };
  if (score10 >= 8.5) return { score4: 4.0, letterGrade: 'A' };
  if (score10 >= 8.0) return { score4: 3.5, letterGrade: 'B+' };
  if (score10 >= 7.0) return { score4: 3.0, letterGrade: 'B' };
  if (score10 >= 6.5) return { score4: 2.5, letterGrade: 'C+' };
  if (score10 >= 5.5) return { score4: 2.0, letterGrade: 'C' };
  if (score10 >= 5.0) return { score4: 1.5, letterGrade: 'D+' };
  if (score10 >= 4.0) return { score4: 1.0, letterGrade: 'D' };
  return { score4: 0.0, letterGrade: 'F' };
}

function isFallbackNonGpa(code: string, name: string): {
  excluded: boolean;
  reason?: string;
} {
  const c = code.trim().toUpperCase();
  const n = stripVi(name);
  if (/^(PE|GDTC|DEF|GDQP)/.test(c) || n.includes('the duc') || n.includes('quoc phong')) {
    return { excluded: true, reason: 'GDTC / GDQP không tính vào GPA' };
  }
  return { excluded: false };
}

function computeFallbackTranscript(courses: CourseGradeItem[]): TranscriptOverview {
  const gpaCourses = courses.filter((c) => !c.excludedFromGpa);
  const bestByCode = new Map<string, CourseGradeItem>();
  for (const c of gpaCourses) {
    const prev = bestByCode.get(c.courseCode);
    if (!prev || c.score10 > prev.score10) bestByCode.set(c.courseCode, c);
  }
  const counted = Array.from(bestByCode.values());
  let w10 = 0;
  let w4 = 0;
  let cr = 0;
  let earned = 0;
  for (const c of counted) {
    cr += c.credits;
    w10 += c.score10 * c.credits;
    w4 += c.score4 * c.credits;
    if (c.score10 >= 5.0) earned += c.credits;
  }

  const bySem = new Map<string, CourseGradeItem[]>();
  for (const c of gpaCourses) {
    const arr = bySem.get(c.semester) ?? [];
    arr.push(c);
    bySem.set(c.semester, arr);
  }
  const semesterSummaries: SemesterGpa[] = Array.from(bySem.entries()).map(
    ([semester, list]) => {
      let s10 = 0;
      let s4 = 0;
      let scr = 0;
      let searn = 0;
      for (const c of list) {
        scr += c.credits;
        s10 += c.score10 * c.credits;
        s4 += c.score4 * c.credits;
        if (c.score10 >= 5.0) searn += c.credits;
      }
      return {
        semester,
        gpa10: scr > 0 ? Number((s10 / scr).toFixed(2)) : 0,
        gpa4: scr > 0 ? Number((s4 / scr).toFixed(2)) : 0,
        creditsAttempted: scr,
        creditsEarned: searn,
      };
    },
  );

  return {
    gpa10: cr > 0 ? Number((w10 / cr).toFixed(2)) : 0,
    gpa4: cr > 0 ? Number((w4 / cr).toFixed(2)) : 0,
    totalCreditsEarned: earned,
    totalCreditsAttempted: cr,
    semesterSummaries,
    courses,
  };
}

function createBrowserFallbackBridge(): UstodateBridgeApi {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const demo = buildCrossFacultyDemoDataset(now);

  let demoEnabled = true;
  let settings: AppSettings = {
    preferredCampus: 'CS2',
    openAtStartup: true,
    quietHoursEnabled: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '06:30',
    syncIntervalMinutes: 15,
    geminiEnabled: true,
    hasGeminiApiKey: false,
    useDemoData: true,
    lecturerEmails: [...DEFAULT_OFFICIAL_SENDERS],
    pinnedFbGroups: [...DEFAULT_PINNED_FB_GROUPS],
    trustedFbAuthors: [...DEFAULT_TRUSTED_FB_AUTHORS],
    generalMoodleUrl: 'https://courses.hcmus.edu.vn',
    enableFitMoodle: false,
    useCustomCursor: true,
    extensionPairToken: `ustodate-local-${EXTENSION_BRIDGE_PORT}`,
    customFilterRule: {
      type: 'OR',
      children: [
        {
          type: 'CATEGORY',
          categories: ['DRL', 'CHUYEN_DE', 'DEADLINE', 'LICH_THI', 'GIANG_VIEN', 'HOC_PHI'],
        },
      ],
    },
    themeMode: 'MORNING',
  };

  let overrides: ScheduleOverrideItem[] = demo.overrides.map((o) => ({ ...o }));
  let demoItems: UnifiedAcademicItem[] = demo.items.map((it, idx) => ({
    ...it,
    id: `demo-item-${idx + 1}`,
    createdAt: it.publishedAt,
    updatedAt: it.publishedAt,
  }));
  let manualItems: UnifiedAcademicItem[] = [];
  let manualClasses: WeeklyClassSession[] = [];
  let deletedDemoClassIds = new Set<string>();
  let manualExams: ExamScheduleItem[] = [];
  let deletedDemoExamIds = new Set<string>();
  let manualGrades: CourseGradeItem[] = [];
  let deletedDemoGradeIds = new Set<string>();

  const getActiveItems = () =>
    demoEnabled ? [...manualItems, ...demoItems] : [...manualItems];
  const getActiveClasses = () =>
    demoEnabled
      ? [
          ...demo.classes.filter((c) => !deletedDemoClassIds.has(c.id)),
          ...manualClasses,
        ]
      : [...manualClasses];
  const getActiveExams = () =>
    demoEnabled
      ? [
          ...demo.exams.filter((ex) => !deletedDemoExamIds.has(ex.id)),
          ...manualExams,
        ]
      : [...manualExams];
  const getActiveGrades = () =>
    demoEnabled
      ? [
          ...demo.grades.filter((g) => !deletedDemoGradeIds.has(g.id)),
          ...manualGrades,
        ]
      : [...manualGrades];

  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((cb) => cb());

  const stickerForCat = (cat: ItemCategory): StickerType => {
    if (cat === 'DRL') return 'DRL';
    if (cat === 'CHUYEN_DE') return 'SEMINAR';
    if (cat === 'LICH_THI') return 'EXAM';
    if (cat === 'GIANG_VIEN') return 'LECTURER';
    if (cat === 'HOC_PHI') return 'TUITION';
    return 'DEADLINE';
  };

  return {
    async getMonthCalendar(year, month1Based): Promise<CalendarDayCell[]> {
      const activeItems = getActiveItems();
      const activeClasses = getActiveClasses();
      const activeExams = getActiveExams();
      const activeOverrides = demoEnabled
        ? overrides
        : overrides.filter((o) => !o.id.startsWith('demo-'));

      const firstDay = new Date(year, month1Based - 1, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const gridStart = new Date(year, month1Based - 1, 1 - startOffset);
      const lastDay = new Date(year, month1Based, 0).getDate();
      const totalCells = startOffset + lastDay > 35 ? 42 : 35;

      const cells: CalendarDayCell[] = [];
      for (let i = 0; i < totalCells; i++) {
        const d = new Date(
          gridStart.getFullYear(),
          gridStart.getMonth(),
          gridStart.getDate() + i,
        );
        const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        const dow = (((d.getDay() + 6) % 7) + 1) as WeeklyClassSession['dayOfWeek'];

        const dayEntries: CalendarItemEntry[] = [];
        for (const it of activeItems) {
          const dlKey = it.deadlineAt ? toVietnamDateKey(it.deadlineAt) : undefined;
          const evKey = it.eventStartAt ? toVietnamDateKey(it.eventStartAt) : undefined;
          if (dlKey && evKey && dlKey !== evKey) {
            if (dlKey === date) dayEntries.push({ item: it, milestoneType: 'DEADLINE_MILESTONE' });
            if (evKey === date) dayEntries.push({ item: it, milestoneType: 'EVENT_OCCURRENCE' });
          } else if (
            dlKey &&
            (!evKey ||
              it.category === 'DEADLINE' ||
              it.category === 'HOC_PHI' ||
              it.category === 'DRL')
          ) {
            if (dlKey === date) dayEntries.push({ item: it, milestoneType: 'DEADLINE_MILESTONE' });
          } else if (evKey === date) {
            dayEntries.push({ item: it, milestoneType: 'EVENT_OCCURRENCE' });
          } else if (dlKey === date) {
            dayEntries.push({ item: it, milestoneType: 'DEADLINE_MILESTONE' });
          } else if (!evKey && !dlKey && toVietnamDateKey(it.publishedAt) === date) {
            dayEntries.push({ item: it, milestoneType: 'EVENT_OCCURRENCE' });
          }
        }
        const dayItems = dayEntries.map((e) => e.item);
        const dayOverrides = activeOverrides.filter((o) => o.targetDate === date);
        const dayClasses: CalendarClassInstance[] = activeClasses
          .filter((c) => c.dayOfWeek === dow)
          .map((cls) => {
            const ovr = dayOverrides.find((o) => o.courseCode === cls.courseCode);
            if (!ovr) return { ...cls };
            return {
              ...cls,
              room: ovr.newRoom ?? cls.room,
              campus: ovr.newCampus ?? cls.campus,
              override: ovr,
            };
          });
        const dayExams = activeExams.filter((ex) => ex.examDate === date);

        const campusSet = new Set<CampusCode>();
        dayClasses.forEach((c) => {
          if (c.override?.overrideType !== 'CANCELLED') campusSet.add(c.campus);
        });
        dayExams.forEach((ex) => campusSet.add(ex.campus));
        dayEntries.forEach((entry) => {
          if (entry.milestoneType === 'EVENT_OCCURRENCE' && entry.item.campus !== 'UNKNOWN') {
            campusSet.add(entry.item.campus);
          }
        });

        const campusesPresent = Array.from(campusSet);
        const hasCampusConflict =
          campusesPresent.includes('CS1') && campusesPresent.includes('CS2');

        const stickers = new Set<StickerType>();
        if (dayClasses.some((c) => c.override?.overrideType !== 'CANCELLED')) stickers.add('CLASS');
        if (dayOverrides.length > 0) stickers.add('OVERRIDE');
        if (dayExams.length > 0) stickers.add('EXAM');
        dayEntries.forEach((entry) => {
          if (entry.milestoneType === 'DEADLINE_MILESTONE') {
            stickers.add(entry.item.category === 'HOC_PHI' ? 'TUITION' : 'DEADLINE');
          } else {
            stickers.add(stickerForCat(entry.item.category));
          }
        });
        if (hasCampusConflict) stickers.add('CONFLICT');

        cells.push({
          date,
          dayOfMonth: d.getDate(),
          inCurrentMonth: d.getMonth() === month1Based - 1,
          isToday: date === todayStr,
          items: dayItems,
          itemEntries: dayEntries,
          classes: dayClasses,
          exams: dayExams,
          overrides: dayOverrides,
          campusesPresent,
          hasCampusConflict,
          conflictDetail: hasCampusConflict
            ? 'Có hoạt động ở cả CS1 (Nguyễn Văn Cừ) và CS2 (Linh Trung) trong cùng ngày!'
            : undefined,
          stickers: Array.from(stickers),
        });
      }
      return cells;
    },

    async searchItems(options): Promise<SearchHit[]> {
      const list = getActiveItems();
      const q = stripVi(options.query.trim());
      if (!q) {
        return list.map((item, idx) => ({ item, rank: idx, matchedTerms: [] }));
      }
      const tokens = q.split(/\s+/).filter(Boolean);
      return list
        .filter((it) => {
          const hay = stripVi(
            `${it.title} ${it.summary} ${it.rawContent} ${it.campus} ${it.locationText ?? ''} ${it.lecturerName ?? ''} ${it.tags.join(' ')}`,
          );
          return tokens.every((tok) => {
            if (hay.includes(tok)) return true;
            const syns = SMART_SEARCH_SYNONYMS[tok] ?? [];
            return syns.some((s) => hay.includes(s));
          });
        })
        .map((item, idx) => ({ item, rank: idx, matchedTerms: tokens }));
    },

    async getFeedItems(opts) {
      let list = getActiveItems();
      if (opts?.id) list = list.filter(i => i.id === opts.id);
      if (opts?.categories?.length) {
        list = list.filter((i) => opts.categories!.includes(i.category));
      }
      if (opts?.campuses?.length) {
        list = list.filter((i) => opts.campuses!.includes(i.campus));
      }
      return list;
    },

    async markItemRead(id, isRead) {
      demoItems = demoItems.map((i) => (i.id === id ? { ...i, isRead } : i));
      manualItems = manualItems.map((i) => (i.id === id ? { ...i, isRead } : i));
      notify();
    },

    async toggleItemPin(id) {
      demoItems = demoItems.map((i) =>
        i.id === id ? { ...i, isPinned: !i.isPinned } : i,
      );
      manualItems = manualItems.map((i) =>
        i.id === id ? { ...i, isPinned: !i.isPinned } : i,
      );
      notify();
      return getActiveItems().find((i) => i.id === id);
    },

    async getTranscript(): Promise<TranscriptOverview> {
      return computeFallbackTranscript(getActiveGrades());
    },

    async getWeeklySchedule() {
      return getActiveClasses();
    },

    async getExamSchedules() {
      return getActiveExams();
    },

    async getSettings() {
      return settings;
    },

    async updateSettings(patch) {
      settings = { ...settings, ...patch };
      notify();
      return settings;
    },

    async saveSecrets(payload) {
      settings = {
        ...settings,
        ...(payload.geminiApiKey !== undefined ? { hasGeminiApiKey: Boolean(payload.geminiApiKey) } : {}),
        ...(payload.generalMoodleToken ? { hasGeneralMoodleToken: true } : {}),
        ...(payload.moodleToken ? { hasMoodleToken: true } : {}),
      };
      notify();
      return settings;
    },

    async toggleDemoData(enabled) {
      demoEnabled = enabled;
      settings = { ...settings, useDemoData: enabled };
      notify();
      return settings;
    },

    async triggerSyncAll(): Promise<SyncStatusOverview> {
      return this.getSyncStatus();
    },

    async getSyncStatus(): Promise<SyncStatusOverview> {
      return {
        isSyncing: false,
        extensionPort: EXTENSION_BRIDGE_PORT,
        extensionConnectedRecently: false,
        activeWindowCount: 1,
        connectors: [
          { source: 'HCMUS_MOODLE', label: 'Moodle Trường (courses.hcmus.edu.vn)', connected: true, itemsSyncedLastRun: 3 },
          { source: 'HCMUS_PORTAL', label: 'Portal HCMUS (TKB • Lịch thi • GPA)', connected: true, itemsSyncedLastRun: 4 },
          { source: 'OUTLOOK', label: 'Outlook (@student.hcmus.edu.vn)', connected: true, itemsSyncedLastRun: 2 },
          { source: 'HCMUS_WEB', label: 'Web Trường (HCMUS & CTSV)', connected: true, itemsSyncedLastRun: 2 },
          { source: 'FB_GROUP', label: 'Group & Page Facebook (Extension)', connected: false, itemsSyncedLastRun: 0 },
        ],
      };
    },

    async openInteractiveAuth(channel) {
      return {
        ok: true,
        message: `Mở cửa sổ đăng nhập ${channel} trong bản Desktop Electron.`,
      };
    },

    async ingestLocalFiles() {
      return { processed: 0, titles: [] };
    },

    async openExternalUrl(url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    },

    async testGeneralMoodleConnection() {
      return {
        ok: Boolean(settings.hasGeneralMoodleToken),
        message: settings.hasGeneralMoodleToken
          ? 'Moodle ĐH KHTN — Đã sẵn sàng đồng bộ'
          : 'Chưa có token Moodle Trường (dán token rồi bấm Lưu & Kiểm tra).',
      };
    },

    async testFitMoodleConnection() {
      return {
        ok: Boolean(settings.hasMoodleToken),
        message: settings.hasMoodleToken
          ? 'Đã kết nối FIT@HCMUS Moodle.'
          : 'Chưa có token Moodle Khoa CNTT.',
      };
    },

    async disconnectChannel(channel) {
      if (channel === 'HCMUS_MOODLE') {
        settings = {
          ...settings,
          moodleSessionConnected: false,
          generalMoodleIcsUrl: undefined,
          hasGeneralMoodleToken: false,
        };
      } else if (channel === 'FIT_MOODLE') {
        settings = {
          ...settings,
          fitMoodleSessionConnected: false,
          fitMoodleIcsUrl: undefined,
          hasMoodleToken: false,
          enableFitMoodle: false,
        };
      } else if (channel === 'OUTLOOK') {
        settings = { ...settings, outlookSessionConnected: false };
      } else if (channel === 'HCMUS_PORTAL') {
        settings = { ...settings, portalSessionConnected: false };
      }
      const before = demoItems.length + manualItems.length;
      demoItems = demoItems.filter((i) => i.source !== channel);
      manualItems = manualItems.filter((i) => i.source !== channel);
      const after = demoItems.length + manualItems.length;
      notify();
      return { ok: true, removedCount: before - after, settings };
    },

    async clearCachedItems(mode) {
      const before = demoItems.length + manualItems.length;
      const keep = (i: UnifiedAcademicItem) => {
        if (mode === 'ALL_SYNCED') return i.isPinned;
        if (i.isPinned) return true;
        const t = i.deadlineAt ?? i.eventStartAt;
        return !t || new Date(t).getTime() >= Date.now();
      };
      demoItems = demoItems.filter(keep);
      manualItems = manualItems.filter(keep);
      notify();
      return { removedCount: before - (demoItems.length + manualItems.length) };
    },

    async revealExtensionFolder() {
      // No-op in standalone browser preview
    },

    async upsertScheduleOverride(ovr) {
      const saved: ScheduleOverrideItem = {
        ...ovr,
        id: ovr.id ?? `ovr-${Date.now()}`,
      };
      overrides = [...overrides.filter((o) => o.id !== saved.id), saved];
      notify();
      return saved;
    },

    async deleteScheduleOverride(id) {
      overrides = overrides.filter((o) => o.id !== id);
      notify();
    },

    async createManualItem(input: ManualItemInput) {
      const timeStr =
        input.time && /^\d{1,2}:\d{2}$/.test(input.time.trim())
          ? input.time.trim().padStart(5, '0')
          : input.category === 'DEADLINE' || input.category === 'HOC_PHI'
            ? '23:59'
            : '08:00';
      const targetIso = `${input.date}T${timeStr}:00+07:00`;
      const isDeadline = input.category === 'DEADLINE' || input.category === 'HOC_PHI';
      const nowIso = new Date().toISOString();
      const id = `manual-item-${Date.now()}`;
      const courseCode = input.courseCode?.trim().toUpperCase() || undefined;
      const cleanTitle = input.title.trim();
      const saved: UnifiedAcademicItem = {
        id,
        externalId: id,
        source: 'MANUAL',
        category: input.category,
        title:
          courseCode && !cleanTitle.toUpperCase().includes(courseCode)
            ? `[${courseCode}] ${cleanTitle}`
            : cleanTitle,
        rawContent: input.note?.trim() || cleanTitle,
        summary: input.note?.trim() || cleanTitle,
        courseCode,
        publishedAt: nowIso,
        deadlineAt: isDeadline ? targetIso : undefined,
        eventStartAt: isDeadline ? undefined : targetIso,
        campus: input.campus,
        locationText: input.locationText?.trim() || undefined,
        registrationUrl: input.registrationUrl?.trim() || undefined,
        attachmentNames: [],
        tags: ['Tự thêm'],
        priorityScore: 90,
        isRead: false,
        isPinned: false,
        isImportant: true,
        summarizedBy: 'LOCAL_HEURISTIC',
        contentHash: id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      manualItems = [saved, ...manualItems];
      notify();
      return saved;
    },

    async deleteItem(id) {
      demoItems = demoItems.filter((i) => i.id !== id);
      manualItems = manualItems.filter((i) => i.id !== id);
      notify();
    },

    async markAllItemsRead() {
      let changed = 0;
      demoItems = demoItems.map((i) => {
        if (!i.isRead) {
          changed++;
          return { ...i, isRead: true };
        }
        return i;
      });
      manualItems = manualItems.map((i) => {
        if (!i.isRead) {
          changed++;
          return { ...i, isRead: true };
        }
        return i;
      });
      notify();
      return changed;
    },

    async upsertWeeklyClass(cls) {
      const startTime =
        cls.startTime ||
        HCMUS_PERIOD_SCHEDULE[cls.startPeriod]?.start ||
        '07:30';
      const endTime =
        cls.endTime || HCMUS_PERIOD_SCHEDULE[cls.endPeriod]?.end || '11:00';
      const saved: WeeklyClassSession = {
        ...cls,
        id: cls.id ?? `manual-cls-${Date.now()}`,
        courseCode: cls.courseCode.trim().toUpperCase(),
        startTime,
        endTime,
      };
      manualClasses = [...manualClasses.filter((c) => c.id !== saved.id), saved];
      notify();
      return saved;
    },

    async deleteWeeklyClass(id) {
      deletedDemoClassIds.add(id);
      manualClasses = manualClasses.filter((c) => c.id !== id);
      notify();
    },

    async upsertExamSchedule(exam) {
      const saved: ExamScheduleItem = {
        ...exam,
        id: exam.id ?? `manual-ex-${Date.now()}`,
        courseCode: exam.courseCode.trim().toUpperCase(),
      };
      manualExams = [...manualExams.filter((e) => e.id !== saved.id), saved];
      notify();
      return saved;
    },

    async deleteExamSchedule(id) {
      deletedDemoExamIds.add(id);
      manualExams = manualExams.filter((e) => e.id !== id);
      notify();
    },

    async upsertCourseGrade(input: ManualCourseGradeInput) {
      const conv = convertFallbackScore10(input.score10);
      const nonGpa = isFallbackNonGpa(input.courseCode, input.courseName);
      const saved: CourseGradeItem = {
        id: input.id ?? `manual-grade-${Date.now()}`,
        semester: input.semester.trim() || 'Học kỳ hiện tại',
        courseCode: input.courseCode.trim().toUpperCase(),
        courseName: input.courseName.trim(),
        credits: input.credits,
        score10: input.score10,
        score4: conv.score4,
        letterGrade: conv.letterGrade,
        excludedFromGpa: nonGpa.excluded,
        excludeReason: nonGpa.reason,
      };
      manualGrades = [...manualGrades.filter((g) => g.id !== saved.id), saved];
      notify();
      return computeFallbackTranscript(getActiveGrades());
    },

    async deleteCourseGrade(id) {
      deletedDemoGradeIds.add(id);
      manualGrades = manualGrades.filter((g) => g.id !== id);
      notify();
      return computeFallbackTranscript(getActiveGrades());
    },

    async exportCalendarIcs() {
      return { ok: true, count: getActiveItems().length + getActiveExams().length };
    },

    async exportDataBackup() {
      return { ok: true };
    },

    onQuickSearchRequested: () => () => {},
    onFocusItemRequested: () => () => {},
    onDomainUpdated(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onSyncStatusChanged: () => () => {},
  };
}

let cachedFallback: UstodateBridgeApi | null = null;

export function getBridge(): UstodateBridgeApi {
  if (typeof window !== 'undefined' && window.ustodate) {
    return window.ustodate;
  }
  if (!cachedFallback) {
    cachedFallback = createBrowserFallbackBridge();
  }
  return cachedFallback;
}
