import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { EvidenceStudentService } from '../../../challenges/practical-challenges/evidence/data-access/evidence-student.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  StudentKeyAvailableModel,
  StudentKeyFunction,
  StudentKeyPolicy,
  StudentKeysReport,
} from '../../data-access/student-key-policy.models';
import { StudentKeyPolicyService } from '../../data-access/student-key-policy.service';
import { StudentKeyPolicySectionComponent } from './student-key-policy-section.component';

const COHORT_ID = 'cohort-77';

function model(
  provider: string,
  fn: StudentKeyFunction,
  deploymentId: string,
  displayName: string,
  overrides: Partial<StudentKeyAvailableModel> = {},
): StudentKeyAvailableModel {
  return {
    provider,
    function: fn,
    deploymentId,
    modelId: `m-${deploymentId}`,
    displayName,
    providerLabel: provider === 'gemini' ? 'Google Gemini' : 'OpenAI',
    retentionClass: 'FORCED_NO_STORE',
    acceptedForAssistedLevels: false,
    assistedAllowed: true,
    ...overrides,
  };
}

function policy(overrides: Partial<StudentKeyPolicy> = {}): StudentKeyPolicy {
  return {
    courseId: COHORT_ID,
    configured: false,
    practiceMode: 'SYSTEM_ONLY',
    assessmentMode: 'SYSTEM_ONLY',
    models: [],
    availableModels: [
      model('openai', 'tutor', 'dep-gpt-t', 'GPT Tutor'),
      model('openai', 'code_agent', 'dep-gpt-c', 'GPT Code'),
      model('gemini', 'tutor', 'dep-gem-t', 'Gemini Tutor'),
      model('gemini', 'code_agent', 'dep-gem-c', 'Gemini Code'),
    ],
    admittedProviders: ['openai', 'gemini'],
    updatedAt: null,
    updatedBy: null,
    effective: [
      { assistance: 'SOCRATIC_TUTOR', function: 'tutor', available: true, reason: null },
      { assistance: 'ASSISTED', function: 'code_agent', available: true, reason: null },
      { assistance: 'AGENT', function: 'code_agent', available: true, reason: null },
    ],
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
    providerImpact: ReturnType<typeof vi.fn>;
    studentKeys: ReturnType<typeof vi.fn>;
  };
  let roster: { roster: ReturnType<typeof vi.fn> };
  let allowed: boolean;
  let canViewAdminModels: boolean;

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
    canViewAdminModels = true;
    service = {
      policy: vi.fn(),
      save: vi.fn(),
      reset: vi.fn(),
      providerImpact: vi.fn(),
      studentKeys: vi.fn(),
    };
    roster = { roster: vi.fn().mockReturnValue(of(new Map<string, string>())) };
    TestBed.configureTestingModule({
      imports: [StudentKeyPolicySectionComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: StudentKeyPolicyService, useValue: service },
        { provide: EvidenceStudentService, useValue: roster },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: COHORT_ID }) } },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'viewAiModels' ? canViewAdminModels : allowed,
          },
        },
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

  it('saves with the cohort id, the mode and a deployment per provider and function', () => {
    service.save.mockReturnValue(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })));
    render(of(policy()));
    button('Habilitar keys de alumnos').click();
    fixture.detectChanges();

    button('Guardar política').click();
    fixture.detectChanges();

    expect(service.save).toHaveBeenCalledWith(COHORT_ID, {
      practiceMode: 'STUDENT_THEN_SYSTEM',
      models: [
        { provider: 'openai', function: 'tutor', deploymentId: 'dep-gpt-t' },
        { provider: 'openai', function: 'code_agent', deploymentId: 'dep-gpt-c' },
        { provider: 'gemini', function: 'tutor', deploymentId: 'dep-gem-t' },
        { provider: 'gemini', function: 'code_agent', deploymentId: 'dep-gem-c' },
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

  it('explains that the policy is not available when llm-service answers 404', () => {
    render(throwError(() => new HttpErrorResponse({ status: 404 })));

    expect(host.textContent).toContain(
      'La política de keys de alumnos no está disponible para este curso',
    );
    expect(host.querySelector('form')).toBeNull();
  });

  describe('why saving is blocked', () => {
    const noModels = (
      mode: StudentKeyPolicy['practiceMode'] = 'STUDENT_THEN_SYSTEM',
    ): StudentKeyPolicy =>
      policy({ configured: true, practiceMode: mode, availableModels: [], models: [] });

    it('tells the admin has not enabled models and links to the admin screen when allowed', () => {
      render(of(noModels()));

      expect(host.textContent).toContain('Todavía no hay modelos habilitados para keys de alumnos');
      expect(host.textContent).toContain('Admin → IA → Modelos LLM → Modelos BYOK');
      expect(host.querySelector('.save-block')?.textContent).toContain(
        'el administrador no habilitó modelos',
      );
      expect(button('Guardar política').disabled).toBe(true);
      expect(host.querySelector('a[href="/admin/llm/models"]')).not.toBeNull();
    });

    it('does not link to the admin screen without the viewAiModels capability', () => {
      canViewAdminModels = false;
      render(of(noModels()));

      expect(host.querySelector('.no-models')).not.toBeNull();
      expect(host.querySelector('a[href="/admin/llm/models"]')).toBeNull();
    });

    it('stays informative, and saveable, when the course only uses the platform key', () => {
      render(of(noModels('SYSTEM_ONLY')));

      expect(host.querySelector('.no-models')).not.toBeNull();
      expect(host.querySelector('.save-block')).toBeNull();
      expect(button('Guardar política').disabled).toBe(false);
    });

    it('asks to pick a model when there are models but none is picked', () => {
      render(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY', models: [] })));
      const selects = host.querySelectorAll('select');
      selects.forEach(select => {
        select.value = '';
        select.dispatchEvent(new Event('change'));
      });
      fixture.detectChanges();

      expect(host.querySelector('.no-models')).toBeNull();
      expect(host.querySelector('.save-block')?.textContent).toContain('Elegí al menos un modelo');
      expect(button('Guardar política').disabled).toBe(true);
    });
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
    expect(service.studentKeys).toHaveBeenCalledWith(COHORT_ID);
    expect(text).toContain('Ada Lovelace');
    expect(text).toContain('Configurada');
    expect(text).toContain('Con fallas');
    expect(text).toContain('Sin key');
    const totals = Array.from(host.querySelectorAll('.totals li')).map(item =>
      item.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(totals).toEqual(['Alumnos: 3', 'Sin key: 1', 'Con fallas: 1']);
  });

  describe('models, effective state and failures', () => {
    const savedModels = (valid: boolean): StudentKeyPolicy['models'] => [
      { provider: 'openai', function: 'tutor', deploymentId: 'dep-old', modelId: 'old', valid },
      {
        provider: 'openai',
        function: 'code_agent',
        deploymentId: 'dep-gpt-c',
        modelId: 'm-dep-gpt-c',
        valid: true,
      },
    ];

    function selectIn(scope: Element | null, label: string): HTMLSelectElement {
      const field = Array.from((scope ?? host).querySelectorAll('generic-select')).find(candidate =>
        (candidate.textContent ?? '').includes(label),
      );
      const select = field?.querySelector('select');
      if (!select) throw new Error(`No select "${label}"`);
      return select;
    }

    function provider(name: string): Element | null {
      return (
        Array.from(host.querySelectorAll('.provider')).find(element =>
          (element.textContent ?? '').includes(name),
        ) ?? null
      );
    }

    function choose(select: HTMLSelectElement, value: string): void {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    function modal(index: number): { triggerEventHandler: (name: string, event: unknown) => void } {
      return fixture.debugElement.queryAll(element => element.name === 'generic-confirm-modal')[
        index
      ];
    }

    it('offers two selectors per provider, each with the models of its function', () => {
      render(of(policy()));

      const openai = provider('OpenAI');
      const tutor = Array.from(selectIn(openai, 'Modelo del tutor socrático').options).map(
        option => option.text,
      );
      const code = Array.from(selectIn(openai, 'Modelo de Ask y Agent').options).map(
        option => option.text,
      );
      expect(tutor).toContain('GPT Tutor');
      expect(tutor).not.toContain('GPT Code');
      expect(code).toContain('GPT Code');
      expect(host.querySelectorAll('generic-select').length).toBe(4);
    });

    it('always shows the effective state with the reason of an unavailable level', () => {
      render(
        of(
          policy({
            effective: [
              {
                assistance: 'SOCRATIC_TUTOR',
                function: 'tutor',
                available: false,
                reason: 'MODERATOR_UNAVAILABLE',
              },
              {
                assistance: 'ASSISTED',
                function: 'code_agent',
                available: false,
                reason: 'FUNCTION_DISABLED',
              },
              {
                assistance: 'AGENT',
                function: 'code_agent',
                available: false,
                reason: 'NO_MODEL_ASSIGNED',
              },
            ],
          }),
        ),
      );

      const text = host.querySelector('.effective')?.textContent ?? '';
      expect(text).toContain('El moderador no responde');
      expect(text).toContain('La función está apagada');
      expect(text).toContain('Falta fijar un modelo');
      expect(text).toContain('la key del alumno no se usa en ese nivel');
    });

    it('blocks saving a pinned model that is no longer valid until another is picked', () => {
      render(
        of(
          policy({
            configured: true,
            practiceMode: 'STUDENT_THEN_SYSTEM',
            models: savedModels(false),
          }),
        ),
      );

      expect(host.textContent).toContain('Este modelo ya no está disponible');
      expect(button('Guardar política').disabled).toBe(true);

      choose(selectIn(provider('OpenAI'), 'Modelo del tutor socrático'), 'dep-gpt-t');

      expect(button('Guardar política').disabled).toBe(false);
    });

    it('asks how many students keep a removed provider and saves only after confirming', () => {
      service.providerImpact.mockReturnValue(
        of({ courseId: COHORT_ID, provider: 'gemini', primaryCount: 4, backupCount: 2 }),
      );
      service.save.mockReturnValue(of(policy({ configured: true })));
      render(
        of(
          policy({
            configured: true,
            practiceMode: 'STUDENT_THEN_SYSTEM',
            models: [
              {
                provider: 'openai',
                function: 'code_agent',
                deploymentId: 'dep-gpt-c',
                modelId: 'x',
                valid: true,
              },
              {
                provider: 'gemini',
                function: 'code_agent',
                deploymentId: 'dep-gem-c',
                modelId: 'y',
                valid: true,
              },
            ],
          }),
        ),
      );

      choose(selectIn(provider('Google Gemini'), 'Modelo de Ask y Agent'), '');
      button('Guardar política').click();
      fixture.detectChanges();

      expect(service.providerImpact).toHaveBeenCalledWith(COHORT_ID, 'gemini');
      expect(service.save).not.toHaveBeenCalled();
      expect(host.textContent).toContain('4 como key principal y 2 como respaldo');

      modal(1).triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(service.save).toHaveBeenCalledTimes(1);
    });

    it('lists the students without a name with a translated fallback', () => {
      roster.roster.mockReturnValue(of(new Map([['s1', 'Ada Lovelace']])));
      service.studentKeys.mockReturnValue(
        of(
          report({
            students: [
              { studentId: 's1', status: 'CONFIGURED', providers: ['openai'] },
              { studentId: 's2', status: 'MISSING', providers: [] },
            ],
            total: 2,
            withoutKey: 1,
          }),
        ),
      );

      render(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })));

      expect(host.textContent).toContain('Ada Lovelace');
      expect(host.textContent).toContain('Alumno sin nombre');
    });

    it.each([
      [404, undefined, 'No encontramos la política de este curso o ya no tenés acceso'],
      [422, undefined, 'Hay datos de la política que el servidor no acepta'],
      [
        422,
        [{ code: 'BYOK_MODEL_NOT_ENABLED' }],
        'Uno de los modelos elegidos ya no está habilitado por el administrador',
      ],
    ])('tells a %s on save with its own message', (status, errors, text) => {
      service.save.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status, error: { errors } })),
      );
      render(of(policy()));
      button('Habilitar keys de alumnos').click();
      fixture.detectChanges();

      button('Guardar política').click();
      fixture.detectChanges();

      expect(host.textContent).toContain(text);
    });

    it('tells a 404 on reset with its own message', () => {
      service.reset.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      render(of(policy({ configured: true, practiceMode: 'STUDENT_ONLY' })));

      button('Volver a la key de la plataforma').click();
      fixture.detectChanges();
      modal(0).triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(host.textContent).toContain('No encontramos la política de este curso, tal vez');
    });
  });

  describe('dynamic providers and retention', () => {
    const groq = (
      fn: StudentKeyFunction,
      id: string,
      name: string,
      extra = {},
    ): StudentKeyAvailableModel =>
      model('api-groq-com', fn, id, name, {
        providerLabel: 'Groq',
        retentionClass: 'UNKNOWN',
        assistedAllowed: false,
        ...extra,
      });

    function groqPolicy(overrides: Partial<StudentKeyPolicy> = {}): StudentKeyPolicy {
      return policy({
        configured: true,
        practiceMode: 'STUDENT_THEN_SYSTEM',
        admittedProviders: ['openai', 'api-groq-com'],
        availableModels: [
          model('openai', 'tutor', 'dep-gpt-t', 'GPT Tutor'),
          groq('tutor', 'dep-groq-t', 'llama tutor'),
          groq('code_agent', 'dep-groq-c', 'llama code'),
        ],
        ...overrides,
      });
    }

    function pick(label: string, providerName: string, value: string): void {
      const scope = Array.from(host.querySelectorAll('.provider')).find(element =>
        (element.textContent ?? '').includes(providerName),
      );
      const field = Array.from(scope?.querySelectorAll('generic-select') ?? []).find(candidate =>
        (candidate.textContent ?? '').includes(label),
      );
      const select = field?.querySelector('select');
      if (!select) throw new Error();
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    it('names a provider that is not openai or gemini with the label of the backend', () => {
      render(of(groqPolicy()));

      const names = Array.from(host.querySelectorAll('.provider-name')).map(item =>
        (item.textContent ?? '').trim(),
      );
      expect(names).toEqual(['OpenAI', 'Groq']);
      expect(host.textContent).toContain('No se sabe cómo el proveedor retiene lo que recibe.');
    });

    it('falls back to the id when no model names the provider', () => {
      render(of(groqPolicy({ availableModels: [], admittedProviders: ['api-mistral-ai'] })));

      expect(host.querySelector('.provider-name')?.textContent?.trim()).toBe('api-mistral-ai');
    });

    it('warns when the picked Ask/Agent model is only for the Socratic tutor with a student key', () => {
      render(of(groqPolicy()));
      expect(host.querySelector('.assisted-blocked')).toBeNull();

      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      const warning = host.querySelector('.assisted-blocked');
      expect(warning?.textContent).toContain(
        'solo se usa con la key del alumno en el tutor socrático',
      );
    });

    it('does not warn for the tutor model nor for an accepted Ask/Agent model', () => {
      render(
        of(
          groqPolicy({
            availableModels: [
              groq('tutor', 'dep-groq-t', 'llama tutor'),
              groq('code_agent', 'dep-groq-c', 'llama code', { assistedAllowed: true }),
            ],
          }),
        ),
      );

      pick('Modelo del tutor socrático', 'Groq', 'dep-groq-t');
      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      expect(host.querySelector('.assisted-blocked')).toBeNull();
    });

    it('keeps saving a model that is limited to the tutor (it is not rejected)', () => {
      service.save.mockReturnValue(of(groqPolicy()));
      render(of(groqPolicy()));
      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      button('Guardar política').click();

      expect(service.save).toHaveBeenCalledWith(COHORT_ID, {
        practiceMode: 'STUDENT_THEN_SYSTEM',
        models: [{ provider: 'api-groq-com', function: 'code_agent', deploymentId: 'dep-groq-c' }],
      });
    });

    it('says a level does not use the student key and why, even when the function answers', () => {
      render(
        of(
          groqPolicy({
            effective: [
              { assistance: 'SOCRATIC_TUTOR', function: 'tutor', available: true, reason: null },
              {
                assistance: 'AGENT',
                function: 'code_agent',
                available: true,
                reason: 'FUNCTION_TEACHER_KEY_ONLY',
                byokApplicable: false,
              },
            ],
          }),
        ),
      );

      const text = host.querySelector('.effective')?.textContent ?? '';
      expect(text).toContain('La key del alumno no se usa en este nivel.');
      expect(text).toContain('solo usa la key del docente');
      expect(host.querySelector('.effective generic-callout')?.textContent).toContain(
        'la key del alumno no se usa en ese nivel',
      );
    });
  });

  describe('dynamic providers and retention', () => {
    const groq = (
      fn: StudentKeyFunction,
      id: string,
      name: string,
      extra: Partial<StudentKeyAvailableModel> = {},
    ): StudentKeyAvailableModel =>
      model('api-groq-com', fn, id, name, {
        providerLabel: 'Groq',
        retentionClass: 'UNKNOWN',
        assistedAllowed: false,
        ...extra,
      });

    function groqPolicy(overrides: Partial<StudentKeyPolicy> = {}): StudentKeyPolicy {
      return policy({
        configured: true,
        practiceMode: 'STUDENT_THEN_SYSTEM',
        admittedProviders: ['openai', 'api-groq-com'],
        availableModels: [
          model('openai', 'tutor', 'dep-gpt-t', 'GPT Tutor'),
          groq('tutor', 'dep-groq-t', 'llama tutor'),
          groq('code_agent', 'dep-groq-c', 'llama code'),
        ],
        ...overrides,
      });
    }

    function pick(label: string, providerName: string, value: string): void {
      const scope = Array.from(host.querySelectorAll('.provider')).find(element =>
        (element.textContent ?? '').includes(providerName),
      );
      const field = Array.from(scope?.querySelectorAll('generic-select') ?? []).find(candidate =>
        (candidate.textContent ?? '').includes(label),
      );
      const select = field?.querySelector('select');
      if (!select) throw new Error(`No select ${label}`);
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    it('names a provider that is not openai or gemini with the label of the backend', () => {
      render(of(groqPolicy()));

      const names = Array.from(host.querySelectorAll('.provider-name')).map(item =>
        (item.textContent ?? '').trim(),
      );
      expect(names).toEqual(['OpenAI', 'Groq']);
      expect(host.textContent).toContain('No se sabe cómo el proveedor retiene lo que recibe.');
    });

    it('falls back to the id when no model names the provider', () => {
      render(of(groqPolicy({ availableModels: [], admittedProviders: ['api-mistral-ai'] })));

      expect(host.querySelector('.provider-name')?.textContent?.trim()).toBe('api-mistral-ai');
    });

    it('warns when the picked Ask/Agent model is only for the Socratic tutor with a student key', () => {
      render(of(groqPolicy()));
      expect(host.querySelector('.assisted-blocked')).toBeNull();

      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      expect(host.querySelector('.assisted-blocked')?.textContent).toContain(
        'solo se usa con la key del alumno en el tutor socrático',
      );
    });

    it('does not warn for the tutor model nor for an accepted Ask/Agent model', () => {
      render(
        of(
          groqPolicy({
            availableModels: [
              groq('tutor', 'dep-groq-t', 'llama tutor'),
              groq('code_agent', 'dep-groq-c', 'llama code', { assistedAllowed: true }),
            ],
          }),
        ),
      );

      pick('Modelo del tutor socrático', 'Groq', 'dep-groq-t');
      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      expect(host.querySelector('.assisted-blocked')).toBeNull();
    });

    it('still saves a model limited to the tutor: it is warned, not rejected', () => {
      service.save.mockReturnValue(of(groqPolicy()));
      render(of(groqPolicy()));
      pick('Modelo de Ask y Agent', 'Groq', 'dep-groq-c');

      button('Guardar política').click();

      expect(service.save).toHaveBeenCalledWith(COHORT_ID, {
        practiceMode: 'STUDENT_THEN_SYSTEM',
        models: [{ provider: 'api-groq-com', function: 'code_agent', deploymentId: 'dep-groq-c' }],
      });
    });

    it('says a level does not use the student key and why, even when the function answers', () => {
      render(
        of(
          groqPolicy({
            effective: [
              { assistance: 'SOCRATIC_TUTOR', function: 'tutor', available: true, reason: null },
              {
                assistance: 'AGENT',
                function: 'code_agent',
                available: true,
                reason: 'FUNCTION_TEACHER_KEY_ONLY',
                byokApplicable: false,
              },
            ],
          }),
        ),
      );

      const text = host.querySelector('.effective')?.textContent ?? '';
      expect(text).toContain('La key del alumno no se usa en este nivel.');
      expect(text).toContain('solo usa la key del docente');
    });
  });
});
