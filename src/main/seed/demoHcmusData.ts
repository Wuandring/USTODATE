import { buildCrossFacultyDemoDataset } from '../../shared/demo-dataset';
import type { AcademicRepository } from '../storage/AcademicRepository';

export const DEMO_SEED_VERSION = 'v4';

export function buildDemoDataset(now = new Date()) {
  return buildCrossFacultyDemoDataset(now);
}

export function seedDemoDataIfEnabled(repo: AcademicRepository): boolean {
  const settings = repo.getSettings();
  if (!settings.useDemoData) return false;

  const currentVersion = repo.getMetaFlag('demoSeedVersion');
  if (repo.countItems() > 0 && currentVersion === DEMO_SEED_VERSION) {
    return false;
  }

  repo.clearDemoData();
  const demo = buildDemoDataset();
  repo.replaceWeeklyClasses(demo.classes, true);
  repo.replaceExamSchedules(demo.exams, true);
  repo.replaceCourseGrades(demo.grades, true);
  for (const ovr of demo.overrides) {
    repo.upsertScheduleOverride(ovr);
  }
  for (const item of demo.items) {
    repo.upsertItem(item);
  }
  repo.setMetaFlag('demoSeedVersion', DEMO_SEED_VERSION);
  return true;
}
