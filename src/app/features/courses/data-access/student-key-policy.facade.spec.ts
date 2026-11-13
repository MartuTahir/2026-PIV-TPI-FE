import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EvidenceStudentService } from '../../challenges/practical-challenges/evidence/data-access/evidence-student.service';
import { StudentKeyPolicyFacade } from './student-key-policy.facade';
import {
  StudentKeyPolicy,
  StudentKeyProviderImpact,
  StudentKeysReport,
} from './student-key-policy.models';
import { StudentKeyPolicyService } from './student-key-policy.service';

const COURSE_A = 'cohort-a';
const COURSE_B = 'cohort-b';

function policy(courseId: string, overrides: Partial<StudentKeyPolicy> = {}): StudentKeyPolicy {
  return {
    courseId,
    configured: true,
    practiceMode: 'STUDENT_THEN_SYSTEM',
    assessmentMode: 'SYSTEM_ONLY',
    models: [],
    availableModels: [
      {
        provider: 'openai',
        function: 'tutor',
        deploymentId: 'dep-t',
        modelId: 'm-t',
        displayName: 'T',
      },
    ],
    admittedProviders: ['openai'],
    updatedAt: null,
    updatedBy: null,
    effective: [],
    ...overrides,
  };
}

function report(courseId: string, studentId: string): StudentKeysReport {
  return {
    courseId,
    practiceMode: 'STUDENT_THEN_SYSTEM',
    students: [{ studentId, status: 'CONFIGURED', providers: ['openai'] }],
    total: 1,
    withoutKey: 0,
    failing: 0,
  };
}

describe('StudentKeyPolicyFacade', () => {
  let facade: StudentKeyPolicyFacade;
  let service: {
    policy: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    providerImpact: ReturnType<typeof vi.fn>;
    studentKeys: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    service = {
      policy: vi.fn(),
      save: vi.fn(),
      reset: vi.fn(),
      providerImpact: vi.fn(),
      studentKeys: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        StudentKeyPolicyFacade,
        { provide: StudentKeyPolicyService, useValue: service },
        {
          provide: EvidenceStudentService,
          useValue: { roster: vi.fn().mockReturnValue(of(new Map<string, string>())) },
        },
      ],
    });
    facade = TestBed.inject(StudentKeyPolicyFacade);
  });

  it('ignores a policy read that answers after the course changed', () => {
    const slowA = new Subject<StudentKeyPolicy>();
    service.policy.mockImplementation((courseId: string) =>
      courseId === COURSE_A ? slowA : of(policy(COURSE_B, { practiceMode: 'SYSTEM_ONLY' })),
    );

    facade.load(COURSE_A);
    facade.load(COURSE_B);
    slowA.next(policy(COURSE_A));

    expect(facade.policy()?.courseId).toBe(COURSE_B);
    expect(facade.mode()).toBe('SYSTEM_ONLY');
  });

  it('ignores a key status read that answers after a newer one', () => {
    const slowA = new Subject<StudentKeysReport>();
    service.policy.mockImplementation((courseId: string) => of(policy(courseId)));
    service.studentKeys.mockImplementation((courseId: string) =>
      courseId === COURSE_A ? slowA : of(report(COURSE_B, 'student-b')),
    );

    facade.load(COURSE_A);
    facade.load(COURSE_B);
    slowA.next(report(COURSE_A, 'student-a'));
    slowA.complete();

    expect(facade.rows().map(row => row.studentId)).toEqual(['student-b']);
    expect(facade.statusState()).toBe('ready');
  });

  it('keeps the saved policy when an older policy read answers later', () => {
    const slowRead = new Subject<StudentKeyPolicy>();
    service.policy.mockReturnValue(slowRead);
    service.studentKeys.mockReturnValue(of(report(COURSE_A, 'student-a')));
    service.save.mockReturnValue(of(policy(COURSE_A, { practiceMode: 'STUDENT_ONLY' })));
    facade.load(COURSE_A);
    slowRead.next(policy(COURSE_A, { practiceMode: 'SYSTEM_ONLY' }));

    // A second read is still in flight when the save answers.
    facade.load(COURSE_A);
    facade.setMode('STUDENT_ONLY');
    facade.selectModel('openai', 'tutor', 'dep-t');
    facade.save(COURSE_A);
    slowRead.next(policy(COURSE_A, { practiceMode: 'SYSTEM_ONLY' }));

    expect(facade.mode()).toBe('STUDENT_ONLY');
  });

  describe('removal impact', () => {
    const saved = policy(COURSE_A, {
      practiceMode: 'SYSTEM_ONLY',
      models: [{ provider: 'openai', function: 'tutor', deploymentId: 'dep-t', modelId: 'm-t' }],
    });
    const impact: StudentKeyProviderImpact = {
      courseId: COURSE_A,
      provider: 'openai',
      primaryCount: 3,
      backupCount: 0,
    };
    let slowImpact: Subject<StudentKeyProviderImpact>;

    beforeEach(() => {
      slowImpact = new Subject<StudentKeyProviderImpact>();
      service.policy.mockReturnValue(of(saved));
      service.providerImpact.mockReturnValue(slowImpact);
      facade.load(COURSE_A);
      facade.selectModel('openai', 'tutor', '');
      facade.save(COURSE_A);
    });

    it('asks the impact before removing a saved provider', () => {
      expect(facade.busy()).toBe('impact');
      slowImpact.next(impact);
      slowImpact.complete();

      expect(facade.pendingRemoval()).toEqual([impact]);
      expect(facade.busy()).toBeNull();
    });

    it('does not reopen the confirmation when the impact answers after a cancel', () => {
      facade.cancelRemoval();
      slowImpact.next(impact);
      slowImpact.complete();

      expect(facade.pendingRemoval()).toBeNull();
      expect(facade.busy()).toBeNull();
    });

    it('drops the impact when another course is loaded', () => {
      facade.load(COURSE_B);
      slowImpact.next(impact);
      slowImpact.complete();

      expect(facade.pendingRemoval()).toBeNull();
      expect(facade.busy()).toBeNull();
    });
  });
});
