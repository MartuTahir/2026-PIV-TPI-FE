import { HttpErrorResponse } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { Page, StabilityGroup } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
} from '../../data-access/course-calibration-api';
import { LaunchCalibrationPageComponent } from './launch-calibration-page.component';

interface FakeResource<T> {
  value: WritableSignal<T | undefined>;
  error: WritableSignal<unknown>;
  isLoading: WritableSignal<boolean>;
  reload: ReturnType<typeof vi.fn>;
}

const resource = <T>(value: T | undefined, error?: unknown): FakeResource<T> => ({
  value: signal(value),
  error: signal(error),
  isLoading: signal(false),
  reload: vi.fn(),
});

const packs = {
  items: [
    {
      id: 'p1',
      name: 'Entrega TP1',
      version: 2,
      state: 'PUBLISHED',
      revision: 1,
      dimensions: [
        { key: 'claridad', label: 'Claridad', criterion: 'x', weight: 100, anchors: null },
      ],
    },
    { id: 'p2', name: 'Parcial 1', version: 1, state: 'PUBLISHED', revision: 1, dimensions: [] },
    { id: 'p3', name: 'Borrador', version: 1, state: 'DRAFT', revision: 1, dimensions: [] },
  ],
};

const sets = {
  items: [
    {
      id: 'g1',
      family_id: 'f',
      name: 'Casos TP1',
      version: 1,
      state: 'PUBLISHED',
      prepared_for_rubric_version_id: 'p1',
      cases: [{ id: 'c1', order: 0 }],
    },
  ],
};

const history = (ids: string[]): Page<StabilityGroup> => ({
  items: ids.map(id => ({
    id: `group-${id}`,
    state: 'FAILED',
    created_at: '2026-10-31T12:00:00Z',
    runs: [
      {
        id,
        course_id: 'c1',
        state: 'FAILED',
        rubric_version_id: 'p1',
        golden_set_version_id: 'g1',
        mae_final: 7.4,
        created_at: '2026-10-31T12:00:00Z',
      },
    ],
  })),
});

describe('LaunchCalibrationPageComponent', () => {
  let fixture: ComponentFixture<LaunchCalibrationPageComponent>;
  let page: LaunchCalibrationPageComponent;
  let start: ReturnType<typeof vi.fn>;
  let historyResource: FakeResource<Page<StabilityGroup>>;
  let toast: { success: ReturnType<typeof vi.fn> };
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const create = (query: Record<string, string> = {}, permitted = true): void => {
    vi.useFakeTimers();
    start = vi.fn(() => of({ id: 'r9', course_id: 'c1', state: 'QUEUED' }));
    historyResource = resource(history(['r1', 'r2']));
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [LaunchCalibrationPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: new BehaviorSubject<ParamMap>(convertToParamMap(query)) },
        },
        { provide: ToastService, useValue: toast },
        { provide: PermissionsService, useValue: { can: () => permitted } },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(true) },
        },
        { provide: CourseRubricPacksService, useValue: { packsResource: () => resource(packs) } },
        {
          provide: CourseGoldenSetsService,
          useValue: { goldenSetsResource: () => resource(sets) },
        },
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            activeResource: () => resource(undefined, new HttpErrorResponse({ status: 404 })),
            groupsResource: () => historyResource,
            metricsResource: () => resource({ run_id: 'r1', metrics: [] }),
            start,
          },
        },
        {
          provide: ChallengeCalibrationService,
          useValue: {
            runResource: () => resource(undefined),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(LaunchCalibrationPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
  };

  afterEach(() => vi.useRealTimers());

  describe('choosing and launching', () => {
    beforeEach(() => create());

    it('offers the published rubrics and only the cases prepared for the chosen one', () => {
      expect(page.rubricOptions().map(option => option.label)).toEqual([
        'Entrega TP1 · v2 · Inactiva',
        'Parcial 1 · v1 · Inactiva',
      ]);
      expect(page.casesId()).toBe('g1');
      expect(page.caseOptions()[0].label).toBe('Casos TP1 · v1 · 1 casos');
      page.rubricId.set('p2');
      fixture.detectChanges();
      expect(page.cases()).toEqual([]);
      expect(host().textContent).toContain('Esta rúbrica todavía no tiene casos de prueba.');
    });

    it('launches once per choice, with the same key on a retry, and opens the new run', () => {
      page.launch();
      expect(start).toHaveBeenCalledWith('c1', 'p1', 'g1', expect.any(String));
      expect(toast.success).toHaveBeenCalledWith('Calibración iniciada. Tarda unos minutos.');
      expect(historyResource.reload).toHaveBeenCalled();
      expect(page.detailOpen()).toBe(true);

      start.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
      page.launch();
      start.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
      page.launch();
      const [first, second] = start.mock.calls.slice(1).map(call => call[3] as string);
      expect(first).toBe(second);
    });

    it('explains a known launch error in words', () => {
      start.mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { code: 'CALIBRATION_MODEL_NOT_SELECTED' },
            }),
        ),
      );
      page.launch();
      expect(page.launchError()).toBe(
        'No hay un modelo listo para calibrar; avisale al administrador.',
      );
    });

    it('pages the history 5 at a time and refreshes it while a run is going', async () => {
      historyResource.value.set(history(['r1', 'r2', 'r3', 'r4', 'r5', 'r6']));
      expect(page.rows()).toHaveLength(5);
      page.page.set(2);
      expect(page.rows()).toHaveLength(1);
      page.page.set(1);
      expect(page.rows()[0]).toMatchObject({ status: 'notPassed', difference: '7,4 puntos' });
      historyResource.value.set({
        items: [{ ...history(['r1']).items[0], state: 'RUNNING' }],
      });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(historyResource.reload).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps the launch off and says why without permission', () => {
    create({}, false);
    expect(page.canLaunch()).toBe(false);
    expect(host().textContent).toContain(
      'Podés ver el historial, pero no lanzar calibraciones en este curso.',
    );
  });

  it('opens the run of ?run= when it is on the page on display', () => {
    create({ run: 'r2' });
    expect(page.detailOpen()).toBe(true);
    expect(page.detail()?.id).toBe('r2');
    expect(page.detail()?.status).toBe('notPassed');
    expect(page.detail()?.criteria).toEqual(['Claridad']);
  });

  it('finds a deep-linked run on another page and shows all runs in its group', () => {
    create();
    const old = history(['old']).items[0];
    old.runs.push({ ...old.runs[0], id: 'old-2' }, { ...old.runs[0], id: 'old-3' });
    historyResource.value.set({ items: [...history(['1', '2', '3', '4', '5']).items, old] });
    page.openRun('old-2');
    fixture.detectChanges();
    expect(page.detail()?.id).toBe('old-2');
    expect(page.detail()?.runs?.map(run => run.id)).toEqual(['old', 'old-2', 'old-3']);
    expect(page.rows()).toHaveLength(5);
  });

  it('speaks for a group with its passed run, in singular when it rounds to 1', () => {
    create();
    const group = history(['a']).items[0];
    group.runs.push({ ...group.runs[0], id: 'b', state: 'PASSED', mae_final: 1.04 });
    historyResource.value.set({ items: [group] });
    fixture.detectChanges();
    expect(page.rows()[0]['difference']).toContain('punto');
    expect(page.rows()[0]['difference']).not.toContain('puntos');
    page.openRun(group.id);
    expect(page.detail()?.id).toBe('b');
  });

  it('keeps polling a running group after a failed refresh', async () => {
    create();
    historyResource.value.set({ items: [{ ...history(['r1']).items[0], state: 'RUNNING' }] });
    fixture.detectChanges();
    historyResource.value.set(undefined);
    historyResource.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(historyResource.reload).toHaveBeenCalled();
  });

  it('opens a group that has not received any runs yet', () => {
    create();
    historyResource.value.set({ items: [{ id: 'new', state: 'RUNNING', runs: [] }] });
    page.openRun('new');
    fixture.detectChanges();
    expect(page.detail()?.status).toBe('running');
    expect(page.detail()?.runs).toEqual([]);
  });

  it('offers retry when groups fail to load', () => {
    create({ run: 'old' });
    historyResource.value.set(undefined);
    historyResource.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(page.runNotFound()).toBe(false);
    expect(page.runLoadError()).toBe(true);
    page.retryRun();
    expect(historyResource.reload).toHaveBeenCalled();
  });

  it('says so only when the run is absent from a successfully loaded collection', () => {
    create({ run: 'missing' });
    expect(page.runNotFound()).toBe(true);
    expect(page.detailOpen()).toBe(false);
  });
});
