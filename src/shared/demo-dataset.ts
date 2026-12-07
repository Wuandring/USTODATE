import type {
  CourseGradeItem,
  ExamScheduleItem,
  ScheduleOverrideItem,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from './types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makeDateOffset(base: Date, offsetDays: number, time = '09:00'): {
  dateStr: string;
  isoStr: string;
} {
  const d = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + offsetDays,
  );
  const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return { dateStr, isoStr: `${dateStr}T${time}:00+07:00` };
}

function findNextWeekdayOffset(base: Date, targetJsDay: number): number {
  const diff = (targetJsDay - base.getDay() + 7) % 7;
  return diff === 0 ? 2 : diff;
}

function demoScore10To4(score10: number): { score4: number; letter: string } {
  if (score10 >= 9.0) return { score4: 4.0, letter: 'A+' };
  if (score10 >= 8.5) return { score4: 4.0, letter: 'A' };
  if (score10 >= 8.0) return { score4: 3.5, letter: 'B+' };
  if (score10 >= 7.0) return { score4: 3.0, letter: 'B' };
  if (score10 >= 6.5) return { score4: 2.5, letter: 'C+' };
  if (score10 >= 5.5) return { score4: 2.0, letter: 'C' };
  if (score10 >= 5.0) return { score4: 1.5, letter: 'D+' };
  if (score10 >= 4.0) return { score4: 1.0, letter: 'D' };
  return { score4: 0.0, letter: 'F' };
}

/**
 * Single cross-faculty demo dataset shared between Main SQLite seed & standalone Renderer fallback.
 */
export function buildCrossFacultyDemoDataset(now = new Date()): {
  items: Array<
    Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & {
      isDemo: boolean;
    }
  >;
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
  const plus4 = makeDateOffset(now, 4, '20:00');
  const plus6 = makeDateOffset(now, 6, '23:59');
  const plus9 = makeDateOffset(now, 9, '07:30');
  const plus12 = makeDateOffset(now, 12, '13:30');

  const classes: Array<WeeklyClassSession & { isDemo: boolean }> = [
    {
      id: 'demo-cls-1',
      courseCode: 'MTH00030',
      courseName: 'Đại số tuyến tính',
      dayOfWeek: 1,
      startPeriod: 1,
      endPeriod: 4,
      startTime: '07:30',
      endTime: '11:00',
      room: 'E204',
      campus: 'CS2',
      lecturer: 'TS. Nguyễn Minh Trí',
      semester: 'HK1 2026-2027',
      isDemo: true,
    },
    {
      id: 'demo-cls-2',
      courseCode: 'PHY00004',
      courseName: 'Vật lý đại cương 2 (Điện từ - Quang)',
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
      courseCode: 'CHE00002',
      courseName: 'Hóa đại cương 2',
      dayOfWeek: 4,
      startPeriod: 6,
      endPeriod: 9,
      startTime: '12:30',
      endTime: '16:00',
      room: 'E302',
      campus: 'CS2',
      lecturer: 'PGS.TS. Lê Thảo Vy',
      semester: 'HK1 2026-2027',
      isDemo: true,
    },
    {
      id: 'demo-cls-4',
      courseCode: 'CSC10004',
      courseName: 'Cấu trúc dữ liệu & Giải thuật',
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
      courseCode: 'CHE00002',
      courseName: 'Hóa đại cương 2',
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
      courseCode: 'PHY00004',
      courseName: 'Vật lý đại cương 2',
      examDate: plus9.dateStr,
      startTime: '07:30',
      durationMinutes: 90,
      room: 'F201',
      campus: 'CS2',
      examType: 'CUOI_KY',
      notes: 'Được mang 1 tờ A4 viết tay công thức Điện từ',
      isDemo: true,
    },
    {
      id: 'demo-ex-2',
      courseCode: 'MTH00030',
      courseName: 'Đại số tuyến tính',
      examDate: plus12.dateStr,
      startTime: '13:30',
      durationMinutes: 90,
      room: 'I23',
      campus: 'CS1',
      examType: 'CUOI_KY',
      notes: 'Không sử dụng máy tính lập trình',
      isDemo: true,
    },
  ];

  const rawGrades = [
    { sem: 'HK1 2025-2026', code: 'MTH00003', name: 'Vi tích phân 1B', cr: 4, s10: 8.6 },
    { sem: 'HK1 2025-2026', code: 'PHY00001', name: 'Vật lý đại cương 1', cr: 3, s10: 8.3 },
    { sem: 'HK1 2025-2026', code: 'BAA00011', name: 'Giáo dục thể chất 1', cr: 2, s10: 8.0, ex: true, reason: 'Giáo dục thể chất (không tính GPA)' },
    { sem: 'HK2 2025-2026', code: 'CHE00001', name: 'Hóa đại cương 1', cr: 3, s10: 8.8 },
    { sem: 'HK2 2025-2026', code: 'CSC10001', name: 'Nhập môn lập trình', cr: 4, s10: 9.0 },
    { sem: 'HK2 2025-2026', code: 'BIO00001', name: 'Sinh học đại cương', cr: 3, s10: 8.4 },
  ];

  const grades: Array<CourseGradeItem & { isDemo: boolean }> = rawGrades.map(
    (g, idx) => {
      const conv = demoScore10To4(g.s10);
      return {
        id: `demo-gr-${idx}`,
        semester: g.sem,
        courseCode: g.code,
        courseName: g.name,
        credits: g.cr,
        score10: g.s10,
        score4: conv.score4,
        letterGrade: conv.letter,
        excludedFromGpa: Boolean(g.ex),
        excludeReason: g.reason,
        isDemo: true,
      };
    },
  );

  const items: Array<
    Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & {
      isDemo: boolean;
    }
  > = [
    {
      externalId: 'demo-hocphi-1',
      source: 'HCMUS_PORTAL',
      category: 'HOC_PHI',
      title: 'Thông báo đóng học phí HK1 và hiệu chỉnh đăng ký học phần',
      rawContent:
        'Sinh viên các khoa hoàn tất đóng học phí HK1 qua Portal trước 17:00. Sau thời hạn trên hệ thống sẽ tạm khóa xem lịch thi cuối kỳ.',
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
      contentHash: 'demo-hash-hp-v4',
      isDemo: true,
    },
    {
      externalId: 'demo-drl-outlook-1',
      source: 'OUTLOOK',
      category: 'DRL',
      title: 'Đợt nộp minh chứng Điểm rèn luyện HK1 toàn trường',
      rawContent:
        'Phòng CTSV thông báo sinh viên kiểm tra điểm dự kiến và nộp bổ sung minh chứng ĐRL trước hạn chót trên trang hcmus.drl.vn.',
      summary:
        'Nộp bổ sung minh chứng ĐRL trên hcmus.drl.vn cho tất cả các khóa; có giấy xác nhận hoạt động khoa/trường được cộng thêm tối đa 10 điểm Mục 3.',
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
      contentHash: 'demo-hash-drl-v4',
      isDemo: true,
    },
    {
      externalId: 'demo-seminar-fb-1',
      source: 'FB_GROUP',
      category: 'CHUYEN_DE',
      title: 'Chuyên đề NCKH & Học bổng Trao đổi Sinh viên KHTN',
      rawContent:
        'Đoàn - Hội trường tổ chức chuyên đề lúc 14:00 tại Hội trường I (227 Nguyễn Văn Cừ, Q.5). Hạn điền form giữ chỗ trước 22:00 tối hôm trước.',
      summary:
        'Diễn ra lúc 14:00 thứ Tư tại Hội trường I (CS1 Nguyễn Văn Cừ), tính 1 buổi Chuyên đề và cộng 3đ ĐRL. Cần điền form trước 22:00 tối hôm trước.',
      lecturerName: 'Đoàn - Hội ĐH KHTN',
      publishedAt: today.isoStr,
      deadlineAt: wedMinus1.isoStr,
      eventStartAt: wed.isoStr,
      campus: 'CS1',
      locationText: 'Hội trường I (227 Nguyễn Văn Cừ)',
      registrationUrl: 'https://forms.gle/hcmus-nckh-seminar',
      sourceUrl: 'https://ctsv.hcmus.edu.vn/',
      attachmentNames: [],
      tags: ['Chuyên đề', '+3đ ĐRL', 'CS1'],
      priorityScore: 94,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-cd-v4',
      isDemo: true,
    },
    {
      externalId: 'demo-moodle-lab-1',
      source: 'HCMUS_MOODLE',
      category: 'DEADLINE',
      title: '[PHY00004] Nộp báo cáo Thí nghiệm Quang học & Quiz Chương 4',
      rawContent:
        'Sinh viên tải file báo cáo PDF đúng định dạng MSSV_BaoCao04.pdf và làm Quiz trên Moodle Trường trước 23:55.',
      summary:
        'Nộp file báo cáo Thí nghiệm Quang học (PDF) và hoàn thành Quiz Chương 4 trên courses.hcmus.edu.vn trước 23:55 ngày mai.',
      courseCode: 'PHY00004',
      publishedAt: today.isoStr,
      deadlineAt: plus1.isoStr,
      campus: 'ONLINE',
      locationText: 'courses.hcmus.edu.vn',
      sourceUrl: 'https://courses.hcmus.edu.vn/',
      attachmentNames: ['Huong-dan-TN-Quang-Hoc.pdf'],
      tags: ['Moodle Trường', 'PHY00004'],
      priorityScore: 98,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-moodle-v4',
      isDemo: true,
    },
    {
      externalId: 'demo-lecturer-mail-1',
      source: 'OUTLOOK',
      category: 'GIANG_VIEN',
      title: '[CHE00002] Giảng viên báo đổi phòng học chiều thứ 5 sang E105',
      rawContent:
        'Chào lớp Hóa đại cương 2, buổi học chiều thứ 5 tuần này đổi phòng từ E302 sang phòng E105 ở cơ sở Linh Trung.',
      summary:
        'Lớp Hóa đại cương 2 (CHE00002) chiều thứ 5 chuyển từ phòng E302 sang E105 (Linh Trung).',
      courseCode: 'CHE00002',
      lecturerName: 'PGS.TS. Lê Thảo Vy',
      senderEmail: 'ltvy@hcmus.edu.vn',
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
      contentHash: 'demo-hash-gv-v4',
      isDemo: true,
    },
    {
      externalId: 'demo-fb-volunteer-1',
      source: 'FB_GROUP',
      category: 'DRL',
      title: 'Tuyển CTV Ngày hội Sinh viên Tự Nhiên (+5đ ĐRL)',
      rawContent:
        'Ban tổ chức cần 40 bạn trực điều phối các gian hàng khoa tại Sảnh B - Linh Trung. Quyền lợi: Giấy chứng nhận + 5 điểm rèn luyện Mục 3.',
      summary:
        'Tuyển 40 cộng tác viên trực tại Sảnh B (Linh Trung), được cấp giấy chứng nhận và cộng 5đ ĐRL Mục 3. Đăng ký qua Google Form.',
      lecturerName: 'Phòng Công tác Sinh viên',
      publishedAt: today.isoStr,
      deadlineAt: plus4.isoStr,
      eventStartAt: plus6.isoStr,
      campus: 'CS2',
      locationText: 'Sảnh B (Linh Trung)',
      registrationUrl: 'https://forms.gle/hcmus-festival-cs2',
      sourceUrl: 'https://facebook.com/',
      attachmentNames: [],
      tags: ['Group FB', 'ĐRL', '+5đ', 'CS2'],
      priorityScore: 87,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'demo-hash-vol-v4',
      isDemo: true,
    },
  ];

  return { items, classes, exams, grades, overrides };
}
