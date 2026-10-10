import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { Observable, of, Subject } from 'rxjs';
import { expect, vi } from 'vitest';

import { PermissionsService } from '../../../../../../core/services/permissions.service';

import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../../02-parameter-mutation/data-access/parameter-mutation.models';
import { ParameterMutationService } from '../../../02-parameter-mutation/data-access/parameter-mutation.service';
import { ParameterEditModalComponent } from '../../../02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component';
import {
  CsvColumn,
  ExportService,
} from '../../../07-admin-dashboard-shell/services/export.service';
import { ExportToolsComponent } from '../../../07-admin-dashboard-shell/ui/export-tools/export-tools.component';
import { EXTERNAL_PARAMETERS, GlobalParameter } from '../../data-access/global-parameter.model';
import { ParametersService } from '../../data-access/parameters.service';
import { ExportedParameter } from '../../data-access/parameters-export.models';
import { matchesQuery, ParameterCatalogPageComponent } from './parameter-catalog-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  hasValue: () => boolean;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}): FakeResource<T> {
  const fake: FakeResource<T> = {
    // Like the real resource: reading value() in the error state throws.
    value: (): T | undefined => {
      if (state.error) {
        throw new Error('Resource is currently in an error state');
      }
      return state.value;
    },
    hasValue: (): boolean => !state.error && state.value !== undefined,
    isLoading: (): boolean => state.isLoading ?? false,
    error: (): unknown => state.error,
    reload: (): boolean => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const apiParameters: GlobalParameter[] = [
  {
    key: 'PAR-01',
    name: 'Intentos diarios',
    description: 'Límite de envíos',
    status: 'CONFIRMED',
    valueType: 'INTEGER',
    value: 10,
    version: 1,
    consumers: ['T03'],
  },
  // A backend row without descriptive metadata.
  { key: 'PAR-19', value: 5, version: 2, status: 'CANDIDATE' },
];

describe('matchesQuery', () => {
  it('should not fail when the parameter has no name nor description', () => {
    const bare: GlobalParameter = { key: 'PAR-19', value: 5, version: 2, status: 'CANDIDATE' };

    expect(matchesQuery(bare, 'intentos')).toBe(false);
    expect(matchesQuery(bare, 'par-19')).toBe(true);
  });
});

describe('ParameterCatalogPageComponent', () => {
  let fixture: ComponentFixture<ParameterCatalogPageComponent>;
  let resource: FakeResource<GlobalParameter[]>;
  let role: ReturnType<typeof signal<string | undefined>>;
  let updateCalls: { key: string; payload: UpdateParameterPayload; idempotencyKey?: string }[];
  let updateResult: Observable<ParameterToEdit>;
  let navigate: ReturnType<typeof vi.fn>;
  let exportToJson: ReturnType<typeof vi.fn<(data: unknown, filename: string) => void>>;
  let exportToCsv: ReturnType<
    typeof vi.fn<
      (
        data: ExportedParameter[],
        filename: string,
        columns?: CsvColumn<ExportedParameter>[],
      ) => void
    >
  >;

  async function createFixture(
    state: { value?: GlobalParameter[]; isLoading?: boolean; error?: unknown } = {
      value: apiParameters,
    },
  ): Promise<void> {
    resource = stubResource(state);
    await TestBed.configureTestingModule({
      imports: [ParameterCatalogPageComponent],
      providers: [
        {
          provide: ParametersService,
          useValue: {
            parametersResource: (): HttpResourceRef<GlobalParameter[] | undefined> =>
              resource as unknown as HttpResourceRef<GlobalParameter[] | undefined>,
          },
        },
        {
          provide: ParameterMutationService,
          useValue: {
            update: (
              key: string,
              payload: UpdateParameterPayload,
              idempotencyKey?: string,
            ): Observable<ParameterToEdit> => {
              updateCalls.push({ key, payload, idempotencyKey });
              return updateResult;
            },
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              role() === 'admin' && capability === 'editGlobalConfig',
          },
        },
        { provide: Router, useValue: { navigate } },
        { provide: ExportService, useValue: { exportToJson, exportToCsv } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ParameterCatalogPageComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    role = signal<string | undefined>('admin');
    updateCalls = [];
    updateResult = of({ key: 'PAR-01', value: 12, version: 2 });
    navigate = vi.fn();
    exportToJson = vi.fn();
    exportToCsv = vi.fn();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function rowKeys(): string[] {
    return Array.from(
      element().querySelectorAll('.param-key-tag'),
      tag => tag.textContent?.trim() ?? '',
    );
  }

  function rowOf(key: string): HTMLElement | null {
    return (
      Array.from(element().querySelectorAll<HTMLElement>('tr')).find(
        candidate => candidate.querySelector('.param-key-tag')?.textContent?.trim() === key,
      ) ?? null
    );
  }

  function editButtonOf(key: string): HTMLElement | null {
    return rowOf(key)?.querySelector<HTMLElement>('generic-button') ?? null;
  }

  function modal(): ParameterEditModalComponent | null {
    const debugElement = fixture.debugElement.query(By.directive(ParameterEditModalComponent));
    return (debugElement?.componentInstance as ParameterEditModalComponent | undefined) ?? null;
  }

  it('should merge the registry with the 6 external parameters sorted by key', async () => {
    await createFixture();

    expect(fixture.componentInstance.totalCount()).toBe(apiParameters.length + 6);
    expect(rowKeys()[0]).toBe('PAR-01');
    expect(rowKeys()).toContain(EXTERNAL_PARAMETERS[0].key);
  });

  it('should show the key as title when the backend sends no name', async () => {
    await createFixture();

    const row = Array.from(element().querySelectorAll('tr')).find(
      candidate => candidate.querySelector('.param-key-tag')?.textContent?.trim() === 'PAR-19',
    );
    expect(row?.querySelector('.param-title')?.textContent?.trim()).toBe('PAR-19');
    expect(row?.querySelector('.param-desc')).toBeNull();
  });

  it('should filter by search query without crashing on rows without metadata', async () => {
    await createFixture();

    fixture.componentInstance.searchQuery.set('intentos');
    fixture.detectChanges();

    expect(rowKeys()).toEqual(['PAR-01']);
  });

  it('should filter by the selected tab', async () => {
    await createFixture();

    fixture.componentInstance.selectedTab.set('CANDIDATE');
    fixture.detectChanges();

    expect(rowKeys()).toEqual(['PAR-19']);
  });

  it('should show a spinner while the registry loads', async () => {
    await createFixture({ isLoading: true });

    expect(element().querySelector('generic-spinner')).not.toBeNull();
  });

  it('should keep the table on screen while a reload runs in the background', async () => {
    await createFixture({ value: apiParameters, isLoading: true });

    expect(element().querySelector('generic-spinner')).toBeNull();
    expect(rowKeys()).toContain('PAR-01');
  });

  it('should show the value of external parameters that are enabled', async () => {
    await createFixture();

    const value = rowOf('PAR-03')?.querySelector('app-parameter-value');
    expect(
      Array.from(value?.querySelectorAll('dt') ?? [], term => term.textContent?.trim()),
    ).toEqual(['Obligatorio', 'Opcional']);
  });

  it('should not show the value type nor the consumers', async () => {
    await createFixture();

    expect(rowOf('PAR-01')?.textContent).not.toContain('INTEGER');
    expect(rowOf('PAR-01')?.textContent).not.toContain('T03');
  });

  it('should show the value of a parameter with the unit of its key', async () => {
    await createFixture();

    expect(rowOf('PAR-01')?.querySelector('app-parameter-value')?.textContent?.trim()).toBe(
      '10 XP',
    );
  });

  it('should show an object value as labelled values instead of JSON', async () => {
    await createFixture({
      value: [
        {
          key: 'PAR-01',
          name: 'XP base por dificultad',
          status: 'CONFIRMED',
          valueType: 'OBJECT',
          value: { easy: 100, hard: 500, medium: 250 },
          version: 1,
          consumers: ['T03'],
        },
      ],
    });

    const value = rowOf('PAR-01')?.querySelector('app-parameter-value');
    expect(
      Array.from(value?.querySelectorAll('dt') ?? [], term => term.textContent?.trim()),
    ).toEqual(['Fácil', 'Medio', 'Difícil']);
    expect(value?.textContent).not.toContain('{');
  });

  it('should show the error, not a stuck spinner nor a table, when the registry fails', async () => {
    // GIVEN the registry answers with a server error
    // WHEN the page renders
    await createFixture({ error: new HttpErrorResponse({ status: 500 }) });

    // THEN
    expect(element().querySelector('generic-spinner')).toBeNull();
    expect(element().querySelector('.error-state')).not.toBeNull();
    expect(element().querySelector('table')).toBeNull();
  });

  it('should show the error and reload on retry', async () => {
    await createFixture({ error: new Error('boom') });

    expect(element().textContent).toContain('No se pudieron cargar los parámetros.');
    element().querySelector<HTMLElement>('.error-state generic-button')?.click();

    expect(resource.reloadCalls).toBe(1);
  });

  it('should keep the edit button disabled for a non-admin role', async () => {
    role.set('profesor');
    await createFixture();

    fixture.componentInstance.openEditModal(apiParameters[0]);
    fixture.detectChanges();

    expect(fixture.componentInstance.isReadOnly()).toBe(true);
    expect(modal()).toBeNull();
  });

  it('should keep the catalog read-only for a GESTOR (05-N3)', async () => {
    role.set('gestor');
    await createFixture();

    fixture.componentInstance.openEditModal(apiParameters[0]);
    fixture.detectChanges();

    expect(fixture.componentInstance.isReadOnly()).toBe(true);
    expect(fixture.componentInstance.selectedParamForEdit()).toBeNull();
    expect(modal()).toBeNull();
  });

  it('should let a PROFESSOR view the catalog but not edit it (05-N3)', async () => {
    role.set('professor');
    await createFixture();

    expect(fixture.componentInstance.isReadOnly()).toBe(true);
    expect(rowKeys()).toContain('PAR-01');

    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();

    expect(modal()).toBeNull();
  });

  it('should disable the edit button in the DOM for a read-only role (05-N3)', async () => {
    role.set('professor');
    await createFixture();

    expect(editButtonOf('PAR-01')?.querySelector('button')?.disabled).toBe(true);
  });

  it('should not be read-only for an ADMIN (05-N3)', async () => {
    role.set('admin');
    await createFixture();

    expect(fixture.componentInstance.isReadOnly()).toBe(false);
    expect(editButtonOf('PAR-01')?.querySelector('button')?.disabled).toBe(false);
  });

  it('should open the modal with the current value of the parameter', async () => {
    await createFixture();

    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();

    expect(modal()?.parameter()).toEqual({ key: 'PAR-01', value: 10, version: 1 });
    expect(
      element().querySelector<HTMLInputElement>('input[aria-label="Nuevo valor numérico"]')?.value,
    ).toBe('10');
  });

  it('should open the modal for an enabled parameter that was previously external', async () => {
    await createFixture();

    fixture.componentInstance.openEditModal(EXTERNAL_PARAMETERS[0]);
    fixture.detectChanges();

    expect(modal()).not.toBeNull();
    expect(modal()?.parameter().key).toBe(EXTERNAL_PARAMETERS[0].key);
  });

  it('should close the modal when it emits cancelled', async () => {
    await createFixture();
    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();

    modal()?.cancelled.emit();
    fixture.detectChanges();

    expect(modal()).toBeNull();
  });

  it('should save through the mutation service, reload the catalog and close the modal', async () => {
    await createFixture();
    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();
    const payload: UpdateParameterPayload = { value: 12, reason: 'Ajuste por calibración' };

    modal()?.confirmed.emit(payload);
    fixture.detectChanges();

    expect(updateCalls.length).toBe(1);
    expect(updateCalls[0].key).toBe('PAR-01');
    expect(updateCalls[0].payload).toEqual(payload);
    expect(updateCalls[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(resource.reloadCalls).toBe(1);
    expect(modal()).toBeNull();
  });

  it('should reuse the same Idempotency-Key when the admin retries in the same modal', async () => {
    await createFixture();
    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();
    const failure = new Subject<ParameterToEdit>();
    updateResult = failure;
    modal()?.confirmed.emit({ value: 12, reason: 'Ajuste por calibración' });
    failure.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    updateResult = of({ key: 'PAR-01', value: 12, version: 2 });

    modal()?.confirmed.emit({ value: 12, reason: 'Ajuste por calibración' });

    expect(updateCalls[1].idempotencyKey).toBe(updateCalls[0].idempotencyKey);
  });

  it('should keep the modal open with the backend message when the save fails', async () => {
    await createFixture();
    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();
    const failure = new Subject<ParameterToEdit>();
    updateResult = failure;

    modal()?.confirmed.emit({ value: -1, reason: 'Ajuste por calibración' });
    failure.error(
      new HttpErrorResponse({ status: 422, error: { message: 'El valor debe ser positivo' } }),
    );
    fixture.detectChanges();

    expect(modal()?.requestError()).toBe('El valor debe ser positivo');
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('should explain a 403 when saving', async () => {
    await createFixture();
    editButtonOf('PAR-01')?.click();
    fixture.detectChanges();
    const failure = new Subject<ParameterToEdit>();
    updateResult = failure;

    modal()?.confirmed.emit({ value: 12, reason: 'Ajuste por calibración' });
    failure.error(new HttpErrorResponse({ status: 403 }));
    fixture.detectChanges();

    expect(modal()?.requestError()).toBe('No tenés permisos para modificar parámetros.');
  });

  it('should navigate to the history of a parameter', async () => {
    await createFixture();

    fixture.componentInstance.viewHistory('PAR-01');

    expect(navigate).toHaveBeenCalledWith(['/admin/parameters', 'PAR-01', 'history']);
  });

  describe('export of the catalog (FX-01)', () => {
    const WHOLE_CATALOG = [
      'PAR-01',
      'PAR-03',
      'PAR-06',
      'PAR-07',
      'PAR-12',
      'PAR-19',
      'PAR-21',
      'PAR-24',
    ];

    function exportTools(): ExportToolsComponent {
      return fixture.debugElement.query(By.directive(ExportToolsComponent))
        .componentInstance as ExportToolsComponent;
    }

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should tell the export tools how many parameters the catalog has', async () => {
      // GIVEN the catalog with the registry loaded
      await createFixture();

      // WHEN the page renders

      // THEN
      expect(exportTools().parametersCount()).toBe(WHOLE_CATALOG.length);
    });

    it('should download the catalog as JSON, as the table lists it', async () => {
      // GIVEN
      await createFixture();

      // WHEN
      exportTools().exportRequested.emit('json');

      // THEN
      expect(exportToJson).toHaveBeenCalledTimes(1);
      const [rows, filename] = exportToJson.mock.calls[0] as [ExportedParameter[], string];
      expect(rows.map(row => row.key)).toEqual(WHOLE_CATALOG);
      expect(rows[0]).toEqual({ key: 'PAR-01', name: 'Intentos diarios', value: 10, version: 1 });
      expect(rows[5]).toEqual({ key: 'PAR-19', name: '', value: 5, version: 2 });
      expect(filename).toMatch(/^parametros-globales-\d{4}-\d{2}-\d{2}$/);
    });

    it('should download the catalog as CSV with readable headers', async () => {
      // GIVEN
      await createFixture();

      // WHEN
      exportTools().exportRequested.emit('csv');

      // THEN
      expect(exportToCsv).toHaveBeenCalledWith(
        expect.any(Array),
        expect.stringMatching(/^parametros-globales-/),
        [
          { key: 'key', header: 'Clave' },
          { key: 'name', header: 'Nombre' },
          { key: 'value', header: 'Valor' },
          { key: 'version', header: 'Versión' },
        ],
      );
    });

    it('should date the file with the day of the admin, not the UTC day', async () => {
      // GIVEN 23:30 on the 9th in local time (already the 10th in UTC from UTC-3 westwards)
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 9, 9, 23, 30));
      await createFixture();

      // WHEN
      exportTools().exportRequested.emit('json');

      // THEN
      const [, filename] = exportToJson.mock.calls[0] as [ExportedParameter[], string];
      expect(filename).toBe('parametros-globales-2026-10-09');
    });

    it('should export the whole catalog, not only what the search and the tab leave on screen', async () => {
      // GIVEN a search and a tab that leave a single row on screen
      await createFixture();
      fixture.componentInstance.searchQuery.set('intentos');
      fixture.componentInstance.selectedTab.set('CONFIRMED');
      fixture.detectChanges();

      // WHEN
      exportTools().exportRequested.emit('json');

      // THEN
      const [rows] = exportToJson.mock.calls[0] as [ExportedParameter[], string];
      expect(rows.map(row => row.key)).toEqual(WHOLE_CATALOG);
    });

    it('should offer nothing to export when the registry could not be loaded', async () => {
      // GIVEN the registry fails
      await createFixture({ error: new Error('boom') });

      // WHEN the admin asks for the export anyway
      fixture.componentInstance.exportCatalog('json');

      // THEN
      expect(exportTools().parametersCount()).toBe(0);
      expect(exportToJson).not.toHaveBeenCalled();
    });

    it('should offer nothing to export while the registry loads for the first time', async () => {
      // GIVEN the first request is still in flight
      await createFixture({ isLoading: true });

      // WHEN the page renders

      // THEN
      expect(exportTools().parametersCount()).toBe(0);
      expect(exportTools().loading()).toBe(true);
    });

    it('should let a read-only role export what it already sees', async () => {
      // GIVEN a PROFESSOR, who only reads the catalog
      role.set('professor');

      // WHEN
      await createFixture();

      // THEN
      expect(exportTools().parametersCount()).toBe(WHOLE_CATALOG.length);
    });
  });
});
