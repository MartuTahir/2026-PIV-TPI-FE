import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { SystemSettingsService } from '../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeStatistics } from '../../../../core/models/sandbox-execution.model';
import { ExecutionSummaryComponent, SummaryState } from './execution-summary.component';

const STATISTICS: ChallengeStatistics = {
  testsRepo: 'owner/repo',
  testsPath: 'tests',
  totalSubmissions: 31,
  gradedSubmissions: 25,
  approvedSubmissions: 18,
  approvalRate: 0.72,
  averageScore: 71.4,
  resultsScanned: 25,
  resultsWindow: 1000,
  mostFailedTests: [
    {
      className: 'CartTest',
      methodName: 'appliesDiscountOnlyOnce',
      suite: 'CartTest',
      failureCount: 9,
    },
    {
      className: 'CartTest',
      methodName: 'rejectsNegativeQuantity',
      suite: 'CartTest',
      failureCount: 5,
    },
  ],
};

describe('ExecutionSummaryComponent', () => {
  let fixture: ComponentFixture<ExecutionSummaryComponent>;
  let element: HTMLElement;

  function render(state: SummaryState, statistics: ChallengeStatistics | null = null): void {
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('statistics', statistics);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
      ],
    });
    fixture = TestBed.createComponent(ExecutionSummaryComponent);
    element = fixture.nativeElement as HTMLElement;
  });

  it('shows the graded submissions and says the ones in progress are left out', () => {
    render('ready', STATISTICS);

    const text = element.textContent ?? '';
    expect(text).toContain('Entregas corregidas');
    expect(text).toContain('25');
    expect(text).toContain('31 recibidas en total; las que siguen en curso no se cuentan.');
  });

  it('shows the approval rate over the graded submissions', () => {
    render('ready', STATISTICS);

    const text = element.textContent ?? '';
    expect(text).toContain('Tasa de aprobación');
    expect(text).toContain('72 %');
    expect(text).toContain('Aprobadas sobre corregidas.');
  });

  it('shows no rate, and says why, while nothing is graded yet', () => {
    render('ready', { ...STATISTICS, gradedSubmissions: 0, approvalRate: null });

    const text = element.textContent ?? '';
    expect(text).not.toContain('NaN');
    expect(text).toContain('Todavía no hay entregas corregidas.');
  });

  it('tells that the most failed tests only cover the last window of results', () => {
    render('ready', { ...STATISTICS, resultsScanned: 1000 });

    expect(element.textContent).toContain(
      'Las pruebas más falladas se calculan solo con los últimos 1000 resultados corregidos.',
    );
  });

  it('tells how many results were counted while they are fewer than the window', () => {
    render('ready', STATISTICS);

    expect(element.textContent).toContain(
      'Las pruebas más falladas se calculan con los 25 resultados corregidos (la ventana máxima es de 1000).',
    );
  });

  it('lists the most failed tests with how many times each failed', () => {
    render('ready', STATISTICS);

    const text = element.textContent ?? '';
    expect(text).toContain('Pruebas más falladas');
    expect(text).toContain('appliesDiscountOnlyOnce');
    expect(text).toContain('9 fallas');
  });

  it('says so when no test has failed', () => {
    render('ready', { ...STATISTICS, mostFailedTests: [] });

    expect(element.textContent).toContain('Ninguna prueba falló todavía.');
  });

  it('groups the figures for assistive technology', () => {
    render('ready', STATISTICS);

    expect(element.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Cifras del desafío',
    );
  });

  it('marks itself busy and announces the load while it loads', () => {
    render('loading');

    expect(element.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Cargando el resumen…');
  });

  it('explains a challenge without a tests repository', () => {
    render('unavailable');

    expect(element.textContent).toContain('todavía no tiene un repositorio de pruebas');
  });

  it('explains a refusal without offering a retry', () => {
    render('forbidden');

    expect(element.textContent).toContain('No tenés permiso para ver el resumen de este desafío.');
    expect(element.querySelector('button')).toBeNull();
  });

  it('offers to retry when the summary fails, and says the table still works', () => {
    render('error');
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);

    element.querySelector('button')?.click();

    expect(element.textContent).toContain('La tabla de ejecuciones sigue disponible.');
    expect(retries).toBe(1);
  });
});
