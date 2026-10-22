import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { SystemSettingsService } from '../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SandboxExecution } from '../../../../core/models/sandbox-execution.model';
import { ExecutionTableComponent, RegradeRequest } from './execution-table.component';

function execution(overrides: Partial<SandboxExecution> = {}): SandboxExecution {
  return {
    id: 'exec-1',
    attemptId: 'attempt-01',
    challengeId: 'challenge-1',
    status: 'COMPLETED',
    queuedAt: '2026-10-20T14:00:00Z',
    finishedAt: '2026-10-20T14:01:05Z',
    errorCause: null,
    regradeCount: 0,
    regradable: false,
    ...overrides,
  };
}

const COMPLETED = execution();
const RUNNING = execution({
  id: 'exec-2',
  attemptId: 'attempt-02',
  status: 'RUNNING',
  finishedAt: null,
});
const FAILED = execution({
  id: 'exec-3',
  attemptId: 'attempt-03',
  status: 'INTERNAL_ERROR',
  finishedAt: '2026-10-20T14:00:48Z',
  errorCause: 'download_failed',
  regradeCount: 1,
  regradable: true,
});
const FAILED_NOT_REGRADABLE = execution({
  id: 'exec-4',
  attemptId: 'attempt-04',
  status: 'INTERNAL_ERROR',
  errorCause: 'something_new',
  regradable: false,
});
const COMPLETED_BUT_FLAGGED = execution({
  id: 'exec-5',
  attemptId: 'attempt-05',
  status: 'COMPLETED',
  regradable: true,
});

describe('ExecutionTableComponent', () => {
  let fixture: ComponentFixture<ExecutionTableComponent>;
  let element: HTMLElement;

  function render(
    executions: readonly SandboxExecution[],
    regradingId: string | null = null,
  ): void {
    fixture.componentRef.setInput('executions', executions);
    fixture.componentRef.setInput('regradingId', regradingId);
    fixture.detectChanges();
  }

  function rowOf(attempt: string): HTMLElement {
    const row = Array.from(element.querySelectorAll('tbody tr')).find(candidate =>
      candidate.textContent?.includes(attempt),
    );
    if (!row) throw new Error(`no row for ${attempt}`);
    return row as HTMLElement;
  }

  function regradeButtons(): HTMLElement[] {
    return Array.from(element.querySelectorAll<HTMLElement>('generic-button'));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
      ],
    });
    fixture = TestBed.createComponent(ExecutionTableComponent);
    fixture.componentRef.setInput('challengeTitle', 'Carrito de compras');
    element = fixture.nativeElement as HTMLElement;
  });

  it('names the table after the challenge, for assistive technology', () => {
    render([COMPLETED]);

    expect(element.querySelector('caption')?.textContent).toContain(
      'Ejecuciones del desafío Carrito de compras',
    );
  });

  it('shows one row per execution with attempt, challenge, status, duration and date', () => {
    render([COMPLETED, RUNNING]);

    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
    const text = rowOf('attempt-01').textContent ?? '';
    expect(text).toContain('Carrito de compras');
    expect(text).toContain('Corregida');
    expect(text).toContain('1 min 5 s');
    expect(text).toContain('20/10/2026');
  });

  it('says in text that an execution is not finished instead of leaving the cell blank', () => {
    render([RUNNING]);

    const row = rowOf('attempt-02');
    expect(row.textContent).toContain('Corriendo');
    expect(row.textContent).toContain('Todavía no terminó');
  });

  it('shows the cause of an INTERNAL_ERROR in plain language, never the raw code', () => {
    render([FAILED, FAILED_NOT_REGRADABLE]);

    expect(rowOf('attempt-03').textContent).toContain(
      'No se pudo descargar el código o las pruebas.',
    );
    expect(rowOf('attempt-03').textContent).not.toContain('download_failed');
    expect(rowOf('attempt-04').textContent).toContain('Falló por un motivo interno del sistema.');
    expect(rowOf('attempt-04').textContent).not.toContain('something_new');
  });

  it('counts how many times an execution was graded again', () => {
    render([FAILED]);

    expect(rowOf('attempt-03').textContent).toMatch(/Error del sistema[\s\S]*\b1\b/);
  });

  it('offers «Volver a corregir» only on an INTERNAL_ERROR that can run again', () => {
    render([COMPLETED, RUNNING, FAILED, FAILED_NOT_REGRADABLE, COMPLETED_BUT_FLAGGED]);

    expect(regradeButtons()).toHaveLength(1);
    expect(rowOf('attempt-03').textContent).toContain('Volver a corregir');
  });

  it('names the action after the attempt it acts on', () => {
    render([FAILED]);

    const label = regradeButtons()[0].querySelector('button')?.getAttribute('aria-label');
    expect(label).toBe('Volver a corregir la ejecución del intento attempt-03');
  });

  it('asks for the regrade with the execution and the button to give the focus back to', () => {
    render([FAILED]);
    const requests: RegradeRequest[] = [];
    fixture.componentInstance.regradeRequested.subscribe(request => requests.push(request));

    regradeButtons()[0].querySelector('button')?.click();

    expect(requests).toHaveLength(1);
    expect(requests[0].execution).toEqual(FAILED);
    expect(typeof requests[0].trigger.focus).toBe('function');
  });

  it('disables the action of the execution in flight and says it is grading', () => {
    render([FAILED], 'exec-3');

    const button = regradeButtons()[0].querySelector('button');
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain('Corrigiendo…');
  });

  it('warns, next to the action, that the Motor may have closed an old correction', () => {
    render([FAILED]);

    expect(rowOf('attempt-03').textContent).toContain('Pasó más de una hora');
  });

  it('does not warn about a recent correction', () => {
    render([execution({ ...FAILED, queuedAt: new Date().toISOString(), finishedAt: null })]);

    expect(rowOf('attempt-03').textContent).not.toContain('Pasó más de una hora');
  });

  it('does not warn on a row that has no regrade action', () => {
    render([COMPLETED]);

    expect(element.textContent).not.toContain('Pasó más de una hora');
  });

  it('lets the wide table scroll inside a focusable, named region', () => {
    render([COMPLETED]);

    const region = element.querySelector('[role="region"]');
    expect(region?.getAttribute('tabindex')).toBe('0');
    expect(region?.getAttribute('aria-label')).toBe('Tabla de ejecuciones');
  });
});
