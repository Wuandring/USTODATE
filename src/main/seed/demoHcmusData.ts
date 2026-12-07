import type {
  CourseGradeItem,
  ExamScheduleItem,
  ScheduleOverrideItem,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';
import { convertScore10To4, isNonGpaCourse } from '../connectors/GpaCalculator';
import type { AcademicRepository } from '../storage/AcademicRepository';

export const DEMO_SEED_VERSION = 'v3';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makeDateOffset(base: Date, offsetDays: number, time = '09:00'): {
  dateStr: string;
  isoStr: string;
} {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return { dateStr, isoStr: `${dateStr}T${time}:00+07:00` };
}

function findNextWeekdayOffset(base: Date, targetJsDay: number): number {
  const diff = (targetJsDay - base.getDay() + 7) % 7;
  return diff === 0 ? 2 : diff;
}

export function buildDemoDataset(now = new Date()): {
  items: Array<Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & { isDemo: boolean }>;
  classes: Array<WeeklyClassSession & { isDemo: boolean }>;
  exams: Array<ExamScheduleItem & { isDemo: boolean }>;
  grades: Array<CourseGradeItem & { isDemo: boolean }>;
  overrides: Array<ScheduleOverrideItem & { isDemo: boolean }>;
} {
  const wedOffset = findNextWeekdayOffset(now, 3);
  const thuOffset = findNextWeekdayOffset(now, 4);
  const today = makeDateOffset(now, 0, '08:00');
  const plus1 = makeDateOffset(now, 1, '23:55');
  const plus2 = makeDateOffset(now, 2, '17:00');
  const wedMinus1 = makeDateOffset(now, wedOffset - 1, '22:00');
  const wed = makeDateOffset(now, wedOffset, '14:00');
  const thu = makeDateOffset(now, thuOffset, '12:30');
  const plus6 = makeDateOffset(now, 6, '23:59');
  const plus9 = makeDateOffset(now, 9, '07:30');
  const plus12 = makeDateOffset(now, 12, '13:30');

  const classes: Array<WeeklyClassSession & { isDemo: boolean }> = [
    {
      id: 'demo-cls-1',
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
      isDemo: true,
    },
    {
      id: 'demo-cls-2',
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
      isDemo: true,
    },
    {
      id: 'demo-cls-3',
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
      isDemo: true,
    },
    {
      id: 'demo-cls-4',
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
      isDemo: true,
    },
  ];

  const overrides: Array<ScheduleOverrideItem & { isDemo: boolean }> = [
    {
      id: 'demo-ovr-thu-1',
      courseCode: 'CSC14003',
      courseName: 'Nhập môn Trí tuệ nhân tạo',
      targetDate: thu.dateStr,
      overrideType: 'ROOM_CHANGE',
      newRoom: 'E105',
      newCampus: 'CS2',
      note: 'Đổi phòng đột xuất từ E302 sang E105 theo thông báo giảng viên',
      isDemo: true,
    },
  ];

  const exams: Array<ExamScheduleItem & { isDemo: boolean }> = [
    {
      id: 'demo-ex-1',
      courseCode: 'CSC10008',
      courseName: 'Mạng máy tính',
      examDate: plus9.dateStr,
      startTime: '07:30',
      durationMinutes: 90,
      room: 'F201',
      campus: 'CS2',
      examType: 'CUOI_KY',
      notes: 'Được mang 1 tờ A4 viết tay công thức Subnetting',
      isDemo: true,
    },
    {
      id: 'demo-ex-2',
      courseCode: 'CSC10007',
      courseName: 'Hệ điều hành',
      examDate: plus12.dateStr,
      startTime: '13:30',
      durationMinutes: 90,
      room: 'I23',
      campus: 'CS1',
      examType: 'CUOI_KY',
      notes: 'Thi trắc nghiệm + tự luận Deadlock & Paging',
      isDemo: true,
    },
  ];

  const rawGradeDefs = [
    { sem: 'HK1 2025-2026', code: 'CSC10001', name: 'Nhập môn lập trình', cr: 4, s10: 8.8 },
    { sem: 'HK1 2025-2026', code: 'MTH00003', name: 'Vi tích phân 1B', cr: 4, s10: 7.9 },
    { sem: 'HK1 2025-2026', code: 'BAA00011', name: 'Giáo dục thể chất 1', cr: 2, s10: 8.0 },
    { sem: 'HK2 2025-2026', code: 'CSC10002', name: 'Kỹ thuật lập trình', cr: 4, s10: 9.1 },
    { sem: 'HK2 2025-2026', code: 'CSC10004', name: 'Cấu trúc dữ liệu & Giải thuật', cr: 4, s10: 8.6 },
    { sem: 'HK2 2025-2026', code: 'CSC10006', name: 'Cơ sở dữ liệu', cr: 4, s10: 8.5 },
    { sem: 'HK2 2025-2026', code: 'MTH00030', name: 'Đại số tuyến tính', cr: 4, s10: 8.1 },
  ];

  const grades: Array<CourseGradeItem & { isDemo: boolean }> = rawGradeDefs.map(
    (g, idx) => {
      const { score4, letter } = convertScore10To4(g.s10);
      const nonGpa = isNonGpaCourse(g.code, g.name);
      return {
        id: `demo-gr-${idx}`,
        semester: g.sem,
        courseCode: g.code,
        courseName: g.name,
        credits: g.cr,
        score10: g.s10,
        score4,
        letterGrade: letter,
        excludedFromGpa: nonGpa.excluded,
        excludeReason: nonGpa.reason,
        isDemo: true,
      };
    },
  );

  const items: Array<
    Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & { isDemo: boolean }
  > = [
    {
      externalId: 'demo-hocphi-1',
      source: 'HCMUS_PORTAL',
      category: 'HOC_PHI',
      title: 'Thông báo đóng học phí HK1 và hiệu chỉnh đăng ký học phần',
      rawContent:
        'Sinh viên hoàn tất đóng học phí HK1 qua cổng Portal trước 17:00. Sau thời hạn trên hệ thống sẽ tạm khóa xem lịch thi cuối kỳ.',
      summary:
        'Hạn chót đóng học phí HK1 trước 17:00 để không bị khóa lịch thi; xem công nợ chi tiết trên Portal sinh viên.',
      senderEmail: 'khtc@hcmus.edu.vn',
      publishedAt: today.isoStr,
      deadlineAt: plus2.isoStr,
      campus: 'ONLINE',
      locationText: 'Portal Sinh viên',
      registrationUrl: 'https://student.hcmus.edu.vn/',
      sourceUrl: 'https://ctsv.hcmus.edu.vn/',
      attachmentNames: [],
      tags: ['Học phí', 'ĐKHP', 'Portal'],
      priorityScore: 99,
      isRead: false,
      isPinned: true,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-hp-2',
      isDemo: true,
    },
    {
      externalId: 'demo-drl-outlook-1',
      source: 'OUTLOOK',
      category: 'DRL',
      title: 'Đợt nộp minh chứng Điểm rèn luyện HK1',
      rawContent:
        'Phòng CTSV thông báo sinh viên kiểm tra điểm dự kiến và nộp bổ sung minh chứng ĐRL trước hạn chót trên trang hcmus.drl.vn.',
      summary:
        'Nộp bổ sung minh chứng ĐRL trên hcmus.drl.vn cho khóa K22-K26; có giấy xác nhận hoạt động khoa được cộng thêm tối đa 10 điểm Mục 3.',
      senderEmail: 'diemrenluyen@hcmus.edu.vn',
      publishedAt: today.isoStr,
      deadlineAt: plus6.isoStr,
      campus: 'CS2',
      locationText: 'Phòng CTSV Linh Trung',
      registrationUrl: 'https://hcmus.drl.vn/',
      sourceUrl: 'https://ctsv.hcmus.edu.vn/',
      attachmentNames: ['Ke-hoach-DRL-HK1-2026.pdf'],
      tags: ['ĐRL', 'CTSV'],
      priorityScore: 96,
      isRead: false,
      isPinned: true,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-1b',
      isDemo: true,
    },
    {
      externalId: 'demo-seminar-fb-1',
      source: 'FB_GROUP',
      category: 'CHUYEN_DE',
      title: 'Chuyên đề FIT: Ứng dụng AI trên thiết bị nhỏ',
      rawContent:
        'Đoàn - Hội Khoa CNTT tổ chức chuyên đề lúc 14:00 tại Hội trường I (227 Nguyễn Văn Cừ, Q.5). Hạn điền form giữ chỗ trước 22:00 tối hôm trước.',
      summary:
        'Diễn ra lúc 14:00 thứ Tư tại Hội trường I (cơ sở Nguyễn Văn Cừ), tính 1 buổi Chuyên đề và cộng 3đ ĐRL. Cần điền form trước 22:00 tối hôm trước.',
      lecturerName: 'Đoàn - Hội FIT HCMUS',
      publishedAt: today.isoStr,
      deadlineAt: wedMinus1.isoStr,
      eventStartAt: wed.isoStr,
      campus: 'CS1',
      locationText: 'Hội trường I (227 Nguyễn Văn Cừ)',
      registrationUrl: 'https://forms.gle/fit-hcmus-ai-seminar',
      sourceUrl: 'https://www.fit.hcmus.edu.vn/',
      attachmentNames: [],
      tags: ['Chuyên đề', '+3đ ĐRL', 'CS1'],
      priorityScore: 94,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-2b',
      isDemo: true,
    },
    {
      externalId: 'demo-moodle-lab-1',
      source: 'FIT_MOODLE',
      category: 'DEADLINE',
      title: '[CSC10008] Nộp bài thực hành Lab 03: Socket & Wireshark',
      rawContent:
        'Sinh viên nén source code cùng file báo cáo PDF theo mẫu MSSV_Lab03.zip và nộp trên Moodle khoa trước 23:55.',
      summary:
        'Nộp file MSSV_Lab03.zip (code và báo cáo PDF) trên Moodle khoa trước 23:55 ngày mai; nộp trễ trừ 20% mỗi ngày.',
      courseCode: 'CSC10008',
      publishedAt: today.isoStr,
      deadlineAt: plus1.isoStr,
      campus: 'ONLINE',
      locationText: 'Moodle Khoa CNTT',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/',
      attachmentNames: ['Lab03_Guide.pdf'],
      tags: ['Moodle Khoa', 'CSC10008'],
      priorityScore: 98,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-3b',
      isDemo: true,
    },
    {
      externalId: 'demo-lecturer-mail-1',
      source: 'OUTLOOK',
      category: 'GIANG_VIEN',
      title: '[CSC14003] Đổi phòng học chiều thứ 5 sang E105',
      rawContent:
        'Chào lớp NM TTNT, buổi học chiều thứ 5 tuần này đổi phòng từ E302 sang phòng E105 ở cơ sở Linh Trung.',
      summary:
        'Lớp Nhập môn Trí tuệ nhân tạo chiều thứ 5 chuyển từ phòng E302 sang E105 (Linh Trung).',
      courseCode: 'CSC14003',
      lecturerName: 'PGS.TS. Nguyễn Ngọc Thảo',
      senderEmail: 'nnthao@fit.hcmus.edu.vn',
      publishedAt: today.isoStr,
      eventStartAt: thu.isoStr,
      campus: 'CS2',
      locationText: 'Phòng E105',
      attachmentNames: [],
      tags: ['Giảng viên', 'Đổi phòng', 'CS2'],
      priorityScore: 92,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-4b',
      isDemo: true,
    },
    {
      externalId: 'demo-fb-volunteer-1',
      source: 'FB_GROUP',
      category: 'DRL',
      title: 'Tuyển CTV hỗ trợ Ngày hội Việc làm IT (+5đ ĐRL)',
      rawContent:
        'Ban tổ chức cần 30 bạn trực điều phối tại Sảnh B - Linh Trung. Quyền lợi: Giấy chứng nhận + 5 điểm rèn luyện Mục 3.',
      summary:
        'Tuyển 30 cộng tác viên trực tại Sảnh B (Linh Trung), được cấp giấy chứng nhận và cộng 5đ ĐRL Mục 3. Đăng ký qua Google Form.',
      lecturerName: 'Phòng Công tác Sinh viên',
      publishedAt: today.isoStr,
      deadlineAt: makeDateOffset(now, 4, '20:00').isoStr,
      eventStartAt: plus6.isoStr,
      campus: 'CS2',
      locationText: 'Sảnh B (Linh Trung)',
      registrationUrl: 'https://forms.gle/ctv-jobfair-cs2',
      sourceUrl: 'https://facebook.com/',
      attachmentNames: [],
      tags: ['Group FB', 'ĐRL', '+5đ', 'CS2'],
      priorityScore: 87,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-5b',
      isDemo: true,
    },
  ];

  return { items, classes, exams, grades, overrides };
}

export function seedDemoDataIfEnabled(repo: AcademicRepository): boolean {
  const settings = repo.getSettings();
  if (!settings.useDemoData) return false;

  const currentVersion = repo.getMetaFlag('demoSeedVersion');
  if (repo.countItems() > 0 && currentVersion === DEMO_SEED_VERSION) {
    return false;
  }

  repo.clearDemoData();
  const demo = buildDemoDataset();
  repo.replaceWeeklyClasses(demo.classes, true);
  repo.replaceExamSchedules(demo.exams, true);
  repo.replaceCourseGrades(demo.grades, true);
  for (const ovr of demo.overrides) {
    repo.upsertScheduleOverride(ovr);
  }
  for (const item of demo.items) {
    repo.upsertItem(item);
  }
  repo.setMetaFlag('demoSeedVersion', DEMO_SEED_VERSION);
  return true;
}
