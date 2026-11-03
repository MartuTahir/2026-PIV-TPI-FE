import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  Challenge,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { TeachingOptions } from '../../data-access/teaching-options.models';
import { ChallengeSidePanelComponent } from './challenge-side-panel.component';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';

const mockChallenge: Challenge = {
  id: 'challenge-1',
  authorId: 'user-1',
  title: 'Desafío de Algoritmos',
  description: 'Descripción detallada del desafío.',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: true,
  currentVersion: 2,
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 3,
  approvalThreshold: 70,
  dueDate: '2099-12-31T23:59:00',
  createdAt: '2026-10-01T10:00:00Z',
};

const mockVersions: ChallengeVersion[] = [
  {
    id: 'v-2',
    versionNumber: 2,
    title: 'Desafío de Algoritmos (v2)',
    description: null,
    difficulty: 'MEDIUM',
    mandatory: true,
    retries: 3,
    approvalThreshold: 70,
    createdBy: 'Profesor X',
    changedFields: ['RETRIES'],
    createdAt: '2026-10-05T12:00:00Z',
  },
  {
    id: 'v-1',
    versionNumber: 1,
    title: 'Desafío de Algoritmos',
    description: null,
    difficulty: 'BASIC',
    mandatory: true,
    retries: 2,
    approvalThreshold: 60,
    createdBy: 'Profesor X',
    changedFields: [],
    createdAt: '2026-10-01T10:00:00Z',
  },
];

describe('ChallengeSidePanelComponent', () => {
  let fixture: ComponentFixture<ChallengeSidePanelComponent>;
  let component: ChallengeSidePanelComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeSidePanelComponent],
      providers: [provideFakeAuthoringParameters(), provideSpanishI18n(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeSidePanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challenge', mockChallenge);
    fixture.componentRef.setInput('currentUserId', 'user-1');
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  it('renders challenge details by default', () => {
    expect(element.textContent).toContain('Desafío de Algoritmos');
    expect(element.textContent).toContain('Descripción detallada del desafío.');
    expect(element.textContent).toContain('Publicar');
    expect(element.textContent).toContain('Cargar contenido');
    expect(element.textContent).toContain('Editar');
    expect(element.textContent).toContain('Sin material');
    expect(element.textContent).not.toContain('70 / 100');
  });

  it('disables the publish button while the catalog request is pending', async () => {
    fixture.componentRef.setInput('publishing', true);
    await fixture.whenStable();

    const publish = Array.from(element.querySelectorAll('generic-button')).find(button =>
      button.textContent?.includes('Publicando'),
    );
    expect(publish?.querySelector('button')?.disabled).toBe(true);
  });

  it('emits close event when close button is clicked', () => {
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const closeBtn = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Cerrar detalles"]',
    )!;
    closeBtn.click();

    expect(closed).toBe(true);
  });

  it('exposes a focus target for the catalog reveal and focus return', () => {
    expect(element.querySelector('.side-panel')?.getAttribute('tabindex')).toBe('-1');
    expect(element.querySelector('[data-panel-close]')).not.toBeNull();
  });

  it('emits openFull to reach the full challenge page', () => {
    let opened: string | undefined;
    component.openFull.subscribe(item => (opened = item.id));

    const button = [...element.querySelectorAll('generic-button')].find(
      el => el.textContent?.trim() === 'Agrandar',
    )!;
    button.querySelector('button')!.click();

    expect(opened).toBe(mockChallenge.id);
  });

  describe('pool badge', () => {
    it('shows the variant count of a pool in the details, without the base', async () => {
      fixture.componentRef.setInput('variantCount', 3);
      await fixture.whenStable();

      const badge = element.querySelector('.pool-badge');
      expect(badge?.textContent).toContain('2 variantes');
      expect(element.textContent).toContain('Bolsa de variantes');
    });

    it('shows no pool badge for a challenge without variants or missing from the list', async () => {
      fixture.componentRef.setInput('variantCount', 1);
      await fixture.whenStable();
      expect(element.querySelector('.pool-badge')).toBeNull();

      fixture.componentRef.setInput('variantCount', undefined);
      await fixture.whenStable();
      expect(element.querySelector('.pool-badge')).toBeNull();
    });
  });

  describe('quiz edit action', () => {
    const theoretical: Challenge = { ...mockChallenge, type: 'THEORETICAL' };

    it('hides the quiz section when the page offers no action', () => {
      expect(element.querySelector('app-quiz-edit-action')).toBeNull();
    });

    it('shows the action and asks to edit the questions of the open challenge', async () => {
      fixture.componentRef.setInput('challenge', theoretical);
      fixture.componentRef.setInput('quizEdit', 'available');
      await fixture.whenStable();

      let asked: string | undefined;
      component.editQuestions.subscribe(item => (asked = item.id));
      const button = element
        .querySelector('app-quiz-edit-action')!
        .querySelector<HTMLButtonElement>('button')!;
      expect(button.disabled).toBe(false);
      button.click();

      expect(asked).toBe(theoretical.id);
    });

    it('also shows it in the read-only drawer, disabled and with the reason, when it is closed', async () => {
      fixture.componentRef.setInput('challenge', theoretical);
      fixture.componentRef.setInput('readOnlyView', true);
      fixture.componentRef.setInput('quizEdit', 'archived');
      await fixture.whenStable();

      const action = element.querySelector('app-quiz-edit-action')!;
      expect(action.querySelector('button')!.disabled).toBe(true);
      expect(action.querySelector('.blocked')?.getAttribute('aria-label')).toContain(
        'está archivado',
      );
    });
  });

  it('emits close event on Escape key', () => {
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed).toBe(true);
  });

  it('offers the full page to users who cannot manage the challenge', async () => {
    fixture.componentRef.setInput('currentUserId', 'someone-else');
    await fixture.whenStable();

    expect(element.textContent).toContain('Agrandar');
    expect(element.textContent).not.toContain('Editar');
  });

  it('does not close on Escape while the quick edit is open', () => {
    let closed = false;
    component.closed.subscribe(() => (closed = true));
    component.startEdit();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed).toBe(false);
  });

  it('does not emit close event on Escape key if target is an input element', () => {
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.removeChild(input);

    expect(closed).toBe(false);
  });

  it('does not emit close event on Escape key if a dialog is present in the DOM', () => {
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    document.body.appendChild(modal);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.removeChild(modal);

    expect(closed).toBe(false);
  });

  it('does not emit close event on Escape key if event was default prevented', () => {
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);

    expect(closed).toBe(false);
  });

  it('switches to history tab and renders versions list', async () => {
    fixture.componentRef.setInput('activeTab', 'history');
    fixture.componentRef.setInput('versions', mockVersions);
    await fixture.whenStable();

    expect(element.textContent).toContain('v2');
    expect(element.textContent).toContain('v1');
    expect(element.textContent).toContain('Profesor X');
  });

  it('renders spinner when versions are loading', async () => {
    fixture.componentRef.setInput('activeTab', 'history');
    fixture.componentRef.setInput('versionsLoading', true);
    await fixture.whenStable();

    expect(element.querySelector('generic-spinner')).not.toBeNull();
  });

  it('renders error callout and emits retry when failed', async () => {
    fixture.componentRef.setInput('activeTab', 'history');
    fixture.componentRef.setInput('versionsError', 'Fallo de red');
    await fixture.whenStable();

    expect(element.textContent).toContain('Fallo de red');
    let retried = false;
    component.retryVersions.subscribe(() => {
      retried = true;
    });

    const retryBtn = Array.from(element.querySelectorAll('button')).find(btn =>
      btn.textContent?.includes('Reintentar'),
    );
    retryBtn?.click();

    expect(retried).toBe(true);
  });

  it('goes back to details from the history view', async () => {
    fixture.componentRef.setInput('activeTab', 'history');
    await fixture.whenStable();

    const back = Array.from(element.querySelectorAll('button')).find(btn =>
      btn.textContent?.includes('Volver a los detalles'),
    );
    back?.click();
    expect(component.activeTab()).toBe('details');
  });

  it('refills the open quick edit when the challenge changes', async () => {
    component.startEdit();
    await fixture.whenStable();
    fixture.componentRef.setInput('challenge', { ...mockChallenge, id: 'other', title: 'Otro' });
    await fixture.whenStable();

    expect(component.title()).toBe('Otro');
  });

  it('edits the settings in the quick edit and sends them with the payload', async () => {
    let payload: UpdateChallengeRequest | undefined;
    component.save.subscribe(value => (payload = value));
    component.startEdit();
    await fixture.whenStable();
    expect(element.querySelector('#quick-edit-form app-challenge-settings-form')).not.toBeNull();

    component.settings.update(current => ({ ...current, maxScore: 50, cooldownMinutes: 15 }));
    component.approvalThreshold.set('40');
    component.submitEdit();
    expect(payload?.settings?.maxScore).toBe(50);
    expect(payload?.settings?.cooldownMinutes).toBe(15);
  });

  it('blocks the quick edit while a setting is invalid', async () => {
    let payload: UpdateChallengeRequest | undefined;
    component.save.subscribe(value => (payload = value));
    component.startEdit();
    await fixture.whenStable();

    component.settings.update(current => ({ ...current, timeLimitMinutes: 99999 }));
    await fixture.whenStable();
    component.submitEdit();
    expect(payload).toBeUndefined();
  });

  it('rejects numbers written in exponent or hex notation', async () => {
    component.startEdit();
    await fixture.whenStable();
    component.retries.set('1e1');
    component.approvalThreshold.set('0x10');
    component.submitEdit();

    expect(component.retriesError()).not.toBe('');
    expect(component.thresholdError()).not.toBe('');
  });

  it('keeps unsaved edits when the same challenge is reloaded', async () => {
    component.startEdit();
    await fixture.whenStable();
    component.title.set('Sin guardar');
    fixture.componentRef.setInput('challenge', { ...mockChallenge });
    await fixture.whenStable();

    expect(component.title()).toBe('Sin guardar');
  });

  it('edits the basic definition inline and emits the update payload', async () => {
    let payload: UpdateChallengeRequest | undefined;
    component.save.subscribe(value => (payload = value));
    component.startEdit();
    await fixture.whenStable();
    expect(element.querySelector('#quick-edit-form')).not.toBeNull();

    component.title.set('  Nuevo título  ');
    component.retries.set('3');
    component.submitEdit();
    expect(payload?.title).toBe('Nuevo título');
    expect(payload?.retries).toBe(3);
  });

  it('sends the version the form was filled from, not a newer reloaded one', async () => {
    let payload: UpdateChallengeRequest | undefined;
    component.save.subscribe(value => (payload = value));
    component.startEdit();
    await fixture.whenStable();
    fixture.componentRef.setInput('challenge', {
      ...mockChallenge,
      currentVersion: mockChallenge.currentVersion + 1,
    });
    await fixture.whenStable();
    component.submitEdit();
    expect(payload?.baseVersion).toBe(mockChallenge.currentVersion);
  });

  it('accepts a 600 character description, like the create form', () => {
    component.startEdit();
    component.description.set('x'.repeat(600));
    expect(component.descriptionError()).toBe('');
  });

  it('blocks a description longer than the create form accepts', () => {
    let emitted = false;
    component.save.subscribe(() => (emitted = true));
    component.startEdit();
    component.description.set('x'.repeat(20001));
    component.submitEdit();
    expect(emitted).toBe(false);
    expect(component.descriptionError()).not.toBe('');
  });

  it('blocks the quick edit while a field is invalid', () => {
    let emitted = false;
    component.save.subscribe(() => (emitted = true));
    component.startEdit();
    component.title.set('  ');
    component.submitEdit();
    expect(emitted).toBe(false);
    expect(component.titleError()).not.toBe('');
  });

  it('saves the quick edit without a due date and sends the entered one once it has', async () => {
    let payload: UpdateChallengeRequest | undefined;
    component.save.subscribe(value => (payload = value));
    fixture.componentRef.setInput('challenge', { ...mockChallenge, dueDate: null });
    component.startEdit();
    await fixture.whenStable();
    const save = (): HTMLButtonElement | null =>
      element.querySelector('#quick-edit-form .edit-actions button[type="submit"]');

    // The quick edit no longer waits for a due date (G09-HU39).
    expect(component.deadlineError()).toBe('');
    expect(save()?.disabled).toBe(false);
    expect(element.querySelector('#quick-edit-form .save-blocked')).toBeNull();
    component.submitEdit();
    expect(payload?.dueDate).toBeNull();

    component.deadline.set('2099-03-01T12:00');
    await fixture.whenStable();
    component.submitEdit();
    expect(payload?.dueDate).toBe('2099-03-01T12:00');
  });

  it('refuses a new due date that already passed in the quick edit', async () => {
    let emitted = false;
    component.save.subscribe(() => (emitted = true));
    component.startEdit();
    await fixture.whenStable();

    component.deadline.set('2020-01-01T10:00');
    component.submitEdit();
    expect(emitted).toBe(false);
    expect(component.deadlineError()).toBe('Elegí una fecha límite posterior al momento actual.');
  });

  describe('attempt tracking entry', () => {
    /** A published challenge: a draft can have no attempts yet. */
    const publishedChallenge: Challenge = { ...mockChallenge, status: 'PUBLISHED' };
    const trackingOptions: TeachingOptions = {
      courses: [{ value: 'course-1', label: 'Algoritmos' }],
      cohorts: [
        { value: 'cohort-1', label: 'Algoritmos — 2026', courseId: 'course-1' },
        { value: 'cohort-2', label: 'Algoritmos — 2025', courseId: 'course-1' },
      ],
    };

    async function showTrackingEntry(
      extra: { failed?: boolean; loading?: boolean; options?: TeachingOptions } = {},
    ): Promise<void> {
      fixture.componentRef.setInput('challenge', publishedChallenge);
      fixture.componentRef.setInput('canViewTracking', true);
      fixture.componentRef.setInput('trackingOptions', extra.options ?? trackingOptions);
      fixture.componentRef.setInput('trackingFailed', extra.failed ?? false);
      fixture.componentRef.setInput('trackingLoading', extra.loading ?? false);
      fixture.componentRef.setInput('trackingOpen', true);
      await fixture.whenStable();
    }

    it('hides the tracking entry unless the page offers it', async () => {
      expect(element.textContent).not.toContain('Seguimiento de intentos');

      await showTrackingEntry();

      expect(element.textContent).toContain('Seguimiento de intentos');
      expect(element.textContent).toContain('Elegí un curso');
    });

    it('hides the tracking entry on a draft reached through ordinary details', async () => {
      fixture.componentRef.setInput('canViewTracking', true);
      fixture.componentRef.setInput('trackingOptions', trackingOptions);
      fixture.componentRef.setInput('trackingOpen', true);
      await fixture.whenStable();

      expect(element.textContent).not.toContain('Seguimiento de intentos');
    });

    it('requires an explicit cohort and confirmation before opening tracking', async () => {
      await showTrackingEntry();
      let opened = 0;
      component.openTracking.subscribe(() => opened++);
      const confirm = (): HTMLButtonElement | null =>
        element.querySelector<HTMLButtonElement>('.tracking-open button');

      expect(confirm()?.disabled).toBe(true);
      component.confirmTracking();
      expect(opened).toBe(0);

      component.chooseCohort('cohort-2');
      await fixture.whenStable();

      expect(element.textContent).toContain('Se verán los intentos de: Algoritmos — 2025');
      expect(confirm()?.disabled).toBe(false);
      component.confirmTracking();
      expect(opened).toBe(1);
    });

    it('never confirms a draft, even with a cohort chosen', () => {
      fixture.componentRef.setInput('canViewTracking', true);
      fixture.componentRef.setInput('trackingOptions', trackingOptions);
      component.chooseCohort('cohort-2');
      let opened = 0;
      component.openTracking.subscribe(() => opened++);

      component.confirmTracking();

      expect(opened).toBe(0);
    });

    it('never confirms a cohort the fresh options no longer offer', async () => {
      await showTrackingEntry();
      component.chooseCohort('cohort-2');
      await fixture.whenStable();
      let opened = 0;
      component.openTracking.subscribe(() => opened++);

      // A retry brings other options: the chosen cohort was archived meanwhile.
      fixture.componentRef.setInput('trackingOptions', {
        courses: [],
        cohorts: [{ value: 'cohort-9', label: 'Otra comisión', courseId: 'course-9' }],
      });
      await fixture.whenStable();

      expect(component.trackingConfirmable()).toBe(false);
      component.confirmTracking();
      expect(opened).toBe(0);
    });

    it('shows the failed cohort load with a retry', async () => {
      await showTrackingEntry({ failed: true });
      let retried = 0;
      component.retryTracking.subscribe(() => retried++);

      expect(element.textContent).toContain('No se pudieron cargar tus cursos');
      element.querySelector<HTMLButtonElement>('generic-empty-state button')!.click();
      expect(retried).toBe(1);
    });

    it('shows the empty state when the professor has no cohort', async () => {
      await showTrackingEntry({ options: { courses: [], cohorts: [] } });

      expect(element.textContent).toContain('No tenés cursos disponibles');
    });

    it('shows the loading state while the cohorts are fetched', async () => {
      await showTrackingEntry({ loading: true });

      expect(element.querySelector('generic-spinner')).not.toBeNull();
      expect(element.querySelector('.tracking-section generic-select')).toBeNull();
    });
  });
});
