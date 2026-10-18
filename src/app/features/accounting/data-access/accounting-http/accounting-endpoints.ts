/**
 * Paths of the Accounting microservice, relative to `environment.apiUrl`
 * (`HttpGenericService` prepends it). The gateway exposes the service as
 * `/api/accounting/**`, without a version segment.
 *
 * Every endpoint is scoped to one course: accounts are per student and course. All are GETs
 * but the equipment selection, a PUT.
 * `/me` endpoints take the student from the gateway identity (`X-User-Id`).
 */
const accounts = (courseId: string): string =>
  `/accounting/courses/${encodeURIComponent(courseId)}/accounts`;

const student = (courseId: string, studentId: string): string =>
  `${accounts(courseId)}/${encodeURIComponent(studentId)}`;

export const ACCOUNTING_ENDPOINTS = {
  /** STUDENT: own balance and lives. */
  myAccount: (courseId: string): string => `${accounts(courseId)}/me`,
  /** STUDENT: own item instances, in any state. */
  myItems: (courseId: string): string => `${accounts(courseId)}/me/items`,
  /** STUDENT: own coins movements, paged. */
  myCoinsMovements: (courseId: string): string => `${accounts(courseId)}/me/coins-movements`,
  /** STUDENT: own lives movements, paged. */
  myLivesMovements: (courseId: string): string => `${accounts(courseId)}/me/lives-movements`,
  /** STUDENT (PUT): replaces the whole set of own equipped item instances. */
  myEquippedItems: (courseId: string): string => `${accounts(courseId)}/me/items/equipped`,
  /** STUDENT: own coins reserved by Market orders still in progress (PENDING holds). */
  myCoinHolds: (courseId: string): string => `${accounts(courseId)}/me/coin-holds`,

  /** ADMIN, PROFESSOR: balance and lives of a student. */
  studentAccount: (courseId: string, studentId: string): string => student(courseId, studentId),
  /** ADMIN: item instances of a student. */
  studentItems: (courseId: string, studentId: string): string =>
    `${student(courseId, studentId)}/items`,
  /** ADMIN: item history of a student, paged. */
  studentItemsHistory: (courseId: string, studentId: string): string =>
    `${student(courseId, studentId)}/items-history`,
  /** ADMIN, STUDENT (own only): lives and items as Roadmap reads them. */
  studentEquipSummary: (courseId: string, studentId: string): string =>
    `${student(courseId, studentId)}/equip-summary`,
  /** ADMIN: coins movements of a student, paged. */
  studentCoinsMovements: (courseId: string, studentId: string): string =>
    `${student(courseId, studentId)}/coins-movements`,
  /** ADMIN: lives movements of a student, paged. */
  studentLivesMovements: (courseId: string, studentId: string): string =>
    `${student(courseId, studentId)}/lives-movements`,
} as const;
