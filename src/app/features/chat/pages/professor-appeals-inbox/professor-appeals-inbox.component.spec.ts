import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpResourceRef } from '@angular/common/http';
import { Signal, signal, WritableSignal } from '@angular/core';
import { of, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem } from '../../data-access/appeals.models';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';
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

class StubChatReportsService {
  readonly mockValue: WritableSignal<ProfessorReportQueueItem[] | undefined> = signal([]);
  readonly mockIsLoading: WritableSignal<boolean> = signal(false);
  readonly mockError: WritableSignal<unknown> = signal(undefined);
  reloadCallCount = 0;
  resolveReport = vi.fn().mockReturnValue(of({}));
  getIncidentDetail = vi.fn().mockReturnValue(of({}));

  getReportsResource(): HttpResourceRef<ProfessorReportQueueItem[] | undefined> {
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
    } as unknown as HttpResourceRef<ProfessorReportQueueItem[] | undefined>;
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

describe('ProfessorAppealsInboxComponent (T05 & HU 5/3)', () => {
  let fixture: ComponentFixture<ProfessorAppealsInboxComponent>;
  let component: ProfessorAppealsInboxComponent;
  let appealsService: StubAppealsService;
  let reportsService: StubChatReportsService;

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

  const sampleReport: ProfessorReportQueueItem = {
    reportId: 'rep-1',
    messageId: 'msg-10',
    reporterId: 'stu-rep',
    reporterName: 'Carlos Denunciante',
    authorId: 'stu-auth',
    authorName: 'Ana Autora',
    reportedContent: 'Mensaje reportado indebido',
    reasonCategory: 'HARASSMENT',
    reasonComment: 'Acoso hacia otro alumno',
    reportedAt: '2026-10-19T14:00:00Z',
    status: 'PENDING',
    context: [],
  };

  async function createComponent(
    isAuthorized = true,
    courseParam: string | null = 'course-101',
  ): Promise<void> {
    appealsService = new StubAppealsService();
    reportsService = new StubChatReportsService();

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ProfessorAppealsInboxComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AppealsService, useValue: appealsService },
        { provide: ChatReportsService, useValue: reportsService },
        { provide: TokenStoreService, useValue: stubTokenStore(isAuthorized) },
        {
          provide: MiniProfileService,
          useValue: {
            get: (): Observable<{ firstNames: string; lastNames: string }> =>
              of({ firstNames: 'Ana', lastNames: 'Autora' }),
          },
        },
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

  it('renders localized i18n texts for title, tabs and course input', async () => {
    await createComponent(true);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Bandeja de Moderación Docente');
    expect(compiled.textContent).toContain('Gestión de apelaciones y mensajes reportados');
    expect(component.tabItems()[0].label).toBe('Apelaciones de Bloqueo');
    expect(component.tabItems()[1].label).toBe('Reportes de la Sala');
  });

  it('ignores onTabChange with an unknown tab id', async () => {
    await createComponent(true);
    expect(component.activeTab()).toBe('appeals');

    component.onTabChange('unknown-tab');
    expect(component.activeTab()).toBe('appeals');

    component.onTabChange({ id: 'invalid-tab', label: 'Invalid' });
    expect(component.activeTab()).toBe('appeals');
  });

  it('renders BR-01 access denied callout if user is STUDENT', async () => {
    await createComponent(false);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso Denegado (BR-01)');
    expect(compiled.textContent).toContain('restringida exclusivamente a usuarios con rol Docente');
  });

  it('renders empty state when there are no pending appeals on appeals tab', async () => {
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

  it('renders spinner while appeals resource is loading', async () => {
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

  describe('verdict form (in the page, not a modal)', () => {
    const otherAppeal: AppealQueueItem = {
      ...sampleAppeal,
      appealId: 'app-2',
      studentName: 'Ana Paz',
    };

    async function withQueue(): Promise<HTMLElement> {
      await createComponent(true);
      appealsService.mockValue.set([sampleAppeal, otherAppeal]);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    function cards(compiled: HTMLElement): HTMLElement[] {
      return [...compiled.querySelectorAll<HTMLElement>('app-appeal-card')];
    }

    it('opens the ACCEPTED form inside the card of that appeal', async () => {
      const compiled = await withQueue();

      component.onAcceptAppeal(sampleAppeal);
      fixture.detectChanges();

      expect(component.openVerdict()?.action).toBe('ACCEPTED');
      expect(cards(compiled)[0].querySelector('app-appeal-resolution-form')).not.toBeNull();
      expect(cards(compiled)[1].querySelector('app-appeal-resolution-form')).toBeNull();
      expect(compiled.querySelector('generic-modal')).toBeNull();
    });

    it('switches the verdict of the open card without opening a second form', async () => {
      const compiled = await withQueue();

      component.onAcceptAppeal(sampleAppeal);
      component.onRejectAppeal(sampleAppeal);
      fixture.detectChanges();

      expect(component.openVerdict()?.action).toBe('REJECTED');
      expect(compiled.querySelectorAll('app-appeal-resolution-form').length).toBe(1);
    });

    it('keeps one form open at a time', async () => {
      const compiled = await withQueue();

      component.onAcceptAppeal(sampleAppeal);
      component.onRejectAppeal(otherAppeal);
      fixture.detectChanges();

      expect(compiled.querySelectorAll('app-appeal-resolution-form').length).toBe(1);
      expect(cards(compiled)[1].querySelector('app-appeal-resolution-form')).not.toBeNull();
      expect(component.discardOpen()).toBe(false);
    });

    it('asks before discarding a written rationale to open another card', async () => {
      await withQueue();
      component.onAcceptAppeal(sampleAppeal);
      component.draftDirty.set(true);

      component.onRejectAppeal(otherAppeal);

      expect(component.discardOpen()).toBe(true);
      expect(component.openVerdict()?.appeal.appealId).toBe('app-1');

      component.discardAndOpen();

      expect(component.openVerdict()?.appeal.appealId).toBe('app-2');
      expect(component.openVerdict()?.action).toBe('REJECTED');
      expect(component.draftDirty()).toBe(false);
    });

    it('keeps the written rationale when the teacher goes back to it', async () => {
      await withQueue();
      component.onAcceptAppeal(sampleAppeal);
      component.draftDirty.set(true);
      component.onRejectAppeal(otherAppeal);

      component.keepWriting();

      expect(component.openVerdict()?.appeal.appealId).toBe('app-1');
      expect(component.queuedVerdict()).toBeNull();
      expect(component.draftDirty()).toBe(true);
    });

    it('closes the form and gives the focus back to the button that opened it', async () => {
      await withQueue();
      const trigger = document.createElement('button');
      document.body.appendChild(trigger);
      trigger.focus();

      component.onAcceptAppeal(sampleAppeal);
      fixture.detectChanges();
      component.onResolutionCancelled();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.openVerdict()).toBeNull();
      expect(document.activeElement).toBe(trigger);
      trigger.remove();
    });

    it('marks the open verdict on the card buttons', async () => {
      await withQueue();

      component.onRejectAppeal(sampleAppeal);
      fixture.detectChanges();

      expect(component.openActionFor(sampleAppeal)).toBe('REJECTED');
      expect(component.openActionFor(otherAppeal)).toBeNull();
    });
  });

  it('reloads queue and closes the form when the verdict is stored', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
    });

    expect(component.openVerdict()).toBeNull();
    expect(appealsService.reloadCallCount).toBe(1);
  });

  it('closes the form, reads the queue again and warns when the appeal was already resolved', async () => {
    await createComponent(true);
    const warning = vi.spyOn(TestBed.inject(ToastService), 'warning');
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealAlreadyResolved();

    expect(component.openVerdict()).toBeNull();
    expect(appealsService.reloadCallCount).toBe(1);
    expect(warning).toHaveBeenCalledWith(
      'Esta apelación ya fue resuelta. Actualizá la lista para ver el resultado.',
    );
  });

  it('reads the queue again but keeps the form open when the request got no answer', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealNoAnswer();

    expect(component.openVerdict()?.appeal.appealId).toBe('app-1');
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
    component.onTabChange('history');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const row =
      compiled.querySelector('.history-row-pass') ?? compiled.querySelector('.history-row--pass');
    expect(row?.textContent).toContain('Lucas Rojo');
    expect(row?.textContent).toContain('Pasó');
    expect(row?.textContent).toContain('El contexto era de la clase.');
    expect(
      compiled.querySelector('.history-row-status-pass') ??
        compiled.querySelector('.history-row__status--pass'),
    ).not.toBeNull();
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
    component.onTabChange('history');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const blockRow =
      compiled.querySelector('.history-row-block') ?? compiled.querySelector('.history-row--block');
    expect(blockRow?.textContent).toContain('No pasó');
    expect(
      compiled.querySelector('.history-row-status-block') ??
        compiled.querySelector('.history-row__status--block'),
    ).not.toBeNull();
  });

  it('closes the form when the teacher cancels it', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onResolutionCancelled();

    expect(component.openVerdict()).toBeNull();
  });

  // --- Reports Tab Tests (HU 5/3) ---

  it('switches to reports tab and renders empty state when no reports are pending', async () => {
    await createComponent(true);
    component.onTabChange('reports');
    fixture.detectChanges();

    expect(component.activeTab()).toBe('reports');
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('No hay reportes pendientes');
    expect(compiled.textContent).toContain('No hay mensajes denunciados pendientes');
  });

  it('renders reports list when switching to reports tab with pending items', async () => {
    await createComponent(true);
    reportsService.mockValue.set([sampleReport]);
    component.onTabChange('reports');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('1 reporte pendiente');
    expect(compiled.textContent).toContain('Ana Autora');
    expect(compiled.textContent).toContain('Carlos Denunciante');
    expect(compiled.textContent).toContain('Mensaje reportado indebido');
  });

  it('opens report resolution modal with ACCEPTED verdict when onAcceptReport is triggered', async () => {
    await createComponent(true);
    component.onAcceptReport(sampleReport);

    expect(component.isReportResolutionModalOpen()).toBe(true);
    expect(component.selectedReport()).toEqual(sampleReport);
    expect(component.selectedReportAction()).toBe('ACCEPTED');
  });

  it('opens report resolution modal with REJECTED verdict when onRejectReport is triggered', async () => {
    await createComponent(true);
    component.onRejectReport(sampleReport);

    expect(component.isReportResolutionModalOpen()).toBe(true);
    expect(component.selectedReport()).toEqual(sampleReport);
    expect(component.selectedReportAction()).toBe('REJECTED');
  });

  it('reloads reports queue when onReportResolved is triggered', async () => {
    await createComponent(true);
    component.onAcceptReport(sampleReport);

    const resolveResult: ResolveReportResult = {
      incidentId: 'rep-1',
      reportId: 'rep-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-19T14:30:00Z',
    };
    component.onReportResolved(resolveResult);

    expect(component.selectedReport()).toBeNull();
    expect(component.selectedReportAction()).toBeNull();
    expect(reportsService.reloadCallCount).toBe(1);
  });

  it('resets report modal state when onReportModalCancelled is triggered', async () => {
    await createComponent(true);
    component.onRejectReport(sampleReport);

    component.onReportModalCancelled();

    expect(component.selectedReport()).toBeNull();
    expect(component.selectedReportAction()).toBeNull();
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
      expect(heading?.textContent).toContain('Bandeja de Moderación Docente');
      expect(heading?.classList.contains('appeals-inbox__sr-only')).toBe(false);
      expect(root.querySelector('section')?.getAttribute('aria-labelledby')).toBe('inbox-title');
    });

    it('keeps the h2 for screen readers in the compact panel', async () => {
      await createComponent(true, null);
      fixture.componentRef.setInput('compact', true);
      fixture.componentRef.setInput('courseIdInput', 'course-101');
      fixture.detectChanges();

      const heading = (fixture.nativeElement as HTMLElement).querySelector('h2#inbox-title');
      expect(heading?.classList.contains('appeals-inbox-sr-only')).toBe(true);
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

      const tabLabels = (
        typeof component.tabItems === 'function' ? component.tabItems() : component.tabItems
      ).map(item => item.label);

      expect(tabLabels.some(l => l.includes('Apelaciones') || l === 'Pendientes')).toBe(true);
      expect(tabLabels.some(l => l.includes('Reportes'))).toBe(true);
      expect(tabLabels).toContain('Historial');
    });
  });
});
