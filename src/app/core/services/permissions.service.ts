import { Injectable, inject } from '@angular/core';
import { Role } from '../models/auth.model';
import { TokenStoreService } from './token-store.service';

/**
 * The whole authorization policy of the UI, in one table.
 *
 * Capabilities are named after what a person may DO, never after who they
 * ARE: `manageUsers` survives a new role being added to the platform,
 * `isAdmin() || isGestor()` scattered across templates does not. Route guards
 * and templates read the same capability name, so a rule cannot drift between
 * the route that is reachable and the link that offers it.
 *
 * Hiding a control is UX, not authorization — same caveat as gates.guard.ts.
 * Anyone can unhide a button from the devtools; the backend is what enforces
 * this on every request.
 */
const RULES = {
  requestWhitelist: ['PROFESSOR'],
  /**
   * "Mis keys de IA": the personal API keys of a teacher (llm-service `/me/provider-credentials`
   * answers a teacher role or GESTOR, never an ADMIN).
   */
  managePersonalAiKeys: ['PROFESSOR', 'GESTOR'],
  /**
   * Authoring and its catalogue: only PROFESSOR. The Motor shell also allows GESTOR and ADMIN, but
   * the theoretical and practical payload services reject them, so the flow could not finish.
   */
  authorChallenges: ['PROFESSOR'],
  /** Read-only challenge preview: the Motor preview endpoint accepts teaching and management. */
  previewChallenges: ['PROFESSOR', 'GESTOR', 'ADMIN'],
  /** Correcting attempts stays with the professor even when staff may author challenges. */
  correctAttempts: ['PROFESSOR'],
  manageCourseCatalog: ['PROFESSOR'],
  editCourseCatalog: ['PROFESSOR', 'GESTOR', 'ADMIN'],
  manageUsers: ['ADMIN', 'GESTOR'],
  createUsers: ['ADMIN'],
  manageWhitelist: ['ADMIN', 'GESTOR'],
  editGlobalConfig: ['ADMIN'],
  /** Publishing/scheduling terms-of-service versions; GESTOR has no access at all (DEC-T07). */
  manageTerms: ['ADMIN'],
  /** The AI-governance console: the course professor and ADMIN both receive its alerts. */
  viewIaGovernanceAlerts: ['PROFESSOR', 'ADMIN'],
  /** The teacher panel of a course. ADMIN only until T02 membership lets a PROFESSOR in (C3). */
  viewTeacherPanel: ['ADMIN'],
  /** The own item inventory of a course (Accounting `/me/items` answers STUDENT only). */
  viewOwnInventory: ['STUDENT'],
  /** Own attempt history, matching the engine's student-only endpoint. */
  viewOwnAttempts: ['STUDENT'],
  /**
   * Evidence review of an attempt: summary, timeline and flags (CON-200, DSH-001).
   *
   * Only PROFESSOR: it matches the backend gate exactly, since
   * `EvidenceReadController` is annotated `hasRole('PROFESSOR')`. GESTOR and
   * ADMIN are specified readers in `EvidenceAccessPolicy` but the controller
   * does not honour them yet; add them here once it does.
   */
  viewAttemptEvidence: ['PROFESSOR'],
  /**
   * Automatic grading step configuration of a practical challenge (HU-8.1-T7).
   *
   * Only PROFESSOR: matches the Sandbox teacher gate (`app.security.roles.teacher`,
   * default PROFESSOR) of `GET /api/sandbox/grading/profiles` exactly. ADMIN is
   * not included because the Sandbox endpoint answers 403 to an ADMIN (O1).
   */
  configureAutoGrading: ['PROFESSOR'],
  /**
   * The teacher view of the Sandbox executions (tpi-sandbox#576): the listing (#575) and the
   * regrade (`POST /admin/executions/{id}/regrade`) answer a teacher or an admin. The statistics
   * summary on the same screen uses the grading endpoints of the teacher gate; its 403 is shown
   * inside the summary, not as a page error.
   */
  reviewSandboxExecutions: ['PROFESSOR', 'ADMIN'],
  /** The own cohorts (T02 `GET /course/course-cohorts/me` answers 403 to an ADMIN, tpi-course#75). */
  listOwnCohorts: ['GESTOR', 'PROFESSOR', 'STUDENT'],
  /** Attempts by student per course/challenge: visible only to professors and admins. */
  viewCourseAttempts: ['PROFESSOR', 'ADMIN'],
  /**
   * The course of the teacher panel picked from a list: T02 `/course-cohorts/me` answers these
   * roles, and lists every non-deleted cohort to an ADMIN (`listCohortsForAdmin`).
   */
  pickTeacherPanelCourse: ['GESTOR', 'PROFESSOR', 'STUDENT', 'ADMIN'],
  /**
   * One cohort read by its id (T02 `GET /course-cohorts/{id}` answers 403 to an ADMIN; add the
   * role once tpi-course#139 lets it in).
   */
  readCohortById: ['GESTOR', 'PROFESSOR', 'STUDENT'],
  /**
   * The light read of the freshness of every source (T12 `GET /reports/health/freshness`). The
   * backend serves it to ADMIN only (`hasRole('ADMIN')`): any other role would collect a 403.
   */
  followSourcesFreshness: ['ADMIN'],
} satisfies Record<string, Role[]>;

export type Capability = keyof typeof RULES;

/** Derived, never hand-written: a new rule is covered by the specs for free. */
export const ALL_CAPABILITIES = Object.keys(RULES) as Capability[];

const ASSIGNABLE_ROLES: Role[] = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];

@Injectable({ providedIn: 'root' })
export class PermissionsService {
  private readonly tokenStore = inject(TokenStoreService);

  /** Reads the roles signal, so calling this from a template stays reactive. */
  can(capability: Capability): boolean {
    return this.tokenStore.hasAnyRole(RULES[capability]);
  }

  /**
   * Resource-level, so it cannot be a plain capability: a GESTOR administers
   * everyone EXCEPT an ADMIN, and only another ADMIN touches an ADMIN.
   */
  canEditUser(target: { role: Role }): boolean {
    return this.tokenStore.isAdmin() || target.role !== 'ADMIN';
  }

  /** Same rule, applied to the options offered rather than to a row. */
  assignableRoles(): Role[] {
    return this.tokenStore.isAdmin()
      ? [...ASSIGNABLE_ROLES]
      : ASSIGNABLE_ROLES.filter(r => r !== 'ADMIN');
  }
}
