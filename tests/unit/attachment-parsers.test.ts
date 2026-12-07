import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';

describe('AttachmentParserRegistry (Strategy Pattern)', () => {
  const registry = new AttachmentParserRegistry();

  it('extracts text from an in-memory XLSX workbook buffer', async () => {
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['MSSV', 'HoTen', 'DiemRenLuyen'],
      ['23120001', 'Nguyen Van A', 88],
      ['23120002', 'Tran Thi B', 92],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet, 'DRL_HK1');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const extracted = await registry.extractAttachmentText(
      'ket-qua-drl.xlsx',
      buffer,
    );

    expect(extracted).toContain('[Sheet: DRL_HK1]');
    expect(extracted).toContain('23120001');
    expect(extracted).toContain('Nguyen Van A');
    expect(extracted).toContain('92');
  });

  it('extracts plain text / CSV / ICS attachments cleanly', async () => {
    const buf = Buffer.from(
      'Thông báo nộp minh chứng ĐRL tại Phòng CTSV Cơ sở 2 Linh Trung.',
      'utf8',
    );
    const extracted = await registry.extractAttachmentText('note.txt', buf);
    expect(extracted).toContain('Cơ sở 2 Linh Trung');
  });

  it('returns empty string gracefully for unsupported or corrupt files', async () => {
    const emptyRes = await registry.extractAttachmentText(
      'image.png',
      Buffer.from([1, 2, 3]),
    );
    expect(emptyRes).toBe('');

    const corruptPdf = await registry.extractAttachmentText(
      'broken.pdf',
      Buffer.from('not-a-valid-pdf-stream'),
    );
    expect(corruptPdf).toBe('');
  });
});
