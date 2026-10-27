import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeHttpResource,
  fakeHttpResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../admin/slices/09-llm-providers/data-access/llm-providers.service';
import { PersonalKeyActivation } from '../../../admin/slices/10-llm-models/data-access/function-models.models';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiPanelComponent } from '../course-ai-panel/course-ai-panel.component';
import { AiConsumptionService } from '../../../admin/slices/17-ai-consumption/data-access/ai-consumption.service';
import { CohortAiSettingsPageComponent } from './cohort-ai-settings-page.component';

describe('CohortAiSettingsPageComponent', () => {
  const list = (): FakeHttpResource<readonly never[]> => fakeHttpResource<readonly never[]>([]);
  const single = (): FakeHttpResource<undefined> => fakeHttpResource(undefined);
  let cohort: ReturnType<typeof signal<{ id: string } | null>>;
  let cardsResource: ReturnType<typeof vi.fn>;
  let activations: FakeHttpResource<readonly PersonalKeyActivation[]>;
  let fixture: ComponentFixture<CohortAiSettingsPageComponent>;

  function render(role = 'PROFESSOR'): HTMLElement {
    cohort = signal<{ id: string } | null>(null);
    cardsResource = vi.fn(() => list());
    activations = fakeHttpResource<readonly PersonalKeyActivation[]>([]);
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
            courseAgentResource: vi.fn(() => fakeHttpResource({ enabled: false })),
            setCourseAgent: vi.fn(),
          },
        },
        { provide: ToastService, useValue: {} },
        {
          provide: AiConsumptionService,
          useValue: { myCredentialsResource: () => fakeHttpResource({ items: [] }) },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'me', role }) } },
      ],
    });
    fixture = TestBed.createComponent(CohortAiSettingsPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('aTeacherSeesTheCourseModelsReadOnlyWithTheirKeyInTheTutorAndTheGeneratorCards', () => {
    const host = render();
    expect(host.querySelector('app-course-ai-panel')).toBeNull();

    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.textContent).toContain('Modelos del curso');
    expect(host.querySelector('app-course-ai-panel')).not.toBeNull();
    // The models are the same cards as the platform screen, read only, and the keys are managed
    // with the same providers panel as in the account.
    expect(host.querySelector('app-course-ai-models')).not.toBeNull();
    expect(host.querySelector('app-llm-function-card')).not.toBeNull();
    expect(host.querySelector('app-llm-providers-panel')).not.toBeNull();
    expect(host.querySelector('a.keys-link')).toBeNull();
    // The @agente mention switch is hidden from the teacher's page.
    expect(host.querySelector('app-course-agent-panel')).toBeNull();
    // The functions are not editable by a teacher (decision of 2026-10-21).
    expect(host.querySelector('app-llm-functions-panel')).toBeNull();
    // Every key resource on the page is one of mine: a teacher never picks a course key here.
    const scopes = cardsResource.mock.calls.map(call => (call[0] as () => unknown)());
    expect(scopes.every(scope => JSON.stringify(scope) === '{"kind":"mine"}')).toBe(true);
  });

  it('showsTheProvidersAndModelsTabsLikeTheBackoffice_andOpensOnTheModels', () => {
    const host = render();
    cohort.set({ id: 'c1' });
    TestBed.tick();
    fixture.detectChanges();

    const tabs = Array.from(host.querySelectorAll('[role="tab"]')).map(tab =>
      tab.textContent?.trim(),
    );
    expect(tabs).toEqual(['Proveedores LLM', 'Modelos LLM']);
    expect(fixture.componentInstance.activeTab()).toBe('models');
    expect(host.querySelector<HTMLElement>('#course-ai-panel-models')?.hidden).toBe(false);
    expect(host.querySelector<HTMLElement>('#course-ai-panel-providers')?.hidden).toBe(true);
  });

  it('theOpenTabFollowsTheUrlWhenItChangesUnderThePage', async () => {
    render();
    cohort.set({ id: 'c1' });
    TestBed.tick();
    fixture.detectChanges();

    await TestBed.inject(Router).navigate([], { queryParams: { tab: 'providers' } });
    fixture.detectChanges();
    expect(fixture.componentInstance.activeTab()).toBe('providers');

    await TestBed.inject(Router).navigate([], { queryParams: { tab: 'models' } });
    fixture.detectChanges();
    expect(fixture.componentInstance.activeTab()).toBe('models');
  });

  it('choosingTheProvidersTabShowsItsPanel_andKeepsBothPanelsMounted', () => {
    const host = render();
    cohort.set({ id: 'c1' });
    TestBed.tick();
    fixture.detectChanges();

    fixture.componentInstance.selectTab('providers');
    fixture.detectChanges();

    expect(fixture.componentInstance.activeTab()).toBe('providers');
    expect(host.querySelector<HTMLElement>('#course-ai-panel-providers')?.hidden).toBe(false);
    expect(host.querySelector<HTMLElement>('#course-ai-panel-models')?.hidden).toBe(true);
    expect(host.querySelector('app-llm-providers-panel')).not.toBeNull();
    expect(host.querySelector('app-course-ai-panel')).not.toBeNull();
  });

  it('anAdminSeesTheEditableFunctionsOfTheCourseAndNoPersonalKey', () => {
    const host = render('ADMIN');
    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.querySelector('app-llm-functions-panel')).not.toBeNull();
    expect(host.querySelector('app-course-ai-panel')).toBeNull();
    expect(host.querySelector('app-course-agent-panel')).toBeNull();
    expect(host.querySelector('app-course-ai-models')).toBeNull();
    expect(host.querySelector('generic-tabs')).toBeNull();
  });

  it('changingMyKeysRefreshesTheModelsToTurnOn', () => {
    render();
    cohort.set({ id: 'c1' });
    TestBed.tick();
    fixture.detectChanges();
    const keysPanel = fixture.debugElement.query(By.directive(CourseAiPanelComponent))
      .componentInstance as CourseAiPanelComponent;
    const refreshKeys = vi.spyOn(keysPanel, 'refreshKeys');

    activations.reload.mockClear();
    fixture.componentInstance.refreshPersonalKeys();
    expect(refreshKeys).toHaveBeenCalledTimes(1);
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
