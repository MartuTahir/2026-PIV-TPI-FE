import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ProfessorReportQueueItem } from '../../data-access/chat-reports.models';
import { ReportCardComponent } from './report-card.component';

describe('ReportCardComponent', () => {
  let fixture: ComponentFixture<ReportCardComponent>;
  let component: ReportCardComponent;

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
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ReportCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportCardComponent);
    component = fixture.componentInstance;
    Object.defineProperty(component, 'report', {
      value: () => report,
      configurable: true,
    });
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

  it('emits accept event when Confirmar sanción button is clicked', async () => {
    await createComponent();
    let emittedReport: ProfessorReportQueueItem | null = null;
    component.accept.subscribe(r => (emittedReport = r));

    component.onAccept();

    expect(emittedReport).toEqual(mockReport);
  });

  it('emits reject event when Desestimar denuncia button is clicked', async () => {
    await createComponent();
    let emittedReport: ProfessorReportQueueItem | null = null;
    component.reject.subscribe(r => (emittedReport = r));

    component.onReject();

    expect(emittedReport).toEqual(mockReport);
  });
});
