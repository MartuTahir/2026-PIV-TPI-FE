import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import { RosterFacade } from '../../data-access/roster.facade';
import { RosterStudent } from '../../data-access/roster.models';
import { CohortRosterPageComponent } from './cohort-roster-page.component';

function problemDetail(detail: string, status = 400): ProblemDetails {
  return {
    type: 'https://api.utn.edu.ar/problems/access-denied',
    title: 'Error',
    status,
    detail,
    instance: '/course/course-cohorts/cohort-101/student-roster',
    requestId: 'req-1',
  };
}

class CoursesServiceStub {
  blobResponse: Observable<Blob> = of(
    new Blob(['legajo,nombre,apellido,email\r\n1,Ana,Acuña,a@utn.edu.ar'], {
      type: 'text/csv',
    }),
  );

  getCohortEnrollmentsResource = vi.fn(() => ({
    value: signal({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn(),
  }));

  exportCohortRosterCsv(_cohortId: string): Observable<Blob> {
    return this.blobResponse;
  }
}

class CohortContextFacadeStub {
  readonly canWrite = signal(true);
}

class RosterFacadeStub {
  readonly students = signal<RosterStudent[]>([
    {
      studentNumber: '11999',
      firstName: 'Patricia',
      lastName: 'Gonzalez',
      institutionalEmail: 'pgonzalez@academia.utn.edu.ar',
    },
    {
      studentNumber: '11998',
      firstName: 'Mariana',
      lastName: 'Rodriguez',
      institutionalEmail: 'mrodriguez@academia.utn.edu.ar',
    },
  ]);
  readonly searchTerm = signal('');
  readonly specificDate = signal('');
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(1);
  readonly totalElements = signal(2);
  readonly isLoading = signal(false);
  readonly error = signal<unknown>(undefined);
  readonly isEmpty = signal(false);
  readonly hasActiveSearch = signal(false);

  readonly cohortId = signal('cohort-101');
  reloadCalled = false;

  setCohortId(id: string): void {
    this.cohortId.set(id);
  }

  setSearch(term: string): void {
    this.searchTerm.set(term);
    this.page.set(0);
  }

  setSpecificDate(date: string): void {
    this.specificDate.set(date);
    this.page.set(0);
  }

  setDateRange(from: string, to: string): void {
    this.startDate.set(from);
    this.endDate.set(to);
    this.page.set(0);
  }

  clearDateFilters(): void {
    this.specificDate.set('');
    this.startDate.set('');
    this.endDate.set('');
    this.page.set(0);
  }

  nextPage(): void {
    this.page.update(p => p + 1);
  }

  prevPage(): void {
    this.page.update(p => p - 1);
  }

  reload(): void {
    this.reloadCalled = true;
  }
}

describe('CohortRosterPageComponent', () => {
  let component: CohortRosterPageComponent;
  let fixture: ComponentFixture<CohortRosterPageComponent>;
  let compiled: HTMLElement;
  let facade: RosterFacadeStub;
  let cohortFacade: CohortContextFacadeStub;
  let coursesService: CoursesServiceStub;
  let saveSpy: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(async () => {
    facade = new RosterFacadeStub();
    cohortFacade = new CohortContextFacadeStub();
    coursesService = new CoursesServiceStub();
    saveSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [CohortRosterPageComponent],
      providers: [
        provideRouter([]),
        { provide: RosterFacade, useValue: facade },
        { provide: CohortContextFacade, useValue: cohortFacade },
        { provide: CoursesService, useValue: coursesService },
        { provide: BLOB_SAVER, useValue: saveSpy },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CohortRosterPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'cohort-101');
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  });

  it('renders the page title and a search control with an accessible label', () => {
    expect(compiled.querySelector('h1')?.textContent).toContain('Padrón de la cohorte');

    const input = fixture.debugElement.query(By.css('generic-input'));
    expect(input).not.toBeNull();
    expect((input.nativeElement as HTMLElement).textContent).toContain('Buscar por email');
  });

  it('binds the route cohort id into the facade via the effect', () => {
    expect(facade.cohortId()).toBe('cohort-101');
  });

  it('renders the roster table with the current page students', () => {
    const table = fixture.debugElement.query(By.css('app-roster-table'));
    expect(table).not.toBeNull();
    expect(facade.students().length).toBe(2);
  });

  it('delegates real-time search to the facade and resets pagination', () => {
    facade.page.set(2);
    fixture.debugElement.query(By.css('generic-input')).triggerEventHandler('valueChange', '11999');

    expect(facade.searchTerm()).toBe('11999');
    expect(facade.page()).toBe(0);
  });

  it('shows the loading spinner and hides content while fetching', () => {
    facade.isLoading.set(true);
    fixture.detectChanges();

    const stateContainer = compiled.querySelector('.state-container');
    expect(stateContainer?.getAttribute('aria-busy')).toBe('true');
    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
    expect(compiled.querySelector('app-roster-table')).toBeNull();
  });

  it('shows an error callout and retries through the facade', () => {
    facade.isLoading.set(false);
    facade.error.set(new Error('Backend offline'));
    facade.students.set([]);
    fixture.detectChanges();

    const callout = compiled.querySelector('generic-callout[tone="red"]');
    expect(callout?.textContent).toContain('Error al cargar el padrón');

    fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Reintentar'))
      ?.triggerEventHandler('click', undefined);
    fixture.detectChanges();

    expect(facade.reloadCalled).toBe(true);
  });

  it('shows the empty state without results when the roster is empty', () => {
    facade.isEmpty.set(true);
    fixture.detectChanges();

    const emptyState = compiled.querySelector('generic-empty-state');
    expect(emptyState?.textContent).toContain('Padrón sin alumnos');
  });

  it('shows a search-aware empty state when the search returns nothing', () => {
    facade.isEmpty.set(true);
    facade.hasActiveSearch.set(true);
    fixture.detectChanges();

    const emptyState = compiled.querySelector('generic-empty-state');
    expect(emptyState?.textContent).toContain('Sin resultados para la búsqueda');
  });

  it('paginates with keyboard-operable buttons bounded by the total pages', () => {
    facade.totalPages.set(3);
    facade.totalElements.set(25);
    fixture.detectChanges();

    const pagination = compiled.querySelector('.pagination-bar');
    expect(pagination).not.toBeNull();

    const buttons = fixture.debugElement.queryAll(By.css('.pagination-buttons generic-button'));
    expect(buttons.length).toBe(2);
    expect((buttons[0].nativeElement as HTMLElement).textContent).toContain('Anterior');
    expect((buttons[1].nativeElement as HTMLElement).textContent).toContain('Siguiente');

    buttons[1].triggerEventHandler('click', undefined);
    expect(facade.page()).toBe(1);

    fixture.detectChanges();
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Página 2 de 3');

    buttons[0].triggerEventHandler('click', undefined);
    expect(facade.page()).toBe(0);
  });

  it('hides the pagination bar when there is a single page', () => {
    expect(compiled.querySelector('.pagination-bar')).toBeNull();
  });

  it('renders an accessible "Cargar padrón" button when canWrite is true', () => {
    const toolbar = compiled.querySelector('.roster-toolbar');
    expect(toolbar?.textContent).toContain('Cargar padrón');
    expect(toolbar?.textContent).toContain('alumnos en el padrón');

    const cargarButton = fixture.debugElement
      .queryAll(By.css('.roster-toolbar generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Cargar padrón'));
    expect(cargarButton).toBeDefined();
    expect(compiled.querySelector('app-roster-table')).not.toBeNull();
  });

  it('opens the roster action modal when "Cargar padrón" is clicked', () => {
    expect(component.isRosterModalOpen()).toBe(false);

    const cargarButton = fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Cargar padrón'));
    cargarButton?.triggerEventHandler('click', undefined);
    fixture.detectChanges();

    expect(component.isRosterModalOpen()).toBe(true);
    const modal = fixture.debugElement.query(By.css('generic-modal'));
    expect(modal).not.toBeNull();
    const modalEl = modal.nativeElement as HTMLElement;
    expect(modalEl.textContent).toContain('Importar padrón CSV');
    expect(modalEl.textContent).toContain('Exportar padrón a CSV');
  });

  it('navigates to import page when "Importar alumnos" is selected in the modal', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    component.openRosterActionModal();
    fixture.detectChanges();

    component.selectImportOption();
    expect(component.isRosterModalOpen()).toBe(false);
    expect(navigatedUrl).toEqual(['/courses', 'cohort-101', 'import']);
  });

  it('exports the full roster as a CSV file when "Descargar CSV" is selected in the modal', () => {
    component.openRosterActionModal();
    fixture.detectChanges();

    component.selectExportOption();
    fixture.detectChanges();

    expect(component.isRosterModalOpen()).toBe(false);
    expect(saveSpy.mock.calls.length).toBe(1);
    const [blob, filename] = saveSpy.mock.calls[0] as [Blob, string];
    expect(filename).toBe('padron-cohort-101.csv');
    expect(blob.type).toContain('text/csv');
  });

  it('surfaces an error callout when the CSV export fails', () => {
    coursesService.blobResponse = throwError(() => new Error('Backend offline'));

    component.exportRoster();
    fixture.detectChanges();

    expect(saveSpy).not.toHaveBeenCalled();
    const callout = compiled.querySelector('generic-callout[tone="red"]');
    expect(callout?.textContent).toContain('No se pudo exportar el padrón');
  });

  it('navigates back to the cohort detail', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Volver al detalle'))
      ?.triggerEventHandler('click', undefined);

    expect(navigatedUrl).toEqual(['/courses', 'cohort-101']);
  });

  it('hides "Cargar padrón" button when canWrite is false', () => {
    cohortFacade.canWrite.set(false);
    fixture.detectChanges();

    const cargarButton = fixture.debugElement
      .queryAll(By.css('.roster-toolbar generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Cargar padrón'));
    expect(cargarButton).toBeUndefined();
  });

  it('surfaces ApiError detail when CSV export fails with ProblemDetails', () => {
    coursesService.blobResponse = throwError(
      () =>
        new ApiError(
          problemDetail('No tenés permisos para exportar el padrón.', 403),
          'access-denied',
        ),
    );

    component.exportRoster();
    fixture.detectChanges();

    expect(saveSpy).not.toHaveBeenCalled();
    const callout = compiled.querySelector('generic-callout[tone="red"]');
    expect(callout?.textContent).toContain('No tenés permisos para exportar el padrón.');
  });
});
