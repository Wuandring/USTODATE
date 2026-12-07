import { describe, expect, it } from 'vitest';
import {
  calculateTranscriptOverview,
  convertScore10To4,
  isNonGpaCourse,
} from '../../src/main/connectors/GpaCalculator';
import type { CourseGradeItem } from '../../src/shared/types';

describe('HCMUS GpaCalculator', () => {
  it('converts 10-point scores to 4.0 scale and letter grades accurately', () => {
    expect(convertScore10To4(9.2)).toEqual({ score4: 4.0, letter: 'A+' });
    expect(convertScore10To4(8.5)).toEqual({ score4: 4.0, letter: 'A' });
    expect(convertScore10To4(8.0)).toEqual({ score4: 3.5, letter: 'B+' });
    expect(convertScore10To4(7.2)).toEqual({ score4: 3.0, letter: 'B' });
    expect(convertScore10To4(3.5)).toEqual({ score4: 0.0, letter: 'F' });
  });

  it('excludes GDTC & GDQP and uses highest retake score for cumulative GPA', () => {
    const raw: CourseGradeItem[] = [
      {
        id: '1',
        semester: 'HK1',
        courseCode: 'CSC10001',
        courseName: 'Nhập môn lập trình',
        credits: 4,
        score10: 4.5, // retaken later
        score4: 1.0,
        letterGrade: 'D',
        excludedFromGpa: false,
      },
      {
        id: '2',
        semester: 'HK2',
        courseCode: 'CSC10001',
        courseName: 'Nhập môn lập trình',
        credits: 4,
        score10: 8.5,
        score4: 4.0,
        letterGrade: 'A',
        excludedFromGpa: false,
      },
      {
        id: '3',
        semester: 'HK1',
        courseCode: 'BAA00011',
        courseName: 'Giáo dục thể chất 1',
        credits: 2,
        score10: 5.0,
        score4: 1.5,
        letterGrade: 'D+',
        excludedFromGpa: isNonGpaCourse('BAA00011', 'Giáo dục thể chất 1').excluded,
      },
    ];

    const overview = calculateTranscriptOverview(raw);
    expect(overview.totalCreditsAttempted).toBe(4);
    expect(overview.totalCreditsEarned).toBe(4);
    expect(overview.gpa10).toBe(8.5);
    expect(overview.gpa4).toBe(4.0);
  });
});
