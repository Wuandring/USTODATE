import { describe, expect, it } from 'vitest';
import {
  buildSpecificationFromRule,
  DEFAULT_FILTER_RULE,
} from '../../src/main/storage/FilterSpecification';
import type { FilterRuleNode, UnifiedAcademicItem } from '../../src/shared/types';

function makeItem(overrides: Partial<UnifiedAcademicItem>): UnifiedAcademicItem {
  return {
    id: '1',
    externalId: 'ext-1',
    source: 'OUTLOOK',
    category: 'OTHER',
    title: 'Tin thử nghiệm',
    rawContent: 'Nội dung thử nghiệm',
    summary: 'Tóm tắt thử nghiệm',
    publishedAt: '2026-12-07T08:00:00.000Z',
    campus: 'UNKNOWN',
    attachmentNames: [],
    tags: [],
    priorityScore: 50,
    isRead: false,
    isPinned: false,
    isImportant: false,
    summarizedBy: 'LOCAL_HEURISTIC',
    contentHash: 'hash',
    createdAt: '2026-12-07T08:00:00.000Z',
    updatedAt: '2026-12-07T08:00:00.000Z',
    ...overrides,
  };
}

describe('FilterSpecification (Specification Pattern)', () => {
  it('matches official CTSV / lecturer / DRL / seminar items with DEFAULT_FILTER_RULE', () => {
    const spec = buildSpecificationFromRule(DEFAULT_FILTER_RULE);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          category: 'DRL',
          senderEmail: 'diemrenluyen@hcmus.edu.vn',
        }),
      ),
    ).toBe(true);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          category: 'OTHER',
          senderEmail: 'nvminh@fit.hcmus.edu.vn',
        }),
      ),
    ).toBe(true);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          category: 'OTHER',
          senderEmail: 'promo@shop.vn',
        }),
      ),
    ).toBe(false);
  });

  it('supports composable AND / OR / NOT rules from Settings JSON', () => {
    const customRule: FilterRuleNode = {
      type: 'AND',
      children: [
        { type: 'CAMPUS', campuses: ['CS2', 'ONLINE'] },
        {
          type: 'OR',
          children: [
            { type: 'CATEGORY', categories: ['CHUYEN_DE', 'DRL'] },
            { type: 'HAS_FORM' },
          ],
        },
        {
          type: 'NOT',
          child: { type: 'KEYWORD', keywords: ['hủy'] },
        },
      ],
    };

    const spec = buildSpecificationFromRule(customRule);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          campus: 'CS2',
          category: 'CHUYEN_DE',
          title: 'Seminar AI tại Linh Trung',
        }),
      ),
    ).toBe(true);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          campus: 'CS1',
          category: 'CHUYEN_DE',
          title: 'Seminar AI tại NVC',
        }),
      ),
    ).toBe(false);

    expect(
      spec.isSatisfiedBy(
        makeItem({
          campus: 'CS2',
          category: 'CHUYEN_DE',
          title: 'Thông báo hủy buổi chuyên đề',
        }),
      ),
    ).toBe(false);
  });
});
