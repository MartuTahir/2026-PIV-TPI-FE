import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { CalibrationRun } from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import { GoldenSetRunsPageComponent } from './golden-set-runs-page.component';

interface ResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: ResourceState<T>): FakeResource<T> {
  const fake: FakeResource<T> = {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const RUNS: CalibrationRun[] = [
  { id: 'run-1', state: 'PASSED', mae: 2.1, createdAt: '2026-10-04T12:00:00Z' },
  { id: 'run-2', state: 'FAILED', mae: 5.8, createdAt: '2026-10-04T13:30:00Z' },
];

interface SetupResult {
  fixture: ComponentFixture<GoldenSetRunsPageComponent>;
  component: GoldenSetRunsPageComponent;
  startMock: ReturnType<typeof vi.fn>;
  startSubject: Subject<unknown>;
  getRunMock: ReturnType<typeof vi.fn>;
  runsResource: FakeResource<unknown>;
}

function setup(overrides?: { runs?: ResourceState<unknown> }): SetupResult {
  const startSubject = new Subject<unknown>();
  const startMock = vi.fn(() => startSubject.asObservable());
  const getRunMock = vi.fn(() => new Subject<unknown>().asObservable());
  const runsResource = stubResource<unknown>(overrides?.runs ?? { value: RUNS });

  TestBed.configureTestingModule({
    imports: [GoldenSetRunsPageComponent],
    providers: [
      provideSwitchableI18n(),
      {
        provide: CalibrationRunsService,
        useValue: {
          runsResource: (): HttpResourceRef<unknown> =>
            runsResource as unknown as HttpResourceRef<unknown>,
          startRun: startMock,
          getRun: getRunMock,
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(GoldenSetRunsPageComponent);
  const component = fixture.componentInstance;
  fixture.detectChanges();

  return { fixture, component, startMock, startSubject, getRunMock, runsResource };
}

function host(fixture: ComponentFixture<GoldenSetRunsPageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function startButton(fixture: ComponentFixture<GoldenSetRunsPageComponent>): HTMLButtonElement {
  return Array.from(host(fixture).querySelectorAll('button')).find(button =>
    button.textContent?.includes('Iniciar calibración'),
  )!;
}

describe('GoldenSetRunsPageComponent', () => {
  it('names the page with its only level 1 heading', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const levelOne = host(fixture).querySelectorAll('[aria-level="1"], h1');

    // THEN
    expect(levelOne.length).toBe(1);
    expect(levelOne[0].textContent?.trim()).toBe('Corridas de calibración');
  });

  it('labels the runs section with a visually hidden level 2 heading', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const runsHeading = host(fixture).querySelector('h2#h-runs');

    // THEN
    expect(runsHeading?.classList.contains('tpi-sr-only')).toBe(true);
    expect(runsHeading?.textContent?.trim()).toBe('Corridas');
  });

  it('opens the detail of the run of the row whose action was clicked', () => {
    // GIVEN
    const { fixture, getRunMock } = setup();
    const detailButtons = Array.from(
      host(fixture).querySelectorAll<HTMLButtonElement>('.runs-table tbody tr button'),
    ).filter(button => button.textContent?.trim() === 'Ver detalle');
    expect(detailButtons.length).toBe(2);

    // WHEN
    detailButtons[1].click();

    // THEN
    expect(getRunMock).toHaveBeenCalledWith('run-2');
  });

  it('names each row action after its run, starting with the visible text', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const names = Array.from(
      host(fixture).querySelectorAll<HTMLButtonElement>('.runs-table tbody tr button'),
    ).map(button => button.getAttribute('aria-label') ?? '');

    // THEN: each name is unique and begins with "Ver detalle" (WCAG 2.5.3)
    expect(names.length).toBe(2);
    expect(new Set(names).size).toBe(2);
    expect(names.every(name => name.startsWith('Ver detalle de la corrida del '))).toBe(true);
  });

  it('renders one row per run', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelectorAll('.runs-table tbody tr').length).toBe(RUNS.length);
    expect(host(fixture).textContent).toContain('Aprobado');
    expect(host(fixture).textContent).toContain('Desaprobado');
  });

  it('shows a skeleton, announced as loading, while the runs load', () => {
    const { fixture } = setup({ runs: { isLoading: true } });

    expect(host(fixture).querySelector('generic-skeleton')).not.toBeNull();
    expect(host(fixture).querySelector('p.tpi-sr-only[role="status"]')?.textContent?.trim()).toBe(
      'Cargando corridas…',
    );
    expect(host(fixture).querySelector('.runs-table')).toBeNull();
  });

  it('shows a retry that reloads the runs when the query fails', () => {
    const { fixture, runsResource } = setup({
      runs: {
        error: new HttpErrorResponse({ status: 500, error: { detail: 'worker secret' } }),
      },
    });

    expect(host(fixture).textContent).toContain('No se pudieron cargar las corridas');
    expect(host(fixture).textContent).toContain(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    expect(host(fixture).textContent).not.toContain('worker secret');
    const retry = Array.from(host(fixture).querySelectorAll('generic-callout button')).find(
      button => button.textContent?.includes('Reintentar'),
    ) as HTMLButtonElement | undefined;
    retry!.click();

    expect(runsResource.reloadCalls).toBe(1);
  });

  it('shows the empty state when there are no runs', () => {
    const { fixture } = setup({ runs: { value: [] } });

    expect(host(fixture).textContent).toContain('Sin corridas');
    expect(host(fixture).querySelectorAll('.runs-table').length).toBe(0);
  });

  it('starts a calibration from the button and reloads on success', () => {
    const { fixture, component, startMock, startSubject, runsResource } = setup();

    startButton(fixture).click();
    expect(startMock).toHaveBeenCalledTimes(1);

    startSubject.next({});
    fixture.detectChanges();

    expect(runsResource.reloadCalls).toBe(1);
    expect(component.successMessage()).toContain('Calibración iniciada');
    expect(component.isStarting()).toBe(false);
  });

  it('uses the dedicated start failure message without exposing the backend detail', () => {
    const { fixture, component, startSubject } = setup();
    const problem: ProblemDetails = {
      type: 'https://api.example/errors/provider-unavailable',
      title: 'Service unavailable',
      status: 503,
      detail: 'worker secret: evaluator failed to load configuration',
      instance: '/llm/admin/institutional-calibration/runs',
      requestId: 'req-1',
    };

    component.startCalibration();
    startSubject.error(new ApiError(problem, null));
    fixture.detectChanges();

    expect(component.errorMessage()).toBe(
      'No fue posible iniciar la corrida de calibración. Verificá que el modelo evaluador esté activo y probá de nuevo.',
    );
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('warning');
    expect(host(fixture).textContent).not.toContain('worker secret');
  });

  it('uses the same dedicated start message for an unexpected client error', () => {
    const { fixture, component, startSubject } = setup();

    component.startCalibration();
    startSubject.error(
      new HttpErrorResponse({
        status: 409,
        error: { detail: 'Seleccione un modelo candidato para calibrar' },
      }),
    );

    expect(component.errorMessage()).toBe(
      'No fue posible iniciar la corrida de calibración. Verificá que el modelo evaluador esté activo y probá de nuevo.',
    );
    fixture.detectChanges();
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('danger');
  });

  it('uses the safe load fallback for detail failures, not evaluation or start copy', () => {
    const { fixture, component, startSubject, getRunMock } = setup();
    const detailSubject = new Subject<unknown>();
    getRunMock.mockReturnValueOnce(detailSubject.asObservable());

    component.startCalibration();
    startSubject.error(new HttpErrorResponse({ status: 503 }));
    component.showDetail(RUNS[0]);
    detailSubject.error(new HttpErrorResponse({ status: 500, error: { detail: 'worker secret' } }));
    fixture.detectChanges();

    expect(component.errorMessage()).toBe(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('danger');
  });

  it('loads and renders the per-dimension errors of a run', () => {
    const { fixture, component, getRunMock } = setup();
    const detailSubject = new Subject<unknown>();
    getRunMock.mockReturnValueOnce(detailSubject.asObservable());

    component.showDetail(RUNS[0]);
    expect(getRunMock).toHaveBeenCalledWith('run-1');

    detailSubject.next({
      id: 'run-1',
      state: 'PASSED',
      errors_by_dimension: { claridad: 0.5, profundidad: 0.2 },
    });
    fixture.detectChanges();

    expect(host(fixture).querySelector('generic-drawer')).not.toBeNull();
    expect(host(fixture).querySelector('.dimensions')?.textContent).toContain('claridad');
    expect(host(fixture).querySelectorAll('.dimensions dt').length).toBe(2);
  });

  it('reads a FAILED run with an explicit failure as an error, and one without it as a disapproval', () => {
    const { component } = setup();

    expect(component.verdictOf({ state: 'FAILED', failureDetail: 'Sin cuota' })).toBe('ERROR');
    expect(component.verdictOf({ state: 'FAILED', mae: 9.1 })).toBe('FAILED');
    expect(component.verdictOf({ state: 'FAILED' })).toBe('FAILED');
    expect(component.failureOf({ state: 'FAILED', failure_detail: 'Sin cuota' })).toBe('Sin cuota');
  });

  it('shows why a run did not finish and closes the drawer', () => {
    const { fixture, component, getRunMock } = setup();
    const detailSubject = new Subject<unknown>();
    getRunMock.mockReturnValueOnce(detailSubject.asObservable());

    component.showDetail(RUNS[1]);
    detailSubject.next({ id: 'run-2', state: 'FAILED', failureDetail: 'Sin cuota' });
    fixture.detectChanges();

    expect(host(fixture).textContent).toContain('Con error');
    expect(host(fixture).textContent).toContain('Sin cuota');

    component.closeDetail();
    fixture.detectChanges();
    expect(host(fixture).querySelector('generic-drawer')).toBeNull();
  });

  it('names the runs table with a caption for screen readers', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelector('.runs-table caption')?.textContent?.trim()).toBe(
      'Corridas de calibración',
    );
  });

  it('explains the MAE and every run state in words in the legend', () => {
    const { fixture } = setup();

    const legend = host(fixture).querySelector('generic-disclosure .legend');
    const terms = Array.from(legend?.querySelectorAll('dt') ?? []).map(dt =>
      dt.textContent?.trim(),
    );

    expect(terms).toEqual([
      'MAE',
      'En cola',
      'En proceso',
      'Aprobado',
      'Desaprobado',
      'Con error',
      'Cancelada',
      'Vencida',
    ]);
    expect(legend?.querySelectorAll('dd').length).toBe(terms.length);
  });

  it('keeps the legend in the active language after switching it', async () => {
    const { fixture } = setup();

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    const legend = host(fixture).querySelector('generic-disclosure .legend');
    const terms = Array.from(legend?.querySelectorAll('dt') ?? []).map(dt =>
      dt.textContent?.trim(),
    );

    expect(terms).toEqual([
      'MAE',
      'Queued',
      'In progress',
      'Approved',
      'Disapproved',
      'Failed',
      'Cancelled',
      'Expired',
    ]);
  });

  it('refuses to open the detail of a run without an id', () => {
    const { component, getRunMock } = setup();

    component.showDetail({});

    expect(getRunMock).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('identificador');
  });
});
