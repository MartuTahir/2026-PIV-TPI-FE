import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../admin/slices/09-llm-providers/data-access/llm-providers.service';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortAiSettingsPageComponent } from './cohort-ai-settings-page.component';

describe('CohortAiSettingsPageComponent', () => {
  const list = (): FakeResource<readonly never[]> => fakeResource<readonly never[]>([]);
  const single = (): FakeResource<undefined> => fakeResource(undefined);
  let cohort: ReturnType<typeof signal<{ id: string } | null>>;
  let cardsResource: ReturnType<typeof vi.fn>;

  function render(): HTMLElement {
    cohort = signal<{ id: string } | null>(null);
    cardsResource = vi.fn(() => list());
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
          },
        },
        {
          provide: FunctionModelsService,
          useValue: {
            tutorResource: single,
            singleResource: single,
            activeEvaluatorResource: single,
            evaluatorCandidateResource: single,
            overridesResource: list,
            courseAssignmentsResource: list,
            courseDeploymentsResource: list,
          },
        },
        { provide: ToastService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(CohortAiSettingsPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('waitsForTheCourse_thenShowsItsKeysAndModelsWithTheCourseScope', () => {
    const host = render();
    expect(host.querySelector('app-llm-providers-panel')).toBeNull();

    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.textContent).toContain('IA del curso');
    expect(host.querySelector('app-llm-providers-panel')).not.toBeNull();
    expect(host.querySelector('app-llm-functions-panel')).not.toBeNull();
    const scope = (cardsResource.mock.calls[0][0] as () => unknown)();
    expect(scope).toEqual({ kind: 'course', courseId: 'c1' });
  });

  it('showsSkeletonsWhileLoading_andLinksBackToTheCourseSettings', () => {
    const host = render();
    expect(host.querySelectorAll('generic-skeleton').length).toBe(2);
    expect(host.querySelector('generic-back-link a')?.getAttribute('href')).toBe('/courses');

    cohort.set({ id: 'c1' });
    TestBed.tick();

    expect(host.querySelector('generic-skeleton')).toBeNull();
    const back = host.querySelector('generic-back-link a');
    expect(back?.getAttribute('href')).toBe('/courses/c1/settings');
    expect(back?.textContent).toContain('Volver a la configuración');
  });
});
