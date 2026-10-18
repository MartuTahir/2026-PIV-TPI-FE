import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { COURSES_HELP_TOPICS } from './help-topics';

/** Courses API contract the definitions rest on, at the commit they were checked against. */
const CONTRACT = 'tpi-course@03e1df42:src/main/resources/swagger.yaml';

/** Courses backend sources, at the same commit. */
const BACKEND = 'tpi-course@03e1df42:src/main/java/ar/edu/utn/frc/tup/p4/services';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Braian Heredia (Group 01, Courses), 2026-10-17';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic and each entry for at
 * least one source: a help without evidence does not compile.
 */
export const COURSES_HELP_SOURCES: Readonly<Record<keyof typeof COURSES_HELP_TOPICS, HelpSources>> =
  {
    restrictions: [
      `${CONTRACT} (L1738-1743, L4066-4129)`,
      'tpi-course@03e1df42:docs/section-restrictions.md (L11-21)',
      `${BACKEND}/CourseSectionService.java (L131-139, teachers always see the section)`,
      `${BACKEND}/restrictions/SectionRestrictionEvaluator.java (L82-84, L96-97)`,
      OWNER,
    ],
    conditions: [
      `${CONTRACT} (L4080-4110, maxItems 10)`,
      `${BACKEND}/restrictions/SectionRestrictionEvaluator.java (L121-135)`,
      OWNER,
    ],
    importMetrics: [
      `${CONTRACT} (L3511-3529)`,
      `${BACKEND}/studentRoster/StudentRosterProcessingService.java (L124-130, header and blank rows are not counted)`,
      OWNER,
    ],
    skippedRows: [
      `${CONTRACT} (L635-636)`,
      `${BACKEND}/studentRoster/StudentRosterProcessingService.java (L33-44, L124-130, L178-212)`,
      `${BACKEND}/studentRoster/RosterDuplicateTracker.java (L41-48)`,
      OWNER,
    ],
  };
