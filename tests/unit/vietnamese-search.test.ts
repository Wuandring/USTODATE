import { describe, expect, it, afterEach } from 'vitest';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import {
  buildFtsMatchQuery,
  stripVietnameseAccents,
} from '../../src/main/storage/VietnameseSearchNormalizer';

describe('VietnameseSearchNormalizer & FTS5 Smart Search', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('strips Vietnamese diacritics including đ/Đ accurately', () => {
    expect(stripVietnameseAccents('Điểm rèn luyện Cơ sở 2 Linh Trung - ĐHQG')).toBe(
      'diem ren luyen co so 2 linh trung - dhqg',
    );
  });

  it('expands HCMUS abbreviations (drl, cd, cs2, nvc) in FTS queries', () => {
    const { ftsQuery } = buildFtsMatchQuery('chuyen de cs2');
    expect(ftsQuery).toContain('"chuyen"*');
    expect(ftsQuery).toContain('"cs2"*');
    expect(ftsQuery).toContain('linh');
  });

  it('matches accented Vietnamese items using unaccented + shorthand queries in SQLite FTS5', () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);

    repo.upsertItem({
      externalId: 'drl-1',
      source: 'OUTLOOK',
      category: 'DRL',
      title: 'Thông báo nộp minh chứng Điểm rèn luyện HK1',
      rawContent: 'Sinh viên nộp minh chứng tại hcmus.drl.vn trước ngày 20/12.',
      summary: 'Nộp minh chứng ĐRL trước 20/12 trên hệ thống hcmus.drl.vn.',
      senderEmail: 'diemrenluyen@hcmus.edu.vn',
      publishedAt: '2026-12-07T08:00:00.000Z',
      campus: 'CS2',
      locationText: 'Cơ sở 2 Linh Trung, Thủ Đức',
      registrationUrl: 'https://hcmus.drl.vn',
      attachmentNames: ['huong-dan-drl.pdf'],
      tags: ['ĐRL', 'CTSV'],
      priorityScore: 95,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'hash-drl-1',
    });

    repo.upsertItem({
      externalId: 'sem-1',
      source: 'FB_GROUP',
      category: 'CHUYEN_DE',
      title: 'Seminar AI & Cloud Computing Khoa CNTT',
      rawContent: 'Tổ chức tại Hội trường I, 227 Nguyễn Văn Cừ Q5.',
      summary: 'Chuyên đề AI tại CS1 Nguyễn Văn Cừ, điểm danh tính ĐRL.',
      lecturerName: 'Thầy Nguyễn Văn An',
      publishedAt: '2026-12-07T09:00:00.000Z',
      campus: 'CS1',
      locationText: '227 Nguyễn Văn Cừ, Q.5',
      attachmentNames: [],
      tags: ['Chuyên đề', 'FIT'],
      priorityScore: 88,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'hash-sem-1',
    });

    const drlHits = repo.searchItems({ query: 'drl linh trung' });
    expect(drlHits).toHaveLength(1);
    expect(drlHits[0].item.externalId).toBe('drl-1');

    const cdHits = repo.searchItems({ query: 'cd nvc' });
    expect(cdHits).toHaveLength(1);
    expect(cdHits[0].item.externalId).toBe('sem-1');

    const gvHits = repo.searchItems({ query: 'nguyen van an' });
    expect(gvHits).toHaveLength(1);
    expect(gvHits[0].item.lecturerName).toBe('Thầy Nguyễn Văn An');
  });
});
