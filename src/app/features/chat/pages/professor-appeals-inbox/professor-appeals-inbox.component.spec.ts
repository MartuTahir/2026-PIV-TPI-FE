import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpResourceRef } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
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
  resolveAppeal = (): unknown => of({});

  getAppealsResource(): HttpResourceRef<AppealQueueItem[] | undefined> {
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

  it('resets selected state when modal cancellation is received', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onResolutionModalCancelled();

    expect(component.selectedAppeal()).toBeNull();
    expect(component.selectedAction()).toBeNull();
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
});
