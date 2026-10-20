import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpResourceRef } from '@angular/common/http';
import { Signal, signal, WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem } from '../../data-access/appeals.models';
import { ProfessorAppealsInboxComponent } from './professor-appeals-inbox.component';

class StubAppealsService {
  readonly mockValue: WritableSignal<AppealQueueItem[] | undefined> = signal([]);
  readonly mockIsLoading: WritableSignal<boolean> = signal(false);
  readonly mockError: WritableSignal<unknown> = signal(undefined);
  reloadCallCount = 0;
  /** The course signal each queue was created with: pending, accepted, rejected. */
  readonly courseSignals: (Signal<string | null> | undefined)[] = [];
  resolveAppeal = (): unknown => of({});

  getAppealsResource(
    courseId?: Signal<string | null>,
  ): HttpResourceRef<AppealQueueItem[] | undefined> {
    this.courseSignals.push(courseId);
    return {
      value: this.mockValue,
      isLoading: this.mockIsLoading,
      error: this.mockError,
      status: signal(2),
      reload: (): boolean => {
        this.reloadCallCount++;
        return true;
      },
      destroy: (): void => undefined,
    } as unknown as HttpResourceRef<AppealQueueItem[] | undefined>;
  }
}

function stubTokenStore(isAuthorized: boolean): {
  roles: () => Role[];
  isAdmin: () => boolean;
  isAuthenticated: () => boolean;
} {
  return {
    roles: (): Role[] => (isAuthorized ? ['PROFESSOR'] : ['STUDENT']),
    isAdmin: (): boolean => false,
    isAuthenticated: (): boolean => true,
  };
}

describe('ProfessorAppealsInboxComponent (T05)', () => {
  let fixture: ComponentFixture<ProfessorAppealsInboxComponent>;
  let component: ProfessorAppealsInboxComponent;
  let appealsService: StubAppealsService;

  const sampleAppeal: AppealQueueItem = {
    appealId: 'app-1',
    messageId: 'msg-1',
    studentId: 'stu-1',
    studentName: 'Lucas Rojo',
    studentLegajo: '112345',
    blockedContent: 'Mensaje de prueba',
    detectedCategory: 'OFFENSIVE_LANGUAGE',
    severity: 'MEDIUM',
    appealReason: 'Descargo docente',
    previousMessage: 'Prev msg',
    nextMessage: 'Next msg',
    status: 'PENDING',
    createdAt: '2026-10-09T18:00:00Z',
  };

  async function createComponent(
    isAuthorized = true,
    courseParam: string | null = 'course-101',
  ): Promise<void> {
    appealsService = new StubAppealsService();

    await TestBed.configureTestingModule({
      imports: [ProfessorAppealsInboxComponent],
      providers: [
        { provide: AppealsService, useValue: appealsService },
        { provide: TokenStoreService, useValue: stubTokenStore(isAuthorized) },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(courseParam ? { courseId: courseParam } : {}),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfessorAppealsInboxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('renders BR-01 access denied callout if user is STUDENT', async () => {
    await createComponent(false);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso Denegado (BR-01)');
    expect(compiled.textContent).toContain('restringida exclusivamente a usuarios con rol Docente');
  });

  it('renders empty state when there are no pending appeals', async () => {
    await createComponent(true);
    appealsService.mockValue.set([]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sin apelaciones pendientes');
    expect(compiled.textContent).toContain(
      'No hay mensajes bloqueados que requieran dictamen pedagógico',
    );
  });

  it('renders appeals list when pending items exist', async () => {
    await createComponent(true);
    appealsService.mockValue.set([sampleAppeal]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('1 apelación pendiente');
    expect(compiled.textContent).toContain('Lucas Rojo');
    expect(compiled.textContent).toContain('Mensaje de prueba');
  });

  it('renders spinner while resource is loading', async () => {
    await createComponent(true);
    appealsService.mockIsLoading.set(true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const spinner = root.querySelector('generic-spinner');
    expect(spinner).not.toBeNull();
  });

  it('renders error callout and reloads when retry button is clicked', async () => {
    await createComponent(true);
    appealsService.mockError.set(new Error('Network error'));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Error al cargar la cola de apelaciones');

    component.refreshAppeals();
    expect(appealsService.reloadCallCount).toBe(1);
  });

  it('opens resolution modal with ACCEPTED verdict when onAcceptAppeal is triggered', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    expect(component.isResolutionModalOpen()).toBe(true);
    expect(component.selectedAppeal()).toEqual(sampleAppeal);
    expect(component.selectedAction()).toBe('ACCEPTED');
  });

  it('opens resolution modal with REJECTED verdict when onRejectAppeal is triggered', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    expect(component.isResolutionModalOpen()).toBe(true);
    expect(component.selectedAppeal()).toEqual(sampleAppeal);
    expect(component.selectedAction()).toBe('REJECTED');
  });

  it('reloads queue and resets selected state when modal resolves', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
    });

    expect(component.selectedAppeal()).toBeNull();
    expect(component.selectedAction()).toBeNull();
    expect(appealsService.reloadCallCount).toBe(1);
  });

  it('keeps the course field in the compact inbox when no course is bound', async () => {
    await createComponent(true, null);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('courseIdInput', null);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#course-id-input')).not.toBeNull();
    expect(compiled.textContent).toContain('Seleccione una comisión');
  });

  it('hides the course field in the compact inbox when the panel already chose one', async () => {
    await createComponent(true, null);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('courseIdInput', 'course-101');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('#course-id-input')).toBeNull();
  });

  it('moves an accepted appeal to the history with the teacher comment', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'El contexto era de la clase.',
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const row = compiled.querySelector('.history-row--pass');
    expect(row?.textContent).toContain('Lucas Rojo');
    expect(row?.textContent).toContain('Pasó');
    expect(row?.textContent).toContain('El contexto era de la clase.');
    expect(compiled.querySelector('.history-row__status--pass')).not.toBeNull();
  });

  it('marks a rejected appeal in red in the history', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'REJECTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'Sigue fuera de lugar.',
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.history-row--block')?.textContent).toContain('No pasó');
    expect(compiled.querySelector('.history-row__status--block')).not.toBeNull();
  });

  it('resets selected state when modal cancellation is received', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onResolutionModalCancelled();

    expect(component.selectedAppeal()).toBeNull();
    expect(component.selectedAction()).toBeNull();
  });

  describe('closed history queues', () => {
    const acceptedCourse = 1;
    const rejectedCourse = 2;

    it('does not ask for the closed queues until the history tab is opened', async () => {
      await createComponent(true);

      expect(appealsService.courseSignals[0]?.()).toBe('course-101');
      expect(appealsService.courseSignals[acceptedCourse]?.()).toBeNull();
      expect(appealsService.courseSignals[rejectedCourse]?.()).toBeNull();

      component.onTabChange({ id: 'history', label: 'Historial' });

      expect(appealsService.courseSignals[acceptedCourse]?.()).toBe('course-101');
      expect(appealsService.courseSignals[rejectedCourse]?.()).toBe('course-101');
    });

    it('reloads only the pending queue while the history was never opened', async () => {
      await createComponent(true);

      component.refreshAppeals();

      expect(appealsService.reloadCallCount).toBe(1);
    });

    it('reloads all three queues once the history is open', async () => {
      await createComponent(true);
      component.onTabChange({ id: 'history', label: 'Historial' });

      component.refreshAppeals();

      expect(appealsService.reloadCallCount).toBe(3);
    });

    it('reloads the pending queue and the one the verdict joined, not the other', async () => {
      await createComponent(true);
      component.onTabChange({ id: 'history', label: 'Historial' });
      component.onAcceptAppeal(sampleAppeal);

      component.onAppealResolved({
        appealId: 'app-1',
        status: 'ACCEPTED',
        resolvedAt: '2026-10-09T20:00:00Z',
      });

      expect(appealsService.reloadCallCount).toBe(2);
    });
  });

  describe('structure', () => {
    it('titles the screen with a visible h2 and the subtitle', async () => {
      await createComponent(true);

      const root = fixture.nativeElement as HTMLElement;
      const heading = root.querySelector('h2#inbox-title');
      expect(heading?.textContent).toContain('Bandeja de Apelaciones de Moderación');
      expect(heading?.classList.contains('appeals-inbox__sr-only')).toBe(false);
      expect(root.querySelector('section')?.getAttribute('aria-labelledby')).toBe('inbox-title');
    });

    it('keeps the h2 for screen readers in the compact panel', async () => {
      await createComponent(true, null);
      fixture.componentRef.setInput('compact', true);
      fixture.componentRef.setInput('courseIdInput', 'course-101');
      fixture.detectChanges();

      const heading = (fixture.nativeElement as HTMLElement).querySelector('h2#inbox-title');
      expect(heading?.classList.contains('appeals-inbox__sr-only')).toBe(true);
    });

    it('puts the closed appeals under that h2, not under a missing one', async () => {
      await createComponent(true);
      component.onAcceptAppeal(sampleAppeal);
      component.onAppealResolved({
        appealId: 'app-1',
        status: 'ACCEPTED',
        resolvedAt: '2026-10-09T20:00:00Z',
      });
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('h2#inbox-title')).not.toBeNull();
      expect(root.querySelector('.history-row h3')).not.toBeNull();
    });

    it('labels the tabs without relying on the kit count', async () => {
      await createComponent(true);

      expect(component.tabItems.map(item => item.label)).toEqual(['Pendientes', 'Historial']);
      expect(component.tabItems.some(item => item.count !== undefined)).toBe(false);
    });
  });
});
