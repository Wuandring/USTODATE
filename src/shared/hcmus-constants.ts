import type { CampusCode, ItemCategory, SourceType } from './types';

export const EXTENSION_BRIDGE_HOST = '127.0.0.1';
export const EXTENSION_BRIDGE_PORT = 47821;

export const HCMUS_PERIOD_SCHEDULE: Record<number, { start: string; end: string }> = {
  1: { start: '07:30', end: '08:20' },
  2: { start: '08:20', end: '09:10' },
  3: { start: '09:20', end: '10:10' },
  4: { start: '10:10', end: '11:00' },
  5: { start: '11:10', end: '12:00' },
  6: { start: '12:30', end: '13:20' },
  7: { start: '13:20', end: '14:10' },
  8: { start: '14:20', end: '15:10' },
  9: { start: '15:10', end: '16:00' },
  10: { start: '16:10', end: '17:00' },
  11: { start: '17:45', end: '18:35' },
  12: { start: '18:35', end: '19:25' },
  13: { start: '19:30', end: '20:20' },
};

export const CAMPUS_KEYWORDS: Record<Exclude<CampusCode, 'UNKNOWN'>, string[]> = {
  CS1: [
    '227 nguyen van cu',
    'nguyen van cu',
    'nvc',
    'co so 1',
    'cs1',
    'cs 1',
    'quan 5',
    'q.5',
    'q5',
    'hoi truong i',
    'giang duong 1',
    'nha i',
    'day i',
    'phong i',
  ],
  CS2: [
    'linh trung',
    'thu duc',
    'co so 2',
    'cs2',
    'cs 2',
    'lang dai hoc',
    'dhqg',
    'khu do thi dhqg',
    'nha dieu hanh',
    'hoi truong tran chi dao',
    'toa e',
    'toa f',
    'toa g',
    'phong e',
    'phong f',
  ],
  ONLINE: [
    'zoom.us',
    'meet.google.com',
    'teams.microsoft.com',
    'ms teams',
    'microsoft teams',
    'truc tuyen',
    'online',
    'webinar',
    'livestream',
  ],
};

export const SMART_SEARCH_SYNONYMS: Record<string, string[]> = {
  drl: ['diem ren luyen', 'ren luyen', 'minh chung', 'ctsv'],
  cd: ['chuyen de', 'seminar', 'hoi thao', 'talkshow'],
  seminar: ['chuyen de', 'hoi thao', 'talkshow'],
  cs1: ['co so 1', 'nguyen van cu', 'nvc', 'quan 5'],
  nvc: ['co so 1', 'nguyen van cu', 'cs1'],
  cs2: ['co so 2', 'linh trung', 'thu duc', 'dhqg'],
  lt: ['linh trung', 'co so 2', 'cs2'],
  td: ['thu duc', 'linh trung', 'cs2'],
  gv: ['giang vien', 'thay', 'co', 'tro giang'],
  tkb: ['thoi khoa bieu', 'lich hoc', 'phong hoc'],
  dt: ['lich thi', 'diem thi', 'phong thi', 'cuoi ky', 'giua ky'],
  thi: ['lich thi', 'phong thi', 'cuoi ky', 'giua ky'],
  dl: ['deadline', 'han nop', 'bai tap', 'do an', 'lab'],
  hp: ['hoc phi', 'dong hoc phi', 'dkhp', 'dang ky hoc phan'],
  hocphi: ['hoc phi', 'dong hoc phi', 'gia han hoc phi'],
  nghi: ['nghi hoc', 'tam ngung', 'bao nghi', 'hoc bu'],
  bu: ['hoc bu', 'doi lich', 'doi phong', 'chuyen phong'],
  dk: ['dang ky', 'form', 'bieu mau'],
};

export const CATEGORY_LABELS_VI: Record<ItemCategory, string> = {
  DRL: 'Điểm rèn luyện',
  CHUYEN_DE: 'Chuyên đề',
  DEADLINE: 'Hạn nộp',
  LICH_THI: 'Lịch thi',
  LICH_HOC: 'Lịch học',
  GIANG_VIEN: 'Giảng viên',
  HOC_VU: 'Học vụ',
  HOC_PHI: 'Học phí & ĐKHP',
  OTHER: 'Tin khác',
};

export const SOURCE_LABELS_VI: Record<SourceType, string> = {
  OUTLOOK: 'Mail trường',
  HCMUS_MOODLE: 'Moodle Trường',
  FIT_MOODLE: 'Moodle Khoa CNTT',
  HCMUS_PORTAL: 'Portal',
  HCMUS_WEB: 'Web trường',
  FIT_WEB: 'Trang tin FIT',
  FB_GROUP: 'Group FB',
  MANUAL: 'Tự thêm',
};

export const DEFAULT_TRUSTED_FB_AUTHORS = [
  'Phòng Công tác Sinh viên',
  'Giáo vụ Khoa',
  'Đoàn - Hội',
  'BCH Đoàn',
];

export const DEFAULT_OFFICIAL_SENDERS = [
  'diemrenluyen@hcmus.edu.vn',
  'congtacsinhvien@hcmus.edu.vn',
  'pdt@hcmus.edu.vn',
  '@hcmus.edu.vn',
];

export const DEFAULT_PINNED_FB_GROUPS = [
  'Phòng Công tác Sinh viên ĐH KHTN',
  'Đoàn Thanh niên - Hội Sinh viên ĐH KHTN',
  'Thông tin Sinh viên ĐH Khoa học Tự nhiên',
  'Sinh viên KHTN - Thông báo Học vụ & ĐRL',
];
