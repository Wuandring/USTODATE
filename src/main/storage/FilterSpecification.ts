import type {
  CampusCode,
  FilterRuleNode,
  ItemCategory,
  UnifiedAcademicItem,
} from '../../shared/types';
import { stripVietnameseAccents } from './VietnameseSearchNormalizer';

/**
 * Design Pattern #4b: Specification Pattern
 * Encapsulates user-defined academic filtering rules as composable boolean trees
 * that can be edited in Settings and persisted as JSON.
 */
export interface IFilterSpecification<T> {
  isSatisfiedBy(candidate: T): boolean;
}

export class AndSpecification<T> implements IFilterSpecification<T> {
  constructor(private readonly specs: IFilterSpecification<T>[]) {}

  isSatisfiedBy(candidate: T): boolean {
    if (this.specs.length === 0) return true;
    return this.specs.every((spec) => spec.isSatisfiedBy(candidate));
  }
}

export class OrSpecification<T> implements IFilterSpecification<T> {
  constructor(private readonly specs: IFilterSpecification<T>[]) {}

  isSatisfiedBy(candidate: T): boolean {
    if (this.specs.length === 0) return true;
    return this.specs.some((spec) => spec.isSatisfiedBy(candidate));
  }
}

export class NotSpecification<T> implements IFilterSpecification<T> {
  constructor(private readonly inner: IFilterSpecification<T>) {}

  isSatisfiedBy(candidate: T): boolean {
    return !this.inner.isSatisfiedBy(candidate);
  }
}

export class CategorySpecification implements IFilterSpecification<UnifiedAcademicItem> {
  constructor(private readonly categories: ItemCategory[]) {}

  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    return this.categories.includes(item.category);
  }
}

export class CampusSpecification implements IFilterSpecification<UnifiedAcademicItem> {
  constructor(private readonly campuses: CampusCode[]) {}

  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    return this.campuses.includes(item.campus);
  }
}

export class SenderMatchSpecification implements IFilterSpecification<UnifiedAcademicItem> {
  private readonly normalizedPatterns: string[];

  constructor(patterns: string[]) {
    this.normalizedPatterns = patterns
      .map((p) => stripVietnameseAccents(p.trim()))
      .filter(Boolean);
  }

  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    if (this.normalizedPatterns.length === 0) return false;
    const sender = stripVietnameseAccents(
      `${item.senderEmail ?? ''} ${item.lecturerName ?? ''}`,
    );
    return this.normalizedPatterns.some((pattern) => sender.includes(pattern));
  }
}

export class KeywordMatchSpecification implements IFilterSpecification<UnifiedAcademicItem> {
  private readonly normalizedKeywords: string[];

  constructor(keywords: string[]) {
    this.normalizedKeywords = keywords
      .map((k) => stripVietnameseAccents(k.trim()))
      .filter(Boolean);
  }

  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    if (this.normalizedKeywords.length === 0) return false;
    const haystack = stripVietnameseAccents(
      `${item.title} ${item.summary} ${item.rawContent} ${item.tags.join(' ')}`,
    );
    return this.normalizedKeywords.some((kw) => haystack.includes(kw));
  }
}

export class HasRegistrationFormSpecification
  implements IFilterSpecification<UnifiedAcademicItem>
{
  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    return Boolean(item.registrationUrl && item.registrationUrl.trim().length > 0);
  }
}

export class MinPrioritySpecification implements IFilterSpecification<UnifiedAcademicItem> {
  constructor(private readonly minScore: number) {}

  isSatisfiedBy(item: UnifiedAcademicItem): boolean {
    return item.priorityScore >= this.minScore;
  }
}

export const DEFAULT_FILTER_RULE: FilterRuleNode = {
  type: 'OR',
  children: [
    {
      type: 'CATEGORY',
      categories: ['DRL', 'CHUYEN_DE', 'DEADLINE', 'LICH_THI', 'GIANG_VIEN', 'HOC_PHI'],
    },
    {
      type: 'SENDER',
      patterns: [
        'diemrenluyen@hcmus.edu.vn',
        'congtacsinhvien@hcmus.edu.vn',
        '@fit.hcmus.edu.vn',
        '@hcmus.edu.vn',
      ],
    },
    {
      type: 'HAS_FORM',
    },
  ],
};

export function buildSpecificationFromRule(
  node: FilterRuleNode,
): IFilterSpecification<UnifiedAcademicItem> {
  switch (node.type) {
    case 'AND':
      return new AndSpecification(node.children.map(buildSpecificationFromRule));
    case 'OR':
      return new OrSpecification(node.children.map(buildSpecificationFromRule));
    case 'NOT':
      return new NotSpecification(buildSpecificationFromRule(node.child));
    case 'CATEGORY':
      return new CategorySpecification(node.categories);
    case 'CAMPUS':
      return new CampusSpecification(node.campuses);
    case 'SENDER':
      return new SenderMatchSpecification(node.patterns);
    case 'KEYWORD':
      return new KeywordMatchSpecification(node.keywords);
    case 'HAS_FORM':
      return new HasRegistrationFormSpecification();
    case 'MIN_PRIORITY':
      return new MinPrioritySpecification(node.minScore);
  }
}
