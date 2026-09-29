import {
  AccountingChallengeType,
  BackpackTone,
  CHALLENGE_TYPE_META,
  CourseAccounting,
  MAX_EQUIPPED_ITEMS_PER_CHALLENGE,
} from '../accounting.models';
import { BackendCourseEnrollment } from './course-enrollments-api.service';

/** Every course offers every challenge type until Course says otherwise. */
const CHALLENGE_TYPES = Object.keys(CHALLENGE_TYPE_META) as AccountingChallengeType[];

/** Backpack colors, assigned to courses in order. */
const BACKPACK_TONES: readonly BackpackTone[] = ['red', 'green', 'cyan', 'gold', 'magenta'];

/** PAR-12 PRD default (3/3), shown only while Accounting does not answer for the course. */
const DEFAULT_LIVES = 3;

/** XP the level bar shows while Roadmap does not expose the level. */
const PLACEHOLDER_LEVEL_XP = 100;

/**
 * Empty accounting of one enrolled course: `courseId` is the cohort id and the name
 * comes from Course. Balance, lives, inventory and XP start empty and are overlaid
 * later with what Accounting and Roadmap return. The backpack is derived from the
 * course, since no service defines it.
 *
 * @param index position of the course, used to pick the backpack color.
 */
export function enrollmentToCourseAccounting(
  enrollment: BackendCourseEnrollment,
  index: number,
): CourseAccounting {
  return {
    courseId: enrollment.cohortId,
    courseName: enrollment.courseBaseName,
    level: 1,
    coins: 0,
    lives: DEFAULT_LIVES,
    maxLives: DEFAULT_LIVES,
    totalXp: 0,
    currentXp: 0,
    levelXp: PLACEHOLDER_LEVEL_XP,
    challengeTypes: [...CHALLENGE_TYPES],
    backpack: {
      tone: BACKPACK_TONES[index % BACKPACK_TONES.length],
      emblemText: enrollment.courseBaseName.slice(0, 2).toUpperCase(),
    },
    equippedItems: CHALLENGE_TYPES.map(challengeType => ({
      challengeType,
      slots: Array.from({ length: MAX_EQUIPPED_ITEMS_PER_CHALLENGE }, () => null),
    })),
    unlockedItems: [],
  };
}
