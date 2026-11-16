import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RegionalFormatService } from '../../../../core/format';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { EnrichedCourseAttempt } from '../../data-access/student-attempts.models';
import {
  AttemptReviewPackage,
  AttemptReviewSession,
} from '../../practical-challenges/data-access/attempt-review-package.models';
import {
  EvaluationStatus,
  EvaluationVerdict,
} from '../../practical-challenges/data-access/practical-challenges.models';
import {
  AttemptReviewDesktopActionComponent,
  ReviewSessionState,
} from '../attempt-review-desktop-action/attempt-review-desktop-action.component';
import { AttemptReviewDrawerComponent } from './attempt-review-drawer.component';

const ATTEMPT: EnrichedCourseAttempt = {
  attemptId: 'att-1',
  studentId: 'stud-1',
  courseId: 'course-1',
  challengeId: 'challenge-1',
  attemptNumber: 2,
  status: 'SUBMITTED',
  startedAt: '2026-10-10T10:00:00Z',
  submittedAt: '2026-10-10T10:30:00Z',
  completedAt: null,
  durationMinutes: 30,
  score: null,
  effectiveScore: null,
  verdict: null,
  late: false,
  closureReason: null,
  studentName: 'Carlos Tevez',
  studentNumber: '10101',
  studentEmail: 'carlos@boca.com',
};

const PACKAGE: AttemptReviewPackage = {
  attemptId: 'att-1',
  studentId: 'stud-1',
  studentName: 'Carlos Tevez',
  studentNumber: '10101',
  attemptNumber: 2,
  challengeId: 'challenge-1',
  challengeTitle: 'Refactor del catálogo',
  submittedSha: '0123456789abcdef0123456789abcdef01234567',
  submittedAt: '2026-10-10T10:30:00Z',
  reviewMode: 'PREVIEW_FRONT',
  archiveAvailable: true,
  correctionAvailable: true,
  files: null,
  filesTruncated: false,
  diff: null,
  tests: null,
  correction: null,
  sql: null,
};

const SESSION: AttemptReviewSession = {
  code: '7KQX-M2XP',
  expiresAt: '2099-01-01T00:00:00Z',
  launchUri: 'tpi-assessment://review?code=7KQX-M2XP',
  downloadUrl: 'https://preview.invalid/desktop-app',
  windowsLaunchCommand: "irm 'https://preview.invalid/review.ps1?code=7KQX-M2XP' | iex",
  unixLaunchCommand: "curl -fsSL 'https://preview.invalid/review.sh?code=7KQX-M2XP' | sh",
};

describe('AttemptReviewDrawerComponent', () => {
  let fixture: ComponentFixture<AttemptReviewDrawerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttemptReviewDrawerComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: RegionalFormatService,
          useValue: {
            dateTime: (value: string): string => `10/10/2026 10:30 (${value})`,
            number: (value: number): string => value.toFixed(2),
          },
        },
      ],
    }).compileComponents();
  });

  function render(state: {
    open?: boolean;
    attempt?: EnrichedCourseAttempt | null;
    reviewPackage?: AttemptReviewPackage | null;
    loading?: boolean;
    error?: unknown;
    reviewSession?: AttemptReviewSession | null;
    reviewSessionState?: ReviewSessionState;
    reviewSessionError?: string | null;
  }): HTMLElement {
    fixture = TestBed.createComponent(AttemptReviewDrawerComponent);
    fixture.componentRef.setInput('open', state.open ?? true);
    fixture.componentRef.setInput('attempt', state.attempt ?? ATTEMPT);
    fixture.componentRef.setInput('challengeTitle', 'Refactor del catálogo');
    fixture.componentRef.setInput('reviewPackage', state.reviewPackage ?? null);
    fixture.componentRef.setInput('loading', state.loading ?? false);
    fixture.componentRef.setInput('error', state.error ?? null);
    fixture.componentRef.setInput('reviewSession', state.reviewSession ?? null);
    fixture.componentRef.setInput('reviewSessionState', state.reviewSessionState ?? 'idle');
    fixture.componentRef.setInput('reviewSessionError', state.reviewSessionError ?? null);
    fixture.detectChanges();
    return elementOf(fixture);
  }

  it('stays closed until the page opens it', () => {
    const root = render({ open: false });
    expect(root.querySelector('generic-drawer .review')).toBeNull();
  });

  it('shows the identity and a busy skeleton while the package loads', () => {
    const root = render({ loading: true });

    const drawer = root.querySelector('generic-drawer');
    expect(drawer).not.toBeNull();
    expect(textOf(root)).toContain('Revisar entrega');
    expect(textOf(root)).toContain('Intento 2 · Carlos Tevez');
    expect(root.querySelector('.review-loading')?.getAttribute('aria-busy')).toBe('true');
    expect(root.querySelectorAll('.review-loading generic-skeleton').length).toBeGreaterThan(0);
    expect(textOf(root)).toContain('Cargando el paquete de revisión...');
  });

  it('shows the package metadata and the short commit when ready', () => {
    const root = render({ reviewPackage: PACKAGE });

    expect(root.querySelector('generic-data-list')).not.toBeNull();
    const text = textOf(root);
    expect(text).toContain('Carlos Tevez');
    expect(text).toContain('Refactor del catálogo');
    expect(text).toContain('Disponible');
    expect(text).not.toContain('Modo de revisión');
    expect(text).not.toContain('Archivo de la entrega');
    expect(text).toContain('Entrega cargada.');
    expect(text).not.toContain('Próxima fase');
    expect(text).not.toContain('próxima fase');

    const sha = root.querySelector('.sha')?.textContent?.trim();
    expect(sha).toBe('0123456');

    const submitted = root.querySelector('time');
    expect(submitted?.getAttribute('datetime')).toBe('2026-10-10T10:30:00Z');
    expect(submitted?.textContent).toContain('10/10/2026 10:30');
  });

  it('renders no section tabs when the backend sends none', () => {
    const root = render({ reviewPackage: PACKAGE });

    expect(root.querySelector('generic-tabs')).toBeNull();
    expect(root.querySelector('[role="tabpanel"]')).toBeNull();
  });

  it('lists the changed files with their status and line counts', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        files: [
          { path: 'src/main.ts', status: 'MODIFIED', additions: 12, deletions: 3 },
          { path: 'src/old.ts', status: 'REMOVED', additions: null, deletions: 40 },
        ],
      },
    });

    const tabs = root.querySelector('generic-tabs');
    expect(tabs?.textContent).toContain('Archivos');
    expect(tabs?.textContent).not.toContain('Diff');

    const table = root.querySelector('generic-table');
    expect(table?.textContent).toContain('src/main.ts');
    expect(table?.textContent).toContain('Modificado');
    expect(table?.textContent).toContain('Eliminado');
    expect(table?.textContent).toContain('+12.00');
    expect(table?.textContent).toContain('-3.00');
    expect(table?.textContent).toContain('-40.00');
    expect(root.querySelector('.line-add')).not.toBeNull();
    expect(root.querySelector('.line-remove')).not.toBeNull();
    expect(textOf(root)).not.toContain('Se muestran los primeros');
  });

  it('says when the file list is empty or truncated', () => {
    const empty = render({ reviewPackage: { ...PACKAGE, files: [] } });
    expect(textOf(empty)).toContain('La entrega no informa archivos.');

    const truncated = render({
      reviewPackage: {
        ...PACKAGE,
        files: [{ path: 'src/main.ts', status: 'ADDED', additions: 1, deletions: 0 }],
        filesTruncated: true,
      },
    });
    expect(textOf(truncated)).toContain('Se muestran los primeros 200 archivos de la entrega.');
  });

  it('summarizes the tests without offering to run them', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        tests: { total: 12, passed: 9, failed: 2, skipped: 1 },
      },
    });

    const text = textOf(root);
    expect(text).toContain('Pruebas');
    expect(text).toContain('Aprobadas');
    expect(text).toContain('Fallidas');
    expect(text).toContain('Omitidas');
    expect(text).toContain(
      'Solo mostramos el resumen que informa la entrega: las pruebas no se ejecutan desde acá.',
    );
    expect(root.querySelector('generic-table')).toBeNull();
  });

  it('shows the correction status, verdict, grade and feedback', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        correction: {
          status: EvaluationStatus.Completed,
          verdict: EvaluationVerdict.Passed,
          quality: 83,
          feedback: ['Buen refactor.', 'Falta un test.'],
        },
      },
    });

    const text = textOf(root);
    expect(text).toContain('Corrección completada');
    expect(text).toContain('Aprobado');
    expect(text).toContain('83.00 / 100');
    expect(text).toContain('Comentarios de la corrección');
    expect(text).toContain('Buen refactor.');
    expect(text).toContain('Falta un test.');
  });

  it('says when the correction has no feedback', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        correction: {
          status: EvaluationStatus.Error,
          verdict: null,
          quality: null,
          feedback: [],
        },
      },
    });

    expect(textOf(root)).toContain('No se pudo evaluar la entrega');
    expect(textOf(root)).toContain('La corrección no incluye comentarios.');
    expect(textOf(root)).toContain('Sin informar');
  });

  it('shows the SQL answer, schema and visible tables as read only', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        sql: {
          answerScript: 'SELECT id FROM alumnos;',
          schema: 'CREATE TABLE alumnos (id int);',
          visibleTables: [
            { name: 'alumnos', columns: ['id', 'nombre'] },
            { name: 'cursos', columns: [] },
          ],
          visibleDataset: { id: 'visible', seed: 'INSERT INTO alumnos VALUES (1);' },
        },
      },
    });

    const text = textOf(root);
    expect(text).toContain(
      'Solo lectura: no se muestran la consulta de referencia ni los datos ocultos.',
    );
    expect(root.querySelectorAll('generic-code-block').length).toBe(3);
    expect(text).toContain('SELECT id FROM alumnos;');
    expect(text).toContain('CREATE TABLE alumnos (id int);');
    expect(text).toContain('Dataset visible');
    expect(text).toContain('INSERT INTO alumnos VALUES (1);');
    expect(root.querySelector('.sql-tables')?.textContent).toContain('alumnos');
    expect(root.querySelector('.sql-columns')?.textContent).toContain('id, nombre');
  });

  it('says when the SQL section has no tables or no answer', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        sql: {
          answerScript: null,
          schema: null,
          visibleTables: [],
          visibleDataset: { id: 'visible', seed: null },
        },
      },
    });

    expect(textOf(root)).toContain('La entrega no incluye el script de respuesta.');
    expect(textOf(root)).toContain('La entrega no informa el dataset visible.');
    expect(textOf(root)).toContain('La entrega no informa tablas visibles.');
    expect(root.querySelector('generic-code-block')).toBeNull();
  });

  it('shows one section panel at a time and follows the tabs', () => {
    const root = render({
      reviewPackage: {
        ...PACKAGE,
        files: [{ path: 'src/main.ts', status: 'ADDED', additions: 1, deletions: 0 }],
        tests: { total: 2, passed: 0, failed: 2, skipped: 0 },
      },
    });

    const panels = root.querySelectorAll<HTMLElement>('.review-panel');
    expect(panels).toHaveLength(2);
    expect(panels[0].hasAttribute('hidden')).toBe(false);
    expect(panels[1].hasAttribute('hidden')).toBe(true);

    const tabs = root.querySelectorAll<HTMLButtonElement>('generic-tabs [role="tab"]');
    expect(tabs).toHaveLength(2);
    tabs[1].click();
    fixture.detectChanges();

    expect(panels[0].hasAttribute('hidden')).toBe(true);
    expect(panels[1].hasAttribute('hidden')).toBe(false);
  });

  it('offers the desktop run only for the preview review modes', () => {
    const preview = render({ reviewPackage: PACKAGE });
    expect(preview.querySelector('app-attempt-review-desktop-action')).not.toBeNull();
    expect(preview.querySelector('app-attempt-review-desktop-action')?.textContent).toContain(
      'Ver ejecución',
    );

    const testsOnly = render({ reviewPackage: { ...PACKAGE, reviewMode: 'TESTS_ONLY' } });
    expect(testsOnly.querySelector('app-attempt-review-desktop-action')).toBeNull();
    expect(textOf(testsOnly)).not.toContain('Ver ejecución');
  });

  it('shows the code, the explicit link and the download link of a ready session', () => {
    const root = render({
      reviewPackage: PACKAGE,
      reviewSession: SESSION,
      reviewSessionState: 'ready',
    });

    const action = root.querySelector('app-attempt-review-desktop-action');
    expect(action?.textContent).toContain('7KQX-M2XP');
    expect(action?.textContent).toContain('Abrir Desktop');
    expect(action?.textContent).toContain('Descargar la entrega');
    expect(action?.textContent).toContain('Intentamos abrir la app de escritorio.');
    expect(
      action?.querySelector('a[href="tpi-assessment://review?code=7KQX-M2XP"]'),
    ).not.toBeNull();
    expect(action?.querySelector('a[href="https://preview.invalid/desktop-app"]')).not.toBeNull();
    expect(action?.querySelector('generic-copy-button')).not.toBeNull();
  });

  it('keeps the manual path and the message when the session failed', () => {
    const root = render({
      reviewPackage: PACKAGE,
      reviewSessionState: 'error',
      reviewSessionError: 'Abrir la ejecución: el servidor tuvo un problema.',
    });

    const action = root.querySelector('app-attempt-review-desktop-action');
    expect(action?.textContent).toContain('No pudimos preparar la ejecución');
    expect(action?.textContent).toContain('Abrir la ejecución: el servidor tuvo un problema.');
    expect(action?.querySelector('generic-callout [role="alert"]')).not.toBeNull();
  });

  it('asks the page for a code and reports an expired one', () => {
    const prepare = vi.fn();
    const expired = vi.fn();
    const root = render({ reviewPackage: PACKAGE });
    fixture.componentInstance.prepareSession.subscribe(prepare);
    fixture.componentInstance.sessionExpired.subscribe(expired);

    root
      .querySelector<HTMLButtonElement>('app-attempt-review-desktop-action generic-button button')
      ?.click();
    expect(prepare).toHaveBeenCalledTimes(1);

    const action = fixture.debugElement.query(By.directive(AttemptReviewDesktopActionComponent))
      .componentInstance as AttemptReviewDesktopActionComponent;
    action.expired.emit();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('shows the failure in place with a retry action, without backend detail', () => {
    const retry = vi.fn();
    const error = new HttpErrorResponse({
      status: 503,
      error: { detail: 'private backend detail' },
    });
    const root = render({ error });
    fixture.componentInstance.retry.subscribe(retry);

    const callout = root.querySelector('generic-callout [role="alert"]');
    expect(callout).not.toBeNull();
    const text = textOf(root);
    expect(text).toContain('No pudimos cargar la entrega');
    expect(text).toContain('El servicio de revisión no está disponible en este momento.');
    expect(text).not.toContain('private backend detail');

    root.querySelector<HTMLButtonElement>('generic-callout button')?.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows its empty state when the attempt has no submission yet', () => {
    const root = render({});

    const empty = root.querySelector('generic-empty-state');
    expect(empty).not.toBeNull();
    expect(textOf(root)).toContain('Todavía no hay una entrega para revisar');
    expect(root.querySelector('generic-data-list')).toBeNull();
  });
});
