import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../admin/slices/09-llm-providers/data-access/llm-providers.service';
import { PersonalKeyActivation } from '../../../admin/slices/10-llm-models/data-access/function-models.models';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortAiSettingsPageComponent } from './cohort-ai-settings-page.component';

describe('CohortAiSettingsPageComponent', () => {
  const list = (): FakeResource<readonly never[]> => fakeResource<readonly never[]>([]);
  const single = (): FakeResource<undefined> => fakeResource(undefined);
  let cohort: ReturnType<typeof signal<{ id: string } | null>>;
  let cardsResource: ReturnType<typeof vi.fn>;
  let activations: FakeResource<readonly PersonalKeyActivation[]>;
  let fixture: ComponentFixture<CohortAiSettingsPageComponent>;

  function render(role = 'PROFESSOR'): HTMLElement {
    cohort = signal<{ id: string } | null>(null);
    cardsResource = vi.fn(() => list());
    activations = fakeResource<readonly PersonalKeyActivation[]>([]);
    TestBed.configureTestingModule({
      imports: [CohortAiSettingsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortContextFacade, useValue: { cohort } },
        {
          provide: LlmProvidersService,
          useValue: {
            cardsResource,
            protocolsResource: list,
            statusResource: single,
            testExisting: vi.fn(),
            registerModel: vi.fn(),
          },
        },
        {
          provide: FunctionModelsService,
          useValue: {
            tutorResource: single,
            singleResource: single,
            chatModerationChainResource: single,
            activeEvaluatorResource: single,
            evaluatorCandidateResource: single,
            overridesResource: list,
            courseAssignmentsResource: list,
            courseDeploymentsResource: list,
            personalKeysResource: vi.fn(() => activations),
            courseAgentResource: vi.fn(() => fakeResource({ enabled: false })),
            setCourseAgent: vi.fn(),
          },
        },
        { provide: ToastService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'me', role }) } },
      ],
    });
    fixture = TestBed.createComponent(CohortAiSettingsPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('aTeacherTurnsOnTheirKeyHereAndSeesTheStudentFunctionsReadOnly', () => {
    const host = render();
    expect(host.querySelector('app-personal-keys-panel')).toBeNull();

    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.textContent).toContain('Tu key en este curso');
    expect(host.textContent).toContain('Modelos del curso');
    const keysLink = host.querySelector<HTMLAnchorElement>('a.keys-link');
    expect(keysLink?.textContent?.trim()).toBe('Mis keys de IA');
    expect(keysLink?.getAttribute('href')).toBe('/profile/ai-keys');
    expect(host.querySelector('app-personal-keys-panel')).not.toBeNull();
    expect(host.querySelector('app-course-ai-functions-summary')).not.toBeNull();
    expect(host.querySelector('app-course-agent-panel')).not.toBeNull();
    // The functions are not editable by a teacher (decision of 2026-10-21).
    expect(host.querySelector('app-llm-functions-panel')).toBeNull();
    // Every key resource on the page is one of mine: a teacher never picks a course key here.
    const scopes = cardsResource.mock.calls.map(call => (call[0] as () => unknown)());
    expect(scopes.every(scope => JSON.stringify(scope) === '{"kind":"mine"}')).toBe(true);
  });

  it('anAdminSeesTheEditableFunctionsOfTheCourseAndNoPersonalKey', () => {
    const host = render('ADMIN');
    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.querySelector('app-llm-functions-panel')).not.toBeNull();
    expect(host.querySelector('app-personal-keys-panel')).toBeNull();
    expect(host.querySelector('app-course-agent-panel')).toBeNull();
  });

  it('aPersonalTutorShowsInTheSummaryAndFollowsTheChanges', () => {
    render();
    cohort.set({ id: 'c1' });
    TestBed.tick();
    activations.value.set([
      {
        function: 'tutor',
        ownerUserId: 'u2',
        mine: false,
        status: 'ACTIVE',
        updatedAt: '2026-10-21T12:00:00Z',
      },
    ]);

    expect(fixture.componentInstance.personalTutor()?.ownerUserId).toBe('u2');
    fixture.componentInstance.reloadSummary();
    expect(activations.reload).toHaveBeenCalled();
  });

  it('showsSkeletonsWhileLoading_andHasNoBackLink', () => {
    const host = render();
    expect(host.querySelectorAll('generic-skeleton').length).toBe(2);

    cohort.set({ id: 'c1' });
    TestBed.tick();

    // The breadcrumb (Configuración) is the way up.
    expect(host.querySelector('generic-back-link')).toBeNull();
  });
});
