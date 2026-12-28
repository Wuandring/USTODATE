import { extname } from 'node:path';

const MAX_EXTRACTED_CHARS = 15_000;

/**
 * Design Pattern #3a: Strategy Pattern for Attachment Text Extraction
 * Supports PDF, DOCX, XLSX/XLS/CSV, and plain text/ICS without native C++ bindings.
 */
export interface IAttachmentParserStrategy {
  readonly name: string;
  canParse(fileName: string, mimeType?: string): boolean;
  extractText(buffer: Buffer, fileName: string): Promise<string>;
}

export class PdfParserStrategy implements IAttachmentParserStrategy {
  readonly name = 'PDF';

  canParse(fileName: string, mimeType?: string): boolean {
    return (
      extname(fileName).toLowerCase() === '.pdf' ||
      mimeType?.toLowerCase() === 'application/pdf'
    );
  }

  async extractText(buffer: Buffer): Promise<string> {
    const { extractText: extractPdfText } = await import('unpdf');
    const { text } = await extractPdfText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const combined = Array.isArray(text) ? text.join('\n') : String(text ?? '');
    return combined.trim().slice(0, MAX_EXTRACTED_CHARS);
  }
}

export class DocxParserStrategy implements IAttachmentParserStrategy {
  readonly name = 'DOCX';

  canParse(fileName: string, mimeType?: string): boolean {
    const ext = extname(fileName).toLowerCase();
    return (
      ext === '.docx' ||
      mimeType?.includes('wordprocessingml.document') === true
    );
  }

  async extractText(buffer: Buffer): Promise<string> {
    const { default: mammoth } = await import('mammoth');
    const res = await mammoth.extractRawText({ buffer });
    return (res.value ?? '').trim().slice(0, MAX_EXTRACTED_CHARS);
  }
}

export class ExcelParserStrategy implements IAttachmentParserStrategy {
  readonly name = 'EXCEL';

  canParse(fileName: string, mimeType?: string): boolean {
    const ext = extname(fileName).toLowerCase();
    return (
      ext === '.xlsx' ||
      ext === '.xls' ||
      ext === '.csv' ||
      mimeType?.includes('spreadsheetml') === true ||
      mimeType === 'text/csv'
    );
  }

  async extractText(buffer: Buffer): Promise<string> {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const chunks: string[] = [];
    for (const sheetName of workbook.SheetNames.slice(0, 4)) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
      if (csv.trim()) {
        chunks.push(`[Sheet: ${sheetName}]\n${csv.trim()}`);
      }
    }
    return chunks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  }
}

export class PlainTextParserStrategy implements IAttachmentParserStrategy {
  readonly name = 'TEXT';

  canParse(fileName: string, mimeType?: string): boolean {
    const ext = extname(fileName).toLowerCase();
    return (
      ['.txt', '.md', '.ics', '.json', '.eml', '.html'].includes(ext) ||
      mimeType?.startsWith('text/') === true
    );
  }

  async extractText(buffer: Buffer): Promise<string> {
    return buffer.toString('utf8').trim().slice(0, MAX_EXTRACTED_CHARS);
  }
}

export class AttachmentParserRegistry {
  private readonly strategies: IAttachmentParserStrategy[];

  constructor(strategies?: IAttachmentParserStrategy[]) {
    this.strategies = strategies ?? [
      new PdfParserStrategy(),
      new DocxParserStrategy(),
      new ExcelParserStrategy(),
      new PlainTextParserStrategy(),
    ];
  }

  async extractAttachmentText(
    fileName: string,
    buffer: Buffer,
    mimeType?: string,
  ): Promise<string> {
    const strategy = this.strategies.find((s) => s.canParse(fileName, mimeType));
    if (!strategy) return '';
    try {
      return await strategy.extractText(buffer, fileName);
    } catch (err) {
      console.warn(`[AttachmentParser] Failed to parse ${fileName}:`, err);
      return '';
    }
  }
}
