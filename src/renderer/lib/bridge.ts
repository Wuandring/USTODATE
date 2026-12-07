import {
  DEFAULT_OFFICIAL_SENDERS,
  DEFAULT_PINNED_FB_GROUPS,
  DEFAULT_TRUSTED_FB_AUTHORS,
  EXTENSION_BRIDGE_PORT,
  SMART_SEARCH_SYNONYMS,
} from '../../shared/hcmus-constants';
import { toVietnamDateKey } from '../../shared/date-utils';
import type { UstodateBridgeApi } from '../../shared/preload-api';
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

function createBrowserFallbackBridge(): UstodateBridgeApi {
  const now = new Date();
  const dateAt = (offsetDays: number, hhmm = '08:30') => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
    const ds = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    return { ds, iso: `${ds}T${hhmm}:00+07:00` };
  };
  const wedOffset = ((3 - now.getDay() + 7) % 7) || 2;
  const thuOffset = ((4 - now.getDay() + 7) % 7) || 3;
  const today = dateAt(0, '08:00');
  const plus1 = dateAt(1, '23:55');
  const plus2 = dateAt(2, '17:00');
  const wedMinus1 = dateAt(wedOffset - 1, '22:00');
  const wed = dateAt(wedOffset, '14:00');
  const thu = dateAt(thuOffset, '12:30');
  const plus6 = dateAt(6, '23:59');
  const plus9 = dateAt(9, '07:30');
  const plus12 = dateAt(12, '13:30');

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
    extensionPairToken: `ustodate-local-${EXTENSION_BRIDGE_PORT}`,
    customFilterRule: {
      type: 'OR',
      children: [
        {
          type: 'CATEGORY',
          categories: ['DRL', 'CHUYEN_DE', 'DEADLINE', 'LICH_THI', 'GIANG_VIEN'],
        },
      ],
    },
    themeMode: 'MORNING',
  };

  const classes: WeeklyClassSession[] = [
    {
      id: 'cls-1',
      courseCode: 'CSC10007',
      courseName: 'Hệ điều hành',
      dayOfWeek: 1,
      startPeriod: 1,
      endPeriod: 4,
      startTime: '07:30',
      endTime: '11:00',
      room: 'E204',
      campus: 'CS2',
      lecturer: 'TS. Lê Minh Tuấn',
      semester: 'HK1 2026-2027',
    },
    {
      id: 'cls-2',
      courseCode: 'CSC10008',
      courseName: 'Mạng máy tính',
      dayOfWeek: 3,
      startPeriod: 1,
      endPeriod: 4,
      startTime: '07:30',
      endTime: '11:00',
      room: 'F102',
      campus: 'CS2',
      lecturer: 'ThS. Trần Hoàng Nam',
      semester: 'HK1 2026-2027',
    },
    {
      id: 'cls-3',
      courseCode: 'CSC14003',
      courseName: 'Nhập môn Trí tuệ nhân tạo',
      dayOfWeek: 4,
      startPeriod: 6,
      endPeriod: 9,
      startTime: '12:30',
      endTime: '16:00',
      room: 'E302',
      campus: 'CS2',
      lecturer: 'PGS.TS. Nguyễn Ngọc Thảo',
      semester: 'HK1 2026-2027',
    },
    {
      id: 'cls-4',
      courseCode: 'CSC13002',
      courseName: 'Nhập môn Công nghệ phần mềm',
      dayOfWeek: 5,
      startPeriod: 2,
      endPeriod: 5,
      startTime: '08:20',
      endTime: '12:00',
      room: 'I42',
      campus: 'CS1',
      lecturer: 'TS. Phạm Minh Khôi',
      semester: 'HK1 2026-2027',
    },
  ];

  const exams: ExamScheduleItem[] = [
    {
      id: 'ex-1',
      courseCode: 'CSC10008',
      courseName: 'Mạng máy tính',
      examDate: plus9.ds,
      startTime: '07:30',
      durationMinutes: 90,
      room: 'F201',
      campus: 'CS2',
      examType: 'CUOI_KY',
      notes: 'Được mang 1 tờ A4 viết tay',
    },
    {
      id: 'ex-2',
      courseCode: 'CSC10007',
      courseName: 'Hệ điều hành',
      examDate: plus12.ds,
      startTime: '13:30',
      durationMinutes: 90,
      room: 'I23',
      campus: 'CS1',
      examType: 'CUOI_KY',
      notes: 'Thi trắc nghiệm + tự luận',
    },
  ];

  const courses: CourseGradeItem[] = [
    {
      id: 'g-1',
      semester: 'HK1 2025-2026',
      courseCode: 'CSC10001',
      courseName: 'Nhập môn lập trình',
      credits: 4,
      score10: 8.8,
      score4: 4.0,
      letterGrade: 'A',
      excludedFromGpa: false,
    },
    {
      id: 'g-2',
      semester: 'HK1 2025-2026',
      courseCode: 'BAA00011',
      courseName: 'Giáo dục thể chất 1',
      credits: 2,
      score10: 8.0,
      score4: 3.5,
      letterGrade: 'B+',
      excludedFromGpa: true,
      excludeReason: 'Giáo dục thể chất (không tính GPA)',
    },
    {
      id: 'g-3',
      semester: 'HK2 2025-2026',
      courseCode: 'CSC10002',
      courseName: 'Kỹ thuật lập trình',
      credits: 4,
      score10: 9.1,
      score4: 4.0,
      letterGrade: 'A+',
      excludedFromGpa: false,
    },
    {
      id: 'g-4',
      semester: 'HK2 2025-2026',
      courseCode: 'CSC10004',
      courseName: 'Cấu trúc dữ liệu & Giải thuật',
      credits: 4,
      score10: 8.6,
      score4: 4.0,
      letterGrade: 'A',
      excludedFromGpa: false,
    },
  ];

  let overrides: ScheduleOverrideItem[] = [
    {
      id: 'demo-ovr-1',
      courseCode: 'CSC14003',
      courseName: 'Nhập môn Trí tuệ nhân tạo',
      targetDate: thu.ds,
      overrideType: 'ROOM_CHANGE',
      newRoom: 'E105',
      newCampus: 'CS2',
      note: 'Đổi phòng đột xuất từ E302 sang E105 theo thông báo giảng viên',
    },
  ];

  let items: UnifiedAcademicItem[] = [
    {
      id: 'item-hp',
      externalId: 'demo-hocphi-1',
      source: 'HCMUS_PORTAL',
      category: 'HOC_PHI',
      title: '[Phòng KHTC] Hạn đóng Học phí HK1 2026-2027 & Hiệu chỉnh ĐKHP',
      rawContent: 'Hoàn tất đóng học phí HK1 qua Portal trước 17:00.',
      summary:
        'Hạn chót đóng học phí HK1 trước 17:00 để không bị khóa lịch thi; kiểm tra công nợ tại cổng student.hcmus.edu.vn.',
      senderEmail: 'khtc@hcmus.edu.vn',
      publishedAt: today.iso,
      deadlineAt: plus2.iso,
      campus: 'ONLINE',
      locationText: 'Portal Sinh viên (student.hcmus.edu.vn)',
      registrationUrl: 'https://student.hcmus.edu.vn/',
      sourceUrl: 'https://ctsv.hcmus.edu.vn/',
      attachmentNames: [],
      tags: ['Học phí', 'ĐKHP'],
      priorityScore: 99,
      isRead: false,
      isPinned: true,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'hp1',
      createdAt: today.iso,
      updatedAt: today.iso,
    },
    {
      id: 'item-1',
      externalId: 'demo-drl-1',
      source: 'OUTLOOK',
      category: 'DRL',
      title: '[CTSV] Đợt nộp minh chứng Điểm rèn luyện HK1 & Cộng điểm hoạt động',
      rawContent: 'Chi tiết nộp minh chứng trên hệ thống hcmus.drl.vn trước hạn chót.',
      summary:
        'Nộp minh chứng ĐRL bổ sung trên hcmus.drl.vn cho tất cả khóa K22-K26; cộng tối đa 10đ Mục 3 khi có giấy xác nhận hoạt động khoa.',
      senderEmail: 'diemrenluyen@hcmus.edu.vn',
      publishedAt: today.iso,
      deadlineAt: plus6.iso,
      campus: 'CS2',
      locationText: 'Phòng CTSV - CS2 Linh Trung & Online',
      registrationUrl: 'https://hcmus.drl.vn/',
      sourceUrl: 'https://ctsv.hcmus.edu.vn/',
      attachmentNames: ['Ke-hoach-DRL-HK1-2026.pdf'],
      tags: ['ĐRL', 'CTSV', 'PDF Tóm tắt'],
      priorityScore: 96,
      isRead: false,
      isPinned: true,
      isImportant: true,
      summarizedBy: 'GEMINI',
      contentHash: 'h1',
      createdAt: today.iso,
      updatedAt: today.iso,
    },
    {
      id: 'item-2',
      externalId: 'demo-cd-1',
      source: 'FB_GROUP',
      category: 'CHUYEN_DE',
      title: 'Chuyên đề Công nghệ: LLM Agents & Edge AI cho Sinh viên FIT',
      rawContent: 'Tổ chức lúc 14:00 tại Hội trường I, 227 Nguyễn Văn Cừ Q5. Đóng form tối hôm trước.',
      summary:
        'Chuyên đề chiều thứ 4 lúc 14:00 tại Hội trường I (CS1 NVC), tính 1 Chuyên đề + 3đ ĐRL. Điền form trước 22:00 tối hôm trước.',
      lecturerName: 'Đoàn - Hội FIT HCMUS',
      publishedAt: today.iso,
      deadlineAt: wedMinus1.iso,
      eventStartAt: wed.iso,
      campus: 'CS1',
      locationText: 'Hội trường I - CS1 (227 Nguyễn Văn Cừ, Q.5)',
      registrationUrl: 'https://forms.gle/fit-hcmus-ai-seminar',
      sourceUrl: 'https://www.fit.hcmus.edu.vn/',
      attachmentNames: [],
      tags: ['Chuyên đề', '+3đ ĐRL', 'CS1'],
      priorityScore: 94,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'GEMINI',
      contentHash: 'h2',
      createdAt: today.iso,
      updatedAt: today.iso,
    },
    {
      id: 'item-3',
      externalId: 'demo-dl-1',
      source: 'FIT_MOODLE',
      category: 'DEADLINE',
      title: '[CSC10008] Nộp Lab 03: Socket Programming & Wireshark',
      rawContent: 'Nén source + report.pdf và nộp trên FIT Moodle trước 23:55.',
      summary:
        'Nộp file MSSV_Lab03.zip (source + report.pdf) trên FIT Moodle trước 23:55 ngày mai; trễ hạn trừ 20%/ngày.',
      courseCode: 'CSC10008',
      publishedAt: today.iso,
      deadlineAt: plus1.iso,
      campus: 'ONLINE',
      locationText: 'courses.fit.hcmus.edu.vn',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/',
      attachmentNames: ['Lab03_Guide.pdf'],
      tags: ['FIT Moodle', 'CSC10008'],
      priorityScore: 98,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'h3',
      createdAt: today.iso,
      updatedAt: today.iso,
    },
    {
      id: 'item-4',
      externalId: 'demo-gv-1',
      source: 'OUTLOOK',
      category: 'GIANG_VIEN',
      title: '[CSC14003] Thầy báo đổi phòng học chiều thứ 5 sang E105',
      rawContent: 'Buổi học chiều thứ 5 đổi phòng từ E302 sang phòng E105 - CS2 Linh Trung.',
      summary:
        'Lớp CSC14003 chiều thứ 5 đổi phòng đột xuất từ E302 sang E105 (CS2 Linh Trung).',
      courseCode: 'CSC14003',
      lecturerName: 'PGS.TS. Nguyễn Ngọc Thảo',
      senderEmail: 'nnthao@fit.hcmus.edu.vn',
      publishedAt: today.iso,
      eventStartAt: thu.iso,
      campus: 'CS2',
      locationText: 'Phòng E105 - CS2 Linh Trung',
      attachmentNames: [],
      tags: ['Giảng viên', 'Đổi phòng', 'CS2'],
      priorityScore: 92,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'GEMINI',
      contentHash: 'h4',
      createdAt: today.iso,
      updatedAt: today.iso,
    },
  ];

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
      const activeItems = demoEnabled ? items : [];
      const activeClasses = demoEnabled ? classes : [];
      const activeExams = demoEnabled ? exams : [];
      const activeOverrides = demoEnabled ? overrides : [];

      const firstDay = new Date(year, month1Based - 1, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const gridStart = new Date(year, month1Based - 1, 1 - startOffset);
      const lastDay = new Date(year, month1Based, 0).getDate();
      const totalCells = startOffset + lastDay > 35 ? 42 : 35;

      const cells: CalendarDayCell[] = [];
      for (let i = 0; i < totalCells; i++) {
        const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        const dow = (((d.getDay() + 6) % 7) + 1) as WeeklyClassSession['dayOfWeek'];

        const dayEntries: CalendarItemEntry[] = [];
        for (const it of activeItems) {
          const dlKey = it.deadlineAt ? toVietnamDateKey(it.deadlineAt) : undefined;
          const evKey = it.eventStartAt ? toVietnamDateKey(it.eventStartAt) : undefined;
          if (dlKey && evKey && dlKey !== evKey) {
            if (dlKey === date) dayEntries.push({ item: it, milestoneType: 'DEADLINE_MILESTONE' });
            if (evKey === date) dayEntries.push({ item: it, milestoneType: 'EVENT_OCCURRENCE' });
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
          isToday: date === today.ds,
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
      const list = demoEnabled ? items : [];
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
      let list = demoEnabled ? [...items] : [];
      if (opts?.categories?.length) {
        list = list.filter((i) => opts.categories!.includes(i.category));
      }
      if (opts?.campuses?.length) {
        list = list.filter((i) => opts.campuses!.includes(i.campus));
      }
      return list;
    },

    async markItemRead(id, isRead) {
      items = items.map((i) => (i.id === id ? { ...i, isRead } : i));
      notify();
    },

    async toggleItemPin(id) {
      items = items.map((i) => (i.id === id ? { ...i, isPinned: !i.isPinned } : i));
      notify();
      return items.find((i) => i.id === id);
    },

    async getTranscript(): Promise<TranscriptOverview> {
      return {
        gpa10: 8.83,
        gpa4: 4.0,
        totalCreditsEarned: 12,
        totalCreditsAttempted: 12,
        semesterSummaries: [
          { semester: 'HK2 2025-2026', gpa10: 8.85, gpa4: 4.0, creditsAttempted: 8, creditsEarned: 8 },
          { semester: 'HK1 2025-2026', gpa10: 8.8, gpa4: 4.0, creditsAttempted: 4, creditsEarned: 4 },
        ],
        courses: demoEnabled ? courses : [],
      };
    },

    async getWeeklySchedule() {
      return demoEnabled ? classes : [];
    },

    async getExamSchedules() {
      return demoEnabled ? exams : [];
    },

    async getSettings() {
      return settings;
    },

    async updateSettings(patch) {
      settings = { ...settings, ...patch };
      notify();
      return settings;
    },

    async saveSecrets() {
      settings = { ...settings, hasGeminiApiKey: true };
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
          { source: 'FIT_MOODLE', label: 'FIT@HCMUS Moodle (MCP)', connected: true, itemsSyncedLastRun: 3 },
          { source: 'HCMUS_PORTAL', label: 'Portal HCMUS (TKB • Lịch thi • GPA)', connected: true, itemsSyncedLastRun: 4 },
          { source: 'OUTLOOK', label: 'Outlook (@student.hcmus.edu.vn)', connected: true, itemsSyncedLastRun: 2 },
          { source: 'HCMUS_WEB', label: 'Web Trường (CTSV & FIT)', connected: true, itemsSyncedLastRun: 2 },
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

    async testFitMoodleConnection() {
      return {
        ok: false,
        message: 'Chưa có token FIT Moodle (dán token rồi bấm Lưu & Kiểm tra thử).',
      };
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
