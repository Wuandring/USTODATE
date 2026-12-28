import type { RawAcademicItem, SourceType } from '../../shared/types';

export interface ConnectorSyncOutput {
  items: RawAcademicItem[];
  notes?: string;
  importedRows?: number;
  academicChanges?: string[];
  skipReconcile?: boolean;
}

/**
 * Design Pattern #1: Adapter Pattern
 * Unifies 5 disparate HCMUS data sources (FIT Moodle MCP, HCMUS Portal,
 * Outlook @student.hcmus.edu.vn, CTSV/FIT Web Feeds, and FB Extension)
 * behind one consistent contract.
 */
export interface ISourceConnector {
  readonly source: SourceType;
  readonly label: string;
  isConfigured(): boolean;
  sync(): Promise<ConnectorSyncOutput>;
}
