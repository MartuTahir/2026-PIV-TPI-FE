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

  describe('why saving is blocked', () => {
    function load(overrides: Partial<StudentKeyPolicy>): void {
      service.policy.mockReturnValue(of(policy(COURSE_A, overrides)));
      service.studentKeys.mockReturnValue(of(report(COURSE_A, 's1')));
      facade.load(COURSE_A);
    }

    it('says the admin enabled no model when none is on offer and a student mode is chosen', () => {
      load({ availableModels: [], models: [] });

      expect(facade.noModelsAvailable()).toBe(true);
      expect(facade.saveBlock()).toBe('noModels');
      expect(facade.canSave()).toBe(false);
    });

    it('asks to pick a model when some are on offer but none is picked', () => {
      load({ models: [] });

      expect(facade.saveBlock()).toBe('pickModel');
      expect(facade.canSave()).toBe(false);
    });

    it('does not block a platform-key-only policy even without models', () => {
      load({ availableModels: [], models: [], practiceMode: 'SYSTEM_ONLY' });

      expect(facade.saveBlock()).toBeNull();
      expect(facade.canSave()).toBe(true);
    });

    it('flags a picked model the admin no longer enables', () => {
      load({
        availableModels: [],
        models: [
          {
            provider: 'openai',
            function: 'tutor',
            deploymentId: 'dep-gone',
            modelId: 'gone',
            valid: false,
          },
        ],
      });

      expect(facade.saveBlock()).toBe('invalidModel');
      expect(facade.canSave()).toBe(false);
    });

    it('allows saving once a model is picked', () => {
      load({});
      facade.selectModel('openai', 'tutor', 'dep-t');

      expect(facade.saveBlock()).toBeNull();
      expect(facade.canSave()).toBe(true);
    });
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

  describe('dynamic providers', () => {
    function loadGroq(): void {
      service.policy.mockReturnValue(
        of(
          policy(COURSE_A, {
            admittedProviders: ['api-groq-com'],
            availableModels: [
              {
                provider: 'api-groq-com',
                function: 'tutor',
                deploymentId: 'dep-t',
                modelId: 'llama',
                displayName: 'llama',
                providerLabel: 'Groq',
                retentionClass: 'OWNER_VISIBLE_POSSIBLE',
                acceptedForAssistedLevels: false,
                assistedAllowed: false,
              },
              {
                provider: 'api-groq-com',
                function: 'code_agent',
                deploymentId: 'dep-c',
                modelId: 'llama',
                displayName: 'llama',
                providerLabel: 'Groq',
                retentionClass: 'NOT_VISIBLE_TO_OWNER',
                acceptedForAssistedLevels: false,
                assistedAllowed: false,
              },
            ],
          }),
        ),
      );
      service.studentKeys.mockReturnValue(of(report(COURSE_A, 's1')));
      facade.load(COURSE_A);
    }

    it('names a provider with the backend label and falls back to its id', () => {
      loadGroq();

      expect(facade.providerLabelOf('api-groq-com')).toBe('Groq');
      expect(facade.providerLabelOf('api-other-com')).toBe('api-other-com');
    });

    it('reads the least favorable retention among the models of a provider', () => {
      loadGroq();

      expect(facade.retentionOf('api-groq-com')).toBe('OWNER_VISIBLE_POSSIBLE');
      expect(facade.retentionOf('api-other-com')).toBeNull();
    });

    it('flags a picked Ask/Agent model that is not allowed for the assisted levels', () => {
      loadGroq();
      expect(facade.hasAssistedBlocked()).toBe(false);

      facade.selectModel('api-groq-com', 'tutor', 'dep-t');
      expect(facade.isAssistedBlocked('api-groq-com', 'tutor')).toBe(false);
      expect(facade.hasAssistedBlocked()).toBe(false);

      facade.selectModel('api-groq-com', 'code_agent', 'dep-c');
      expect(facade.isAssistedBlocked('api-groq-com', 'code_agent')).toBe(true);
      expect(facade.hasAssistedBlocked()).toBe(true);
    });

    it('does not block saving a model limited to the tutor', () => {
      loadGroq();
      facade.setMode('STUDENT_THEN_SYSTEM');
      facade.selectModel('api-groq-com', 'code_agent', 'dep-c');

      expect(facade.canSave()).toBe(true);
    });
  });
});
