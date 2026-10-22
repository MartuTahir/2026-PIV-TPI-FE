import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { type MockInstance, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { GoalProfessorView } from '../../data-access/course-goals-manage.models';
import { GoalFormComponent } from '../../ui/goal-form/goal-form.component';
import { EditGoalPageComponent } from './edit-goal-page.component';

describe('EditGoalPageComponent', () => {
  let fixture: ComponentFixture<EditGoalPageComponent>;
  let http: HttpTestingController;
  const courseClosed = signal(false);
  const readOnlyProfessor = signal(false);
  const courseName = signal<string | null>('Programación IV');
  const contextResolved = signal(true);
  const contextFailed = signal(false);
  let contextRetries = 0;

  beforeEach(() => {
    courseClosed.set(false);
    readOnlyProfessor.set(false);
    courseName.set('Programación IV');
    contextResolved.set(true);
    contextFailed.set(false);
    contextRetries = 0;
  });

  async function renderAs(role: Role): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [EditGoalPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        courseMarketContextDouble(courseClosed, {
          name: courseName,
          readOnly: readOnlyProfessor,
          resolved: contextResolved,
          failed: contextFailed,
          retry: () => contextRetries++,
        }),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(EditGoalPageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('goalId', '10');
    fixture.detectChanges();
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const sampleGoal: GoalProfessorView = {
    goalId: 10,
    title: 'Meta editable',
    description: 'Descripción previa',
    benefitType: 'EXTERNAL',
    externalBenefit: { title: 'Puntos extra' },
    status: 'OPEN',
    targetAmount: 500,
    confirmedAmount: 100,
    committedAmount: 50,
    progressPercent: 20,
    remainingSeconds: 3600,
    contributorsCount: 2,
    contributionMode: 'FREE',
    minContribution: 10,
    maxPerStudent: 100,
    onFailure: 'REFUND',
    closesAt: '2026-11-20T12:00:00Z',
    hasContributions: true,
  };

  it('renders forbidden state for a STUDENT and makes no request', async () => {
    await renderAs('STUDENT');
    expect(textOf(fixture)).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('loads goal detail for a PROFESSOR and populates the form', async () => {
    await renderAs('PROFESSOR');

    http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
    http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
    http.expectOne('/api/market/templates').flush([]);
    await settle();

    expect(textOf(fixture)).toContain('Editar meta colectiva');
    const titleInput = elementOf(fixture).querySelector<HTMLInputElement>('input');
    expect(titleInput?.value).toBe('Meta editable');
  });

  it('submits update and navigates back to goals list', async () => {
    await renderAs('PROFESSOR');

    http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
    http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
    http.expectOne('/api/market/templates').flush([]);
    await settle();

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.onSubmit({
      request: {
        title: 'Meta editable modificada',
        targetAmount: 400,
      },
      asDraft: false,
    });
    fixture.detectChanges();

    const patchReq = http.expectOne('/api/market/courses/C1/goals/10');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      title: 'Meta editable modificada',
      targetAmount: 400,
    });
    patchReq.flush({ ...sampleGoal, title: 'Meta editable modificada', targetAmount: 400 });
    await settle();

    expect(successSpy).toHaveBeenCalledWith('Cambios guardados.');
    expect(navigateSpy).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'goals']);
  });

  describe('save and publish a draft goal (Task-11816)', () => {
    const draftGoal: GoalProfessorView = {
      ...sampleGoal,
      status: 'DRAFT',
      confirmedAmount: 0,
      committedAmount: 0,
      contributorsCount: 0,
      hasContributions: false,
    };
    const goalUrl = '/api/market/courses/C1/goals/10';
    const changes = { title: 'Meta lista', targetAmount: 400 };

    async function renderDraft(goal: GoalProfessorView = draftGoal): Promise<void> {
      await renderAs('PROFESSOR');
      http.expectOne(goalUrl).flush(goal);
      http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
      http.expectOne('/api/market/templates').flush([]);
      await settle();
    }

    function spies(): {
      success: MockInstance<ToastService['success']>;
      error: MockInstance<ToastService['error']>;
      navigate: MockInstance<Router['navigate']>;
    } {
      const toast = TestBed.inject(ToastService);
      return {
        success: vi.spyOn(toast, 'success'),
        error: vi.spyOn(toast, 'error'),
        navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true),
      };
    }

    it('saves the changes and then publishes the goal', async () => {
      await renderDraft();
      const { success, navigate } = spies();

      fixture.componentInstance.onSaveAndPublish({ request: changes });
      fixture.detectChanges();

      const patch = http.expectOne(goalUrl);
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.body).toEqual(changes);
      http.expectNone(`${goalUrl}/publish`);
      patch.flush({ ...draftGoal, ...changes });
      await settle();

      const publish = http.expectOne(`${goalUrl}/publish`);
      expect(publish.request.method).toBe('POST');
      expect(navigate).not.toHaveBeenCalled();
      publish.flush({ ...draftGoal, ...changes, status: 'OPEN' });
      await settle();

      expect(success).toHaveBeenCalledWith('Meta publicada.');
      expect(navigate).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'goals']);
    });

    it('does not publish when saving fails', async () => {
      await renderDraft();
      const { success, navigate } = spies();

      fixture.componentInstance.onSaveAndPublish({ request: changes });
      http.expectOne(goalUrl).flush(null, { status: 500, statusText: 'Server Error' });
      await settle();

      http.expectNone(`${goalUrl}/publish`);
      expect(fixture.componentInstance.errorDetail()).toBeDefined();
      expect(fixture.componentInstance.isSubmitting()).toBe(false);
      expect(success).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps the saved changes and shows the error when publishing fails', async () => {
      await renderDraft();
      const { success, navigate } = spies();

      fixture.componentInstance.onSaveAndPublish({ request: changes });
      http.expectOne(goalUrl).flush({ ...draftGoal, ...changes });
      await settle();
      http.expectOne(`${goalUrl}/publish`).flush(null, { status: 500, statusText: 'Server Error' });
      await settle();

      expect(fixture.componentInstance.errorDetail()).toBeDefined();
      expect(fixture.componentInstance.isSubmitting()).toBe(false);
      expect(success).not.toHaveBeenCalledWith('Meta publicada.');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sends nothing twice while a save and publish is in flight', async () => {
      await renderDraft();
      spies();

      fixture.componentInstance.onSaveAndPublish({ request: changes });
      fixture.componentInstance.onSaveAndPublish({ request: changes });
      fixture.componentInstance.onSubmit({ request: changes });

      http.expectOne(goalUrl).flush({ ...draftGoal, ...changes });
      await settle();
      http.expectOne(`${goalUrl}/publish`).flush({ ...draftGoal, status: 'OPEN' });
      await settle();
    });

    it('is wired to the form: its saveAndPublish output starts the save', async () => {
      await renderDraft();
      spies();

      const form = fixture.debugElement.query(By.directive(GoalFormComponent))
        .componentInstance as GoalFormComponent;
      form.saveAndPublish.emit(changes);

      const patch = http.expectOne(goalUrl);
      expect(patch.request.method).toBe('PATCH');
      http.expectNone(`${goalUrl}/publish`);
      patch.flush(null, { status: 500, statusText: 'Server Error' });
    });
  });

  describe('load failures', () => {
    function clickRetry(): void {
      Array.from(elementOf(fixture).querySelectorAll('button'))
        .find(button => button.textContent?.trim() === 'Reintentar')
        ?.click();
      // The resource reload request is issued from an effect.
      TestBed.tick();
    }

    it('says the course could not be loaded instead of spinning forever, and retries it', async () => {
      contextResolved.set(false);
      contextFailed.set(true);
      await renderAs('PROFESSOR');
      http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
      http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
      http.expectOne('/api/market/templates').flush([]);
      await settle();

      expect(textOf(fixture)).toContain('No pudimos cargar el curso');
      expect(elementOf(fixture).querySelector('generic-skeleton')).toBeNull();
      expect(elementOf(fixture).querySelector('app-goal-form')).toBeNull();

      clickRetry();
      expect(contextRetries).toBe(1);
    });

    it('shows why the goal failed to load and reloads it', async () => {
      await renderAs('PROFESSOR');
      http
        .expectOne('/api/market/courses/C1/goals/10')
        .flush(null, { status: 500, statusText: 'Server Error' });
      http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
      http.expectOne('/api/market/templates').flush([]);
      await settle();

      expect(textOf(fixture)).toContain('No pudimos cargar la meta');
      expect(elementOf(fixture).querySelector('app-goal-form')).toBeNull();

      clickRetry();
      http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
      await settle();

      expect(elementOf(fixture).querySelector('app-goal-form')).not.toBeNull();
    });

    it('shows why the course offers failed to load, without the form, and reloads them', async () => {
      await renderAs('PROFESSOR');
      http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
      http
        .expectOne('/api/market/courses/C1/catalog/manage')
        .flush(null, { status: 503, statusText: 'Service Unavailable' });
      http.expectOne('/api/market/templates').flush([]);
      await settle();

      expect(textOf(fixture)).toContain('No pudimos cargar el catálogo');
      expect(elementOf(fixture).querySelector('app-goal-form')).toBeNull();

      clickRetry();
      http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
      await settle();

      expect(elementOf(fixture).querySelector('app-goal-form')).not.toBeNull();
    });

    it('shows why the templates failed to load, without the form, and reloads them', async () => {
      await renderAs('PROFESSOR');
      http.expectOne('/api/market/courses/C1/goals/10').flush(sampleGoal);
      http.expectOne('/api/market/courses/C1/catalog/manage').flush([]);
      http
        .expectOne('/api/market/templates')
        .flush(null, { status: 504, statusText: 'Gateway Timeout' });
      await settle();

      expect(textOf(fixture)).toContain('No pudimos cargar las plantillas');
      expect(elementOf(fixture).querySelector('app-goal-form')).toBeNull();

      clickRetry();
      http.expectOne('/api/market/templates').flush([]);
      await settle();

      expect(elementOf(fixture).querySelector('app-goal-form')).not.toBeNull();
    });
  });
});
