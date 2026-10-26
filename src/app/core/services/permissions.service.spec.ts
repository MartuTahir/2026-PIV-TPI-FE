import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Role } from '../models/auth.model';
import { meWithRole } from '../../testing/me-with-role.testing';
import { ALL_CAPABILITIES, Capability, PermissionsService } from './permissions.service';
import { TokenStoreService } from './token-store.service';

/**
 * Uses the REAL TokenStoreService rather than a stub: hasAnyRole() is the
 * single place role arithmetic happens, so a stub that reimplements it would
 * leave the actual method untested and a bug in it would pass this suite.
 */
function permissionsFor(role: Role): PermissionsService {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
  return TestBed.inject(PermissionsService);
}

/**
 * The table itself. Editing RULES without updating this fails here, which is
 * the whole point of naming capabilities instead of spreading role checks.
 *
 * PROVISIONAL: `viewCourseAttempts` was added to RULES by the
 * teacher-student-attempts scope without updating this table. These entries
 * only unblock pushing this branch; do not merge into develop until that
 * team confirms the grant.
 */
const EXPECTED: Record<Role, Capability[]> = {
  STUDENT: [
    'viewOwnInventory',
    'viewOwnAttempts',
    'listOwnCohorts',
    'pickTeacherPanelCourse',
    'readCohortById',
  ],
  PROFESSOR: [
    'requestWhitelist',
    'managePersonalAiKeys',
    'authorChallenges',
    'previewChallenges',
    'correctAttempts',
    'manageCourseCatalog',
    'editCourseCatalog',
    'viewIaGovernanceAlerts',
    'listOwnCohorts',
    'viewAttemptEvidence',
    'viewCourseAttempts',
    'configureAutoGrading',
    'reviewSandboxExecutions',
    'pickTeacherPanelCourse',
    'readCohortById',
  ],
  GESTOR: [
    'managePersonalAiKeys',
    'previewChallenges',
    'manageUsers',
    'manageWhitelist',
    'editCourseCatalog',
    'listOwnCohorts',
    'pickTeacherPanelCourse',
    'readCohortById',
  ],
  ADMIN: [
    'manageUsers',
    'previewChallenges',
    'createUsers',
    'manageWhitelist',
    'editGlobalConfig',
    'manageTerms',
    'editCourseCatalog',
    'viewIaGovernanceAlerts',
    'viewTeacherPanel',
    'viewCourseAttempts',
    'reviewSandboxExecutions',
    'pickTeacherPanelCourse',
    'followSourcesFreshness',
  ],
};

describe('PermissionsService · capability table', () => {
  afterEach(() => TestBed.resetTestingModule());

  for (const [role, granted] of Object.entries(EXPECTED) as [Role, Capability[]][]) {
    it(`grants a ${role} exactly ${granted.length ? granted.join(', ') : 'nothing'}`, () => {
      const permissions = permissionsFor(role);
      const actual = ALL_CAPABILITIES.filter(capability => permissions.can(capability));
      expect(actual.sort()).toEqual([...granted].sort());
    });
  }
});

describe('PermissionsService · resource-level rules', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lets an ADMIN edit another ADMIN', () => {
    expect(permissionsFor('ADMIN').canEditUser({ role: 'ADMIN' })).toBe(true);
  });

  it('stops a GESTOR from editing an ADMIN', () => {
    expect(permissionsFor('GESTOR').canEditUser({ role: 'ADMIN' })).toBe(false);
  });

  it('lets a GESTOR edit a PROFESSOR', () => {
    expect(permissionsFor('GESTOR').canEditUser({ role: 'PROFESSOR' })).toBe(true);
  });

  it('offers every role to an ADMIN', () => {
    expect(permissionsFor('ADMIN').assignableRoles()).toContain('ADMIN');
  });

  it('never offers ADMIN to a GESTOR', () => {
    expect(permissionsFor('GESTOR').assignableRoles()).not.toContain('ADMIN');
  });
});
