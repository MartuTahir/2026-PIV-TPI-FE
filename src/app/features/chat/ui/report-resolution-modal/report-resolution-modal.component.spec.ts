import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';
import { ReportResolutionModalComponent } from './report-resolution-modal.component';

describe('ReportResolutionModalComponent', () => {
  let fixture: ComponentFixture<ReportResolutionModalComponent>;
  let component: ReportResolutionModalComponent;
  let reportsServiceMock: {
    resolveReport: ReturnType<typeof vi.fn>;
  };

  const sampleReport: ProfessorReportQueueItem = {
    reportId: 'rep-123',
    messageId: 'msg-456',
    reporterId: 'stu-rep',
    reporterName: 'Carlos Denunciante',
    authorId: 'stu-auth',
    authorName: 'Marcos Autor',
    reportedContent: 'Contenido inapropiado denunciado',
    reasonCategory: 'INAPPROPRIATE_CONTENT',
    reasonComment: 'Falta el respeto al docente',
    reportedAt: '2026-10-19T10:00:00Z',
    status: 'PENDING',
    context: [],
  };

  async function createComponent(
    action: 'ACCEPTED' | 'REJECTED' = 'ACCEPTED',
    report: ProfessorReportQueueItem = sampleReport,
  ): Promise<void> {
    reportsServiceMock = {
      resolveReport: vi.fn().mockReturnValue(
        of({
          reportId: 'rep-123',
          status: action,
          resolvedAt: '2026-10-19T10:15:00Z',
        } as ResolveReportResult),
      ),
    };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ReportResolutionModalComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ChatReportsService, useValue: reportsServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportResolutionModalComponent);
    component = fixture.componentInstance;
    Object.defineProperty(component, 'report', {
      value: () => report,
      configurable: true,
    });
    Object.defineProperty(component, 'action', {
      value: () => action,
      configurable: true,
    });
    component.open.set(true);
    fixture.detectChanges();
  }

  it('renders report summary with author name and reported message content', async () => {
    await createComponent('ACCEPTED');
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).toContain('Marcos Autor');
    expect(text).toContain('Carlos Denunciante');
    expect(text).toContain('Contenido inapropiado denunciado');
    expect(text).toContain('Confirmar sanción');
  });

  it('renders dismiss labels and secondary variant when action is REJECTED', async () => {
    await createComponent('REJECTED');
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).toContain('Desestimar denuncia');
    expect(component.confirmButtonVariant()).toBe('secondary');
  });

  it('calls resolveReport and emits resolved event on successful submission', async () => {
    await createComponent('ACCEPTED');
    let emittedResult: ResolveReportResult | null = null;
    component.resolved.subscribe(r => (emittedResult = r));

    component.comment.set('Sanción confirmada tras revisión');
    fixture.detectChanges();

    component.onSubmit();

    expect(reportsServiceMock.resolveReport).toHaveBeenCalledWith('rep-123', {
      resolution: 'ACCEPTED',
      comment: 'Sanción confirmada tras revisión',
    });
    expect(emittedResult).toEqual({
      reportId: 'rep-123',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-19T10:15:00Z',
    });
    expect(component.open()).toBe(false);
  });

  it('shows error callout when service fails to resolve report', async () => {
    await createComponent('ACCEPTED');
    reportsServiceMock.resolveReport.mockReturnValue(
      throwError(() => new Error('Error al conectar con el servidor')),
    );

    component.onSubmit();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('Error al conectar con el servidor');
    expect(component.isSubmitting()).toBe(false);
    expect(component.open()).toBe(true);
  });

  it('disables submission if comment exceeds 500 characters', async () => {
    await createComponent('ACCEPTED');
    component.comment.set('a'.repeat(501));
    fixture.detectChanges();

    expect(component.isCommentTooLong()).toBe(true);
    expect(component.isFormValid()).toBe(false);

    component.onSubmit();
    expect(reportsServiceMock.resolveReport).not.toHaveBeenCalled();
  });

  it('does not submit when action or report are null', async () => {
    await createComponent('ACCEPTED');
    Object.defineProperty(component, 'report', {
      value: () => null,
      configurable: true,
    });
    component.onSubmit();
    expect(reportsServiceMock.resolveReport).not.toHaveBeenCalled();

    Object.defineProperty(component, 'report', {
      value: () => sampleReport,
      configurable: true,
    });
    Object.defineProperty(component, 'action', {
      value: () => null,
      configurable: true,
    });
    component.onSubmit();
    expect(reportsServiceMock.resolveReport).not.toHaveBeenCalled();
  });

  it('emits cancelled event and closes modal when onCancel is called', async () => {
    await createComponent('ACCEPTED');
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => (cancelledEmitted = true));

    component.onCancel();

    expect(cancelledEmitted).toBe(true);
    expect(component.open()).toBe(false);
  });
});
