import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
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
  let miniProfileMock: {
    get: ReturnType<typeof vi.fn>;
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
          incidentId: 'rep-123',
          reportId: 'rep-123',
          status: 'RESUELTO',
          resolvedAt: '2026-10-19T10:15:00Z',
        } as ResolveReportResult),
      ),
    };
    miniProfileMock = {
      get: vi.fn().mockReturnValue(of({ firstNames: 'Marcos', lastNames: 'Autor' })),
    };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ReportResolutionModalComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ChatReportsService, useValue: reportsServiceMock },
        { provide: MiniProfileService, useValue: miniProfileMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportResolutionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('report', report);
    fixture.componentRef.setInput('action', action);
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
    expect(text).toContain('Resolver reporte');
  });

  it('renders resolve modal title and subtitle', async () => {
    await createComponent('ACCEPTED');
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).toContain('Resolver reporte de mensaje');
    expect(component.confirmButtonVariant()).toBe('primary');
  });

  it('calls resolveReport and emits resolved event on successful submission', async () => {
    await createComponent('ACCEPTED');
    let emittedResult: ResolveReportResult | null = null;
    component.resolved.subscribe(r => (emittedResult = r));

    component.comment.set('Sanción confirmada tras evaluar contexto.');
    component.onSubmit();

    expect(reportsServiceMock.resolveReport).toHaveBeenCalledWith('rep-123', {
      resolution: 'ACCEPTED',
      comment: 'Sanción confirmada tras evaluar contexto.',
      notes: 'Sanción confirmada tras evaluar contexto.',
      resolutionNotes: 'Sanción confirmada tras evaluar contexto.',
    });
    expect(emittedResult).toEqual({
      incidentId: 'rep-123',
      reportId: 'rep-123',
      status: 'RESUELTO',
      resolvedAt: '2026-10-19T10:15:00Z',
    });
    expect(component.open()).toBe(false);
  });

  it('displays error message when resolveReport fails', async () => {
    await createComponent('ACCEPTED');
    reportsServiceMock.resolveReport.mockReturnValue(
      throwError(() => new Error('Error al conectar con el servidor')),
    );

    component.onSubmit();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Error al conectar con el servidor');
    expect(component.isSubmitting()).toBe(false);
  });

  it('emits cancelled event and closes modal when onCancel is called', async () => {
    await createComponent('ACCEPTED');
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    component.onCancel();

    expect(cancelled).toBe(true);
    expect(component.open()).toBe(false);
  });
});
