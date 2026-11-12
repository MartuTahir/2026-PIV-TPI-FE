import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { EvidenceStudentService } from '../../../challenges/practical-challenges/evidence/data-access/evidence-student.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { StudentKeyPolicy, StudentKeysReport } from '../../data-access/student-key-policy.models';
import { StudentKeyPolicyService } from '../../data-access/student-key-policy.service';
import { StudentKeyPolicySectionComponent } from './student-key-policy-section.component';

const COHORT_ID = 'cohort-77';

function policy(overrides: Partial<StudentKeyPolicy> = {}): StudentKeyPolicy {
  return {
    courseId: COHORT_ID,
    configured: false,
    practiceMode: 'SYSTEM_ONLY',
    assessmentMode: 'SYSTEM_ONLY',
    models: [],
    availableModels: [
      { provider: 'openai', deploymentId: 'dep-gpt', modelId: 'gpt-x', displayName: 'GPT X' },
      { provider: 'gemini', deploymentId: 'dep-gem', modelId: 'gem-y', displayName: 'Gemini Y' },
    ],
    admittedProviders: ['openai', 'gemini'],
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
}

function report(overrides: Partial<StudentKeysReport> = {}): StudentKeysReport {
  return {
    courseId: COHORT_ID,
    practiceMode: 'STUDENT_THEN_SYSTEM',
    students: [],
    total: 0,
    withoutKey: 0,
    failing: 0,
    ...overrides,
  };
}

describe('StudentKeyPolicySectionComponent', () => {
  let fixture: ComponentFixture<StudentKeyPolicySectionComponent>;
  let host: HTMLElement;
  let service: {
    policy: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    studentKeys: ReturnType<typeof vi.fn>;
  };
  let roster: { roster: ReturnType<typeof vi.fn> };
  let allowed: boolean;

  function render(initial: Observable<StudentKeyPolicy>): void {
    service.policy.mockReturnValue(initial);
    fixture = TestBed.createComponent(StudentKeyPolicySectionComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      (candidate.textContent ?? '').includes(label),
    );
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  beforeEach(() => {
    allowed = true;
    service = { policy: vi.fn(), save: vi.fn(), reset: vi.fn(), studentKeys: vi.fn() };
    roster = { roster: vi.fn().mockReturnValue(of(new Map<string, string>())) };
    TestBed.configureTestingModule({
      imports: [StudentKeyPolicySectionComponent],
      providers: [
        provideSpanishI18n(),
        { provide: StudentKeyPolicyService, useValue: service },
        { provide: EvidenceStudentService, useValue: roster },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: COHORT_ID }) } },
        { provide: PermissionsService, useValue: { can: (): boolean => allowed } },
      ],
    });
  });

  it('reads the policy of the cohort id from the cohort context', () => {
    render(of(policy()));

    expect(service.policy).toHaveBeenCalledWith(COHORT_ID);
    expect(host.textContent).toContain('Siempre se usa la key de la plataforma');
  });

  it('preselects the recommended mode when a course without policy is enabled', () => {
    render(of(policy()));

    button('Habilitar keys de alumnos').click();
    fixture.detectChanges();

    const checked = host.querySelector<HTMLInputElement>('generic-radio-group input:checked');
    expect(checked?.value).toBe('STUDENT_THEN_SYSTEM');
  });

  it('saves with the cohort id, the mode and a deployment per provider', () => {
    service.save.mockReturnValue(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })));
    render(of(policy()));
    button('Habilitar keys de alumnos').click();
    fixture.detectChanges();

    button('Guardar política').click();
    fixture.detectChanges();

    expect(service.save).toHaveBeenCalledWith(COHORT_ID, {
      practiceMode: 'STUDENT_THEN_SYSTEM',
      models: [
        { provider: 'openai', deploymentId: 'dep-gpt' },
        { provider: 'gemini', deploymentId: 'dep-gem' },
      ],
    });
    expect(host.textContent).toContain('Guardamos la política de keys de los alumnos');
  });

  it('goes back to the platform key through the in-app confirmation', () => {
    service.reset.mockReturnValue(of(undefined));
    service.policy
      .mockReturnValueOnce(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })))
      .mockReturnValueOnce(of(policy()));
    fixture = TestBed.createComponent(StudentKeyPolicySectionComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    button('Volver a la key de la plataforma').click();
    fixture.detectChanges();
    expect(service.reset).not.toHaveBeenCalled();
    fixture.debugElement
      .query(element => element.name === 'generic-confirm-modal')
      .triggerEventHandler('confirmed', undefined);
    fixture.detectChanges();

    expect(service.reset).toHaveBeenCalledWith(COHORT_ID);
    expect(service.policy).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('El curso volvió a usar la key de la plataforma');
  });

  it('hides the whole section when llm-service answers 404', () => {
    render(throwError(() => new HttpErrorResponse({ status: 404 })));

    expect(host.querySelector('section')).toBeNull();
    expect(host.textContent?.trim()).toBe('');
  });

  it('does not ask for anything without the capability', () => {
    allowed = false;
    render(of(policy()));

    expect(service.policy).not.toHaveBeenCalled();
    expect(host.querySelector('section')).toBeNull();
  });

  it('shows each student with the key status and the totals of the backend', () => {
    roster.roster.mockReturnValue(
      of(
        new Map([
          ['s1', 'Ada Lovelace'],
          ['s2', 'Alan Turing'],
          ['s3', 'Grace Hopper'],
        ]),
      ),
    );
    service.studentKeys.mockReturnValue(
      of(
        report({
          students: [
            { studentId: 's1', status: 'CONFIGURED', providers: ['openai'] },
            { studentId: 's2', status: 'FAILING', providers: ['gemini'] },
            { studentId: 's3', status: 'MISSING', providers: [] },
          ],
          total: 3,
          withoutKey: 1,
          failing: 1,
        }),
      ),
    );

    render(of(policy({ configured: true, practiceMode: 'STUDENT_THEN_SYSTEM' })));

    const text = host.textContent ?? '';
    expect(service.studentKeys).toHaveBeenCalledWith(COHORT_ID, ['s1', 's2', 's3']);
    expect(text).toContain('Ada Lovelace');
    expect(text).toContain('Configurada');
    expect(text).toContain('Con fallas');
    expect(text).toContain('Sin key');
    const totals = Array.from(host.querySelectorAll('.totals li')).map(item =>
      item.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(totals).toEqual(['Alumnos: 3', 'Sin key: 1', 'Con fallas: 1']);
  });

  it('asks for the status in chunks and adds up the totals', () => {
    const ids = Array.from({ length: 230 }, (_, index) => `s${index}`);
    roster.roster.mockReturnValue(of(new Map(ids.map(id => [id, id]))));
    service.studentKeys.mockImplementation((_course: string, chunk: string[]) =>
      of(report({ total: chunk.length, withoutKey: chunk.length, failing: 0 })),
    );

    render(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })));

    const sizes = service.studentKeys.mock.calls.map(call => (call[1] as string[]).length);
    expect(sizes).toEqual([100, 100, 30]);
    const totals = Array.from(host.querySelectorAll('.totals li')).map(item =>
      item.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(totals).toEqual(['Alumnos: 230', 'Sin key: 230', 'Con fallas: 0']);
  });
});
