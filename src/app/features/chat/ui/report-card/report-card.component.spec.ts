import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type { ProfessorReportQueueItem } from '../../data-access/chat-reports.models';
import { ReportCardComponent } from './report-card.component';

describe('ReportCardComponent', () => {
  let fixture: ComponentFixture<ReportCardComponent>;
  let component: ReportCardComponent;
  let reportsServiceMock: { getIncidentDetail: ReturnType<typeof vi.fn> };
  let miniProfileMock: { get: ReturnType<typeof vi.fn> };

  const mockReport: ProfessorReportQueueItem = {
    reportId: 'rep-1',
    messageId: 'msg-1',
    reporterId: 'user-reporter',
    reporterName: 'Carlos Reportero',
    authorId: 'user-author',
    authorName: 'Ana Autora',
    reportedContent: 'Este es un mensaje ofensivo de prueba',
    reasonCategory: 'HARASSMENT',
    reasonComment: 'Me insultó en la sala pública',
    reportedAt: '2026-10-19T14:30:00Z',
    status: 'PENDING',
    llmEvaluation: {
      decision: 'BLOCK',
      severity: 'HIGH',
      category: 'TOXICITY',
    },
    context: [
      { position: -2, senderName: 'Juan Pérez', text: 'Hola a todos' },
      { position: -1, senderName: 'Ana Autora', text: 'Previo al insulto' },
    ],
  };

  async function createComponent(report: ProfessorReportQueueItem = mockReport): Promise<void> {
    reportsServiceMock = {
      getIncidentDetail: vi.fn().mockReturnValue(of({})),
    };
    miniProfileMock = {
      get: vi.fn().mockReturnValue(of({ firstNames: 'Ana', lastNames: 'Autora' })),
    };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ReportCardComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ChatReportsService, useValue: reportsServiceMock },
        { provide: MiniProfileService, useValue: miniProfileMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('report', report);
    fixture.detectChanges();
  }

  it('renders author, reporter and reported message content', async () => {
    await createComponent();
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).toContain('Ana Autora');
    expect(text).toContain('Carlos Reportero');
    expect(text).toContain('Este es un mensaje ofensivo de prueba');
    expect(text).toContain('Me insultó en la sala pública');
  });

  it('renders AI diagnostic badges when llmEvaluation is present', async () => {
    await createComponent();
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).toContain('IA: BLOCK');
    expect(text).toContain('Severidad Alta');
  });

  it('renders without error when llmEvaluation is omitted', async () => {
    const reportWithoutLlm: ProfessorReportQueueItem = {
      ...mockReport,
      llmEvaluation: undefined,
    };
    await createComponent(reportWithoutLlm);
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent;

    expect(text).not.toContain('IA:');
    expect(text).toContain('Ana Autora');
  });

  it('toggles adjacent context visor and renders context items', async () => {
    await createComponent();
    expect(component.isContextExpanded()).toBe(false);

    component.toggleContext();
    fixture.detectChanges();

    expect(component.isContextExpanded()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    const contextBody = compiled.querySelector('.report-card-context-body');
    expect(contextBody).not.toBeNull();
    expect(contextBody?.textContent).toContain('Juan Pérez');
    expect(contextBody?.textContent).toContain('Previo al insulto');

    component.toggleContext();
    fixture.detectChanges();
    expect(component.isContextExpanded()).toBe(false);
  });

  it('renders empty context message when context array is empty and expanded', async () => {
    const reportEmptyContext: ProfessorReportQueueItem = {
      ...mockReport,
      context: [],
    };
    await createComponent(reportEmptyContext);
    component.toggleContext();
    fixture.detectChanges();

    expect(component.isContextExpanded()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    const contextBody = compiled.querySelector('.report-card-context-body');
    expect(contextBody).not.toBeNull();
    expect(contextBody?.textContent).toContain('No hay mensajes previos registrados');
  });

  it('emits resolve event when onResolve is called', async () => {
    await createComponent();
    let emittedReport: ProfessorReportQueueItem | undefined;
    component.resolve.subscribe(r => {
      emittedReport = r;
    });

    component.onResolve();

    expect(emittedReport?.reportId).toBe(mockReport.reportId);
  });

  it('emits accept event when onAccept is called', async () => {
    await createComponent();
    let emittedReport: ProfessorReportQueueItem | undefined;
    component.accept.subscribe(r => {
      emittedReport = r;
    });

    component.onAccept();

    expect(emittedReport?.reportId).toBe(mockReport.reportId);
  });

  it('emits reject event when onReject is called', async () => {
    await createComponent();
    let emittedReport: ProfessorReportQueueItem | undefined;
    component.reject.subscribe(r => {
      emittedReport = r;
    });

    component.onReject();

    expect(emittedReport?.reportId).toBe(mockReport.reportId);
  });

  it('does not fetch incident detail on initialization (avoids N+1 and BR-02 audit rows)', async () => {
    await createComponent();
    fixture.componentRef.setInput('courseId', 'course-123');
    fixture.detectChanges();

    expect(reportsServiceMock.getIncidentDetail).not.toHaveBeenCalled();
  });

  it('fetches incident detail lazily when onResolve is called with courseId', async () => {
    await createComponent();
    fixture.componentRef.setInput('courseId', 'course-123');
    reportsServiceMock.getIncidentDetail.mockReturnValue(
      of({
        originMessage: {
          content: 'Mensaje real recuperado del backend',
          authorId: 'author-uuid-1',
          authorRole: 'PROFESSOR',
        },
      }),
    );

    let emittedReport: ProfessorReportQueueItem | undefined;
    component.resolve.subscribe(r => {
      emittedReport = r;
    });

    component.onResolve();

    expect(reportsServiceMock.getIncidentDetail).toHaveBeenCalledWith('course-123', 'rep-1');
    expect(emittedReport?.reportedContent).toBe('Mensaje real recuperado del backend');
  });
});
