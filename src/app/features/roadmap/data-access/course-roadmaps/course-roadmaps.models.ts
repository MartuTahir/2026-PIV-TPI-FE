/**
 * Where the XP of a roadmap adds up (T-17.3): to the course total (`COURSE`) or to a total of its
 * own (`ROADMAP`). A change applies from then on; XP already earned stays where it was.
 */
export type ProgressScope = 'COURSE' | 'ROADMAP';

export const PROGRESS_SCOPES: readonly ProgressScope[] = ['COURSE', 'ROADMAP'];

/**
 * One live roadmap of a course, as `GET /courses/{courseId}/roadmaps` lists it (HU-57). The
 * case-converter interceptor turns the backend snake_case keys into these.
 */
export interface CourseRoadmap {
  readonly roadmapId: string;
  readonly courseId: string;
  readonly name: string;
  /** The roadmap the course routes (`/courses/{id}`) answer; exactly one per course. */
  readonly isPrimary: boolean;
  readonly progressScope: ProgressScope;
  /** The course was archived in Courses: every roadmap of it is read-only. */
  readonly archived: boolean;
  readonly createdAt: string;
  /**
   * Every student of the course sees it (HU-61); when false, only those of `groupIds`. Missing
   * from a backend without HU-61 (T-61.1), which means everyone, as before.
   */
  readonly visibleToAll?: boolean;
  /** Courses groups that see it when it is not for everyone. Empty or missing when it is. */
  readonly groupIds?: readonly string[];
}

/** Whether only some groups see the roadmap; a backend without HU-61 means everyone. */
export function isForSomeGroups(roadmap: CourseRoadmap): boolean {
  return roadmap.visibleToAll === false;
}

/** Course settings of the roadmap service (T-57.1). */
export interface CourseRoadmapSettings {
  readonly courseId: string;
  /** Whether the course may have more than one roadmap. Off by default. */
  readonly multipleRoadmapsAllowed: boolean;
}

/** Partial edit of a roadmap (`PATCH /roadmaps/{id}`): what is left out does not change. */
export interface CourseRoadmapPatch {
  readonly name?: string;
  /** Only `true`: the primary roadmap changes by picking another one. */
  readonly isPrimary?: true;
  readonly progressScope?: ProgressScope;
}

/**
 * A unit or node of a clone that lost its anchor to Courses: when a roadmap is cloned into another
 * course, those sections and materials do not exist there, so the teacher has to link them again.
 */
export interface UnlinkedItem {
  readonly type: 'SECTION' | 'NODE';
  readonly id: string;
  readonly name: string;
}

/** Answer of `POST /roadmaps/{id}/clone` (T-71.2): the new roadmap plus what lost its anchor. */
export interface ClonedRoadmap extends CourseRoadmap {
  readonly unlinked: readonly UnlinkedItem[];
}

/** Most characters a roadmap name may have (`RoadmapEntity.NAME_MAX_LENGTH`). */
export const ROADMAP_NAME_MAX_LENGTH = 120;

/**
 * Backend error codes of the roadmap management (problem+json `type` suffix) that the screen
 * explains with its own message. Any other code falls back to a generic one.
 */
const KNOWN_ERRORS: Readonly<Record<string, string>> = {
  'roadmap.multiple-not-allowed': 'multipleNotAllowed',
  'roadmap.name-taken': 'nameTaken',
  'roadmap.name-required': 'nameRequired',
  'roadmap.primary-archive': 'primaryArchive',
  'roadmap.primary-unset': 'primaryUnset',
  'course.archived': 'courseArchived',
  'course.not-owner': 'notOwner',
  'roadmap.not-found-by-id': 'notFound',
  'roadmap.conflict': 'conflict',
  'roadmap.groups-required': 'groupsRequired',
  'roadmap.group-unknown': 'groupUnknown',
};

/** i18n key (under `courseRoadmaps.errors`) of the message for a backend error code. */
export function roadmapErrorKey(code: string): string {
  return `courseRoadmaps.errors.${KNOWN_ERRORS[code] ?? 'unknown'}`;
}

/**
 * The clone dialog reads some codes differently: the problem is in the target course, not in the
 * one the teacher is looking at.
 */
const CLONE_ERRORS: Readonly<Record<string, string>> = {
  'roadmap.multiple-not-allowed': 'multipleNotAllowed',
  'course.archived': 'courseArchived',
  'course.not-owner': 'notOwner',
};

/** i18n key of the message for a backend error code of the clone dialog. */
export function cloneErrorKey(code: string): string {
  const key = CLONE_ERRORS[code];
  return key ? `courseRoadmaps.clone.errors.${key}` : roadmapErrorKey(code);
}

/** Whether the error code says the field the teacher typed is wrong, so it shows at the field. */
export function isNameError(code: string): boolean {
  return code === 'roadmap.name-taken' || code === 'roadmap.name-required';
}
