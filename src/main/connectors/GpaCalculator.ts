import type {
  CourseGradeItem,
  SemesterGpa,
  TranscriptOverview,
} from '../../shared/types';

export function convertScore10To4(score10: number): {
  score4: number;
  letter: string;
} {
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

export function isNonGpaCourse(courseCode: string, courseName: string): {
  excluded: boolean;
  reason?: string;
} {
  const code = courseCode.trim().toUpperCase();
  const name = courseName.trim().toLowerCase();

  if (
    code.startsWith('BAA0001') ||
    code.startsWith('GDTC') ||
    name.includes('thể chất') ||
    name.includes('the chat')
  ) {
    return { excluded: true, reason: 'Giáo dục thể chất (không tính GPA)' };
  }
  if (
    code.startsWith('BAA0003') ||
    code.startsWith('GDQP') ||
    name.includes('quốc phòng') ||
    name.includes('quoc phong')
  ) {
    return { excluded: true, reason: 'Giáo dục quốc phòng (không tính GPA)' };
  }
  if (name.includes('anh văn dự bị') || name.includes('tiếng anh tăng cường')) {
    return { excluded: true, reason: 'Học phần điều kiện (không tính GPA)' };
  }
  return { excluded: false };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateTranscriptOverview(
  courses: CourseGradeItem[],
): TranscriptOverview {
  const bySemester = new Map<string, CourseGradeItem[]>();
  for (const c of courses) {
    const list = bySemester.get(c.semester) ?? [];
    list.push(c);
    bySemester.set(c.semester, list);
  }

  const semesterSummaries: SemesterGpa[] = [];
  for (const [semester, semCourses] of bySemester.entries()) {
    let weighted10 = 0;
    let weighted4 = 0;
    let creditsAttempted = 0;
    let creditsEarned = 0;

    for (const c of semCourses) {
      if (c.excludedFromGpa) {
        if (c.score10 >= 5.0) {
          // Non-GPA mandatory courses still don't enter GPA denominator
        }
        continue;
      }
      creditsAttempted += c.credits;
      weighted10 += c.score10 * c.credits;
      weighted4 += c.score4 * c.credits;
      if (c.score10 >= 5.0) {
        creditsEarned += c.credits;
      }
    }

    semesterSummaries.push({
      semester,
      gpa10: creditsAttempted > 0 ? round2(weighted10 / creditsAttempted) : 0,
      gpa4: creditsAttempted > 0 ? round2(weighted4 / creditsAttempted) : 0,
      creditsAttempted,
      creditsEarned,
    });
  }

  // Cumulative GPA/CPA: deduplicate retaken courses by keeping highest score10 per courseCode
  const bestByCourse = new Map<string, CourseGradeItem>();
  for (const c of courses) {
    if (c.excludedFromGpa) continue;
    const key = c.courseCode.trim().toUpperCase() || c.id;
    const prev = bestByCourse.get(key);
    if (!prev || c.score10 > prev.score10) {
      bestByCourse.set(key, c);
    }
  }

  let totalWeighted10 = 0;
  let totalWeighted4 = 0;
  let totalCreditsAttempted = 0;
  let totalCreditsEarned = 0;

  for (const c of bestByCourse.values()) {
    totalCreditsAttempted += c.credits;
    totalWeighted10 += c.score10 * c.credits;
    totalWeighted4 += c.score4 * c.credits;
    if (c.score10 >= 5.0) {
      totalCreditsEarned += c.credits;
    }
  }

  return {
    gpa10:
      totalCreditsAttempted > 0
        ? round2(totalWeighted10 / totalCreditsAttempted)
        : 0,
    gpa4:
      totalCreditsAttempted > 0
        ? round2(totalWeighted4 / totalCreditsAttempted)
        : 0,
    totalCreditsEarned,
    totalCreditsAttempted,
    semesterSummaries,
    courses,
  };
}
