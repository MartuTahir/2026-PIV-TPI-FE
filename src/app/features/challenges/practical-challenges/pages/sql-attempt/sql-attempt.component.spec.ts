import { Component, input, model, output } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { authInterceptor } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { SqlAttemptViewWire } from '../../data-access/sql-attempt.models';
import { MonacoEditorComponent } from '../../ui/monaco/monaco-editor.component';

import { SQL_AUTOSAVE_DELAY_MS, SqlAttemptComponent } from './sql-attempt.component';

const ATTEMPT = 'sql-1';
const BASE = `/api/practical-challenge/attempts/${ATTEMPT}`;

/** Monaco does not run in the test DOM: this stands in with the same inputs and outputs. */
@Component({ selector: 'app-monaco-editor', template: '' })
class EditorStub {
  readonly value = model('');
  readonly language = input('plaintext');
  readonly readOnly = input(false);
  readonly ariaLabel = input('');
  readonly escapeLeaves = input(false);
  readonly runOnCtrlEnter = input(false);
  readonly escapePressed = output<void>();
  readonly runShortcut = output<void>();
}

const view = (overrides: Partial<SqlAttemptViewWire> = {}): SqlAttemptViewWire => ({
  attempt_id: ATTEMPT,
  challenge_id: 'c-1',
  title: 'Empleados',
  statement: 'Devolvé los empleados',
  kind: 'QUERY',
  schema: 'CREATE TABLE employee (id INT);',
  visible_dataset: { id: 'visible', seed: 'INSERT INTO employee VALUES (1);' },
  starter: '-- Escribí tu consulta\nSELECT\n',
  sql: 'SELECT 1',
  revision: 1,
  saved_at: '2026-10-22T10:00:00Z',
  status: 'IN_PROGRESS',
  deadline: null,
  submitted_at: null,
  limits: { max_script_chars: 40, max_run_rows: 200, run_timeout_ms: 3000, runs_per_minute: 30 },
  ...overrides,
});

const problem = (slug: string, status: number, extra: Record<string, unknown> = {}): object => ({
  type: `https://tpi.utn.frc/errors/${slug}`,
  status,
  title: slug,
  ...extra,
});

const graded = {
  attempt_id: ATTEMPT,
  status: 'GRADED',
  quality: 33.33,
  submitted_at: '2026-10-22T14:03:10Z',
  items: [
    {
      item_id: 'visible',
      correct: false,
      feedback: {
        verdict: 'DIFFERS',
        message: 'the number of rows differs',
        expected: { columns: ['e'], rows: [['Carla']], total_rows: 1, truncated: false },
        actual: {
          columns: ['e'],
          rows: [['Carla'], ['Diego']],
          total_rows: 2,
          truncated: false,
        },
      },
    },
    { item_id: 'hidden-1', correct: false, feedback: { verdict: 'DIFFERS' } },
    { item_id: 'hidden-2', correct: true, feedback: { verdict: 'MATCH' } },
  ],
};

describe('SqlAttemptComponent', () => {
  let fixture: ComponentFixture<SqlAttemptComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SqlAttemptComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    TestBed.overrideComponent(SqlAttemptComponent, {
      remove: { imports: [MonacoEditorComponent] },
      add: { imports: [EditorStub] },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SqlAttemptComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    http.verify();
  });

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 4; round++) {
      fixture.detectChanges();
      await Promise.resolve();
    }
    fixture.detectChanges();
  };

  const load = async (wire: SqlAttemptViewWire = view()): Promise<void> => {
    fixture.detectChanges();
    http.expectOne(`${BASE}/sql`).flush(wire);
    await settle();
  };

  const editor = (): EditorStub =>
    fixture.debugElement.query(By.directive(EditorStub)).componentInstance as EditorStub;

  const buttonWithText = (text: string): HTMLButtonElement => {
    const button = Array.from(
      elementOf(fixture).querySelectorAll<HTMLButtonElement>('button'),
    ).find(element => element.textContent?.includes(text));
    if (!button) throw new Error(`No button with text ${text}`);
    return button;
  };

  const ok = {
    status: 'OK',
    columns: ['employee', 'department'],
    rows: [
      ['Carla', 'HR'],
      ['Ana', null],
    ],
    row_count: 2,
    truncated: false,
    duration_ms: 14,
  };

  it('opens the editor with the saved script, or with the starter when none was saved', async () => {
    await load(view({ sql: null, saved_at: null, revision: 0 }));

    expect(editor().value()).toBe('-- Escribí tu consulta\nSELECT\n');
    expect(editor().language()).toBe('sql');
    expect(textOf(fixture)).toContain('CREATE TABLE employee');
    expect(textOf(fixture)).toContain('Devolvé los empleados');
  });

  it('runs the script, shows the rows with their count and time, and frees the button', async () => {
    await load();

    buttonWithText('Probar').click();
    await settle();
    expect(buttonWithText('Probando').disabled).toBe(true);
    const run = http.expectOne(`${BASE}/sql/run`);
    expect(run.request.body).toEqual({ sql: 'SELECT 1' });
    run.flush(ok);
    await settle();

    expect(textOf(fixture)).toContain('2 filas · 14 ms');
    expect(textOf(fixture)).toContain('Resultado de tu consulta');
    expect(textOf(fixture)).toContain('Carla');
    expect(textOf(fixture)).toContain('NULL');
    expect(buttonWithText('Probar').disabled).toBe(false);
  });

  it('labels the result of a data or definition script as the state it leaves', async () => {
    await load(view({ kind: 'DML' }));

    expect(textOf(fixture)).toContain('Estado que deja tu script');
  });

  it('warns that the result was cut', async () => {
    await load();

    buttonWithText('Probar').click();
    http.expectOne(`${BASE}/sql/run`).flush({ ...ok, truncated: true });
    await settle();

    expect(textOf(fixture)).toContain('Resultado recortado');
  });

  it.each([
    ['REJECTED', 'El script no está permitido'],
    ['SCRIPT_ERROR', 'El script tiene un error'],
    ['TIMEOUT', 'El script tardó demasiado'],
    ['MEMORY', 'El script usó demasiada memoria'],
  ])('explains a %s run and keeps the message of the server', async (kind, title) => {
    await load();

    buttonWithText('Probar').click();
    http.expectOne(`${BASE}/sql/run`).flush({
      status: 'ERROR',
      duration_ms: 6,
      error: { kind, message: 'Table "nowhere" not found' },
    });
    await settle();

    expect(textOf(fixture)).toContain(title);
    expect(textOf(fixture)).toContain('Mensaje del servidor:');
    expect(textOf(fixture)).toContain('Table "nowhere" not found');
  });

  it('counts down a rate limit, keeps the button off and announces when it ends', async () => {
    await load();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });

    buttonWithText('Probar').click();
    http
      .expectOne(`${BASE}/sql/run`)
      .flush(problem('sql-rate-limited', 429, { retry_after_seconds: 3 }), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Probaste demasiadas veces');
    expect(textOf(fixture)).toContain('en 3 segundos');
    expect(buttonWithText('Probar').disabled).toBe(true);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('en 2 segundos');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(buttonWithText('Probar').disabled).toBe(false);
    expect(textOf(fixture)).toContain('Ya podés volver a probar tu script.');
  });

  it('says the service is busy, that nothing ran, and offers to retry', async () => {
    await load();

    buttonWithText('Probar').click();
    http
      .expectOne(`${BASE}/sql/run`)
      .flush(problem('sql-busy', 503), { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(textOf(fixture)).toContain('El servicio está ocupado');
    expect(textOf(fixture)).toContain('No se ejecutó nada');

    buttonWithText('Reintentar').click();
    http.expectOne(`${BASE}/sql/run`).flush(ok);
    await settle();
    expect(textOf(fixture)).toContain('2 filas');
  });

  it('does not let a script with nothing but comments run', async () => {
    await load(view({ sql: '-- nada todavía' }));

    expect(buttonWithText('Probar').disabled).toBe(true);
    expect(textOf(fixture)).toContain('Escribí tu script para poder probarlo.');
  });

  it('blocks run and submit when the script is longer than the server accepts', async () => {
    await load(view({ sql: 'SELECT '.repeat(10) }));

    expect(buttonWithText('Probar').disabled).toBe(true);
    expect(buttonWithText('Entregar').disabled).toBe(true);
    expect(textOf(fixture)).toContain('te pasaste del máximo');
  });

  it('autosaves the script with its revision, in the answer endpoint', async () => {
    await load();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    editor().value.set('SELECT 2');
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Cambios sin guardar');
    vi.advanceTimersByTime(SQL_AUTOSAVE_DELAY_MS);

    const save = http.expectOne(`${BASE}/answer`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ revision: 1, sql: 'SELECT 2' });
    save.flush({ revision: 2, saved_at: '2026-10-22T10:01:00Z' });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Script guardado.');
  });

  it('reports a save made from another tab and locks the editor', async () => {
    await load();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    editor().value.set('SELECT 2');
    vi.advanceTimersByTime(SQL_AUTOSAVE_DELAY_MS);
    http
      .expectOne(`${BASE}/answer`)
      .flush(problem('stale-answer', 409), { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Hay una versión más nueva');
    expect(editor().readOnly()).toBe(true);
  });

  it('asks for confirmation, submits and shows the grade with a verdict per dataset', async () => {
    await load();

    buttonWithText('Entregar').click();
    await settle();
    expect(textOf(fixture)).toContain('¿Entregar tu script?');
    buttonWithText('Sí, entregar').click();
    await settle();
    http.expectOne(`${BASE}/answer/submit`).flush(graded);
    await settle();

    const text = textOf(fixture);
    expect(text).toContain('Nota: 33.33 de 100');
    expect(text).toContain('Datos de ejemplo');
    expect(text).toContain('Esperado');
    expect(text).toContain('Obtenido');
    expect(text).toContain('Sobra en tu resultado');
    expect(text).toContain('Datos ocultos 1');
    expect(text).toContain('Datos ocultos 2');
    expect(editor().readOnly()).toBe(true);
    expect(buttonWithText('Probar').disabled).toBe(true);
  });

  it('shows hidden datasets with the verdict alone, with no table or server detail', async () => {
    await load(view({ status: 'SUBMITTED', submitted_at: '2026-10-22T14:03:10Z' }));
    http.expectOne(`${BASE}/inline/result`).flush(graded);
    await settle();

    expect(elementOf(fixture).querySelectorAll('app-sql-result-table').length).toBe(2);
    expect(textOf(fixture)).not.toContain('differs on a hidden dataset');
  });

  it('opens a submitted attempt read only and reads its result', async () => {
    await load(view({ status: 'SUBMITTED', submitted_at: '2026-10-22T14:03:10Z' }));

    expect(editor().readOnly()).toBe(true);
    expect(buttonWithText('Probar').disabled).toBe(true);
    expect(buttonWithText('Entregar').disabled).toBe(true);
    expect(textOf(fixture)).toContain(
      'El intento ya no acepta cambios, así que no se puede probar.',
    );

    http.expectOne(`${BASE}/inline/result`).flush(graded);
    await settle();
    expect(textOf(fixture)).toContain('Nota: 33.33 de 100');
  });

  it('says the submit failed because the service is busy and keeps the attempt open', async () => {
    await load();

    buttonWithText('Entregar').click();
    await settle();
    buttonWithText('Sí, entregar').click();
    await settle();
    http
      .expectOne(`${BASE}/answer/submit`)
      .flush(problem('sql-busy', 503), { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(textOf(fixture)).toContain('No se pudo entregar');
    expect(textOf(fixture)).toContain('tu intento sigue abierto');
    expect(buttonWithText('Entregar').disabled).toBe(false);
  });

  it('explains that SQL challenges are switched off', async () => {
    fixture.detectChanges();
    http
      .expectOne(`${BASE}/sql`)
      .flush(problem('unsupported-language', 422), { status: 422, statusText: 'Unprocessable' });
    await settle();

    expect(textOf(fixture)).toContain('Los desafíos SQL no están habilitados');
  });
});
