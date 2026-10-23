import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionPageResponse,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortSectionsPageComponent } from './cohort-sections-page.component';

function makeSection(id: string, overrides: Partial<SectionResponse> = {}): SectionResponse {
  return {
    id,
    courseCohortId: 'cohort-1',
    title: `Sección ${id}`,
    description: '',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 0,
    settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function page(
  content: SectionResponse[],
  totalPages = 1,
  totalElements = content.length,
): SectionPageResponse {
  return { content, page: 0, size: 50, totalElements, totalPages };
}

class FacadeStub {
  readonly cohort = signal<{ id: string } | null>({ id: 'cohort-1' });
  readonly canWrite = signal(true);
}

class SectionsServiceStub {
  readonly value = signal<SectionPageResponse | undefined>(
    page([makeSection('a'), makeSection('b')]),
  );
  readonly loading = signal(false);
  readonly error = signal<unknown>(undefined);
  reloadCount = 0;

  createResponse: Observable<SectionResponse> = of(makeSection('new'));
  updateResponse: Observable<SectionResponse> = of(makeSection('upd'));
  deleteResponse: Observable<void> = of(undefined);
  allSections: Observable<SectionResponse[]> = of([makeSection('a'), makeSection('b')]);
  reorderResponse: Observable<SectionPageResponse> = of(page([makeSection('b'), makeSection('a')]));

  updateArgs: { id: string; payload: UpdateSectionRequest } | undefined;
  reorderArgs: { cohortId: string; ids: string[] } | undefined;

  listCohortSections(): HttpResourceRef<SectionPageResponse | undefined> {
    return {
      value: this.value,
      isLoading: this.loading,
      error: this.error,
      reload: () => {
        this.reloadCount++;
        return true;
      },
    } as unknown as HttpResourceRef<SectionPageResponse | undefined>;
  }

  createSection(): Observable<SectionResponse> {
    return this.createResponse;
  }

  updateSection(id: string, payload: UpdateSectionRequest): Observable<SectionResponse> {
    this.updateArgs = { id, payload };
    return this.updateResponse;
  }

  deleteSection(): Observable<void> {
    return this.deleteResponse;
  }

  getAllActiveSections(): Observable<SectionResponse[]> {
    return this.allSections;
  }

  reorderSections(cohortId: string, ids: string[]): Observable<SectionPageResponse> {
    this.reorderArgs = { cohortId, ids };
    return this.reorderResponse;
  }
}

describe('CohortSectionsPageComponent', () => {
  let fixture: ComponentFixture<CohortSectionsPageComponent>;
  let component: CohortSectionsPageComponent;
  let compiled: HTMLElement;
  let service: SectionsServiceStub;
  let facade: FacadeStub;
  let i18n: I18nPort;

  beforeEach(async () => {
    service = new SectionsServiceStub();
    facade = new FacadeStub();
    await TestBed.configureTestingModule({
      imports: [CohortSectionsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: SectionsService, useValue: service },
        { provide: CohortContextFacade, useValue: facade },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortSectionsPageComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
    i18n = TestBed.inject(I18nPort);
    fixture.detectChanges();
  });

  const serverError = (status: number): HttpErrorResponse =>
    new HttpErrorResponse({ error: { message: 'Internal Server Error' }, status });

  it('renders a card per section on success', () => {
    expect(compiled.querySelectorAll('app-section-card').length).toBe(2);
  });

  it('shows the loading spinner with aria-busy', () => {
    service.loading.set(true);
    fixture.detectChanges();
    expect(compiled.querySelector('.state-container')?.getAttribute('aria-busy')).toBe('true');
    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
  });

  it('shows an error callout and reloads on retry', () => {
    service.error.set(new Error('boom'));
    fixture.detectChanges();
    expect(compiled.querySelector('generic-callout[tone="danger"]')).toBeTruthy();

    const before = service.reloadCount;
    component.reload();
    expect(service.reloadCount).toBe(before + 1);
  });

  it('shows the empty state when there are no sections', () => {
    service.value.set(page([]));
    fixture.detectChanges();
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
  });

  it('paginates within bounds', () => {
    service.value.set(page([makeSection('a')], 3, 30));
    fixture.detectChanges();

    expect(component.page()).toBe(0);
    component.goToPage(-1);
    expect(component.page()).toBe(0);
    component.goToPage(1);
    expect(component.page()).toBe(1);
    component.goToPage(2);
    expect(component.page()).toBe(2);
    component.goToPage(3);
    expect(component.page()).toBe(2);
  });

  it('changes page through the shared pagination and hides it with a single page', () => {
    // 120 sections at 50 per page are the 3 pages the backend reports.
    service.value.set(page([makeSection('a')], 3, 120));
    fixture.detectChanges();
    const press = (label: string): void => {
      compiled.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
      fixture.detectChanges();
    };

    press('Página siguiente');
    expect(component.page()).toBe(1);
    press('Página anterior');
    expect(component.page()).toBe(0);

    service.value.set(page([makeSection('a')], 1, 1));
    fixture.detectChanges();
    expect(compiled.querySelector('generic-pagination')).toBeNull();
  });

  it('hides write actions for read-only users', () => {
    facade.canWrite.set(false);
    fixture.detectChanges();
    const labels = Array.from(compiled.querySelectorAll('.page-header generic-button')).map(
      b => b.textContent?.trim() ?? '',
    );
    expect(labels.some(l => l.includes('Nueva sección'))).toBe(false);
    expect(labels.some(l => l.includes('Ordenar'))).toBe(false);
  });

  it('opens and closes the create/edit form', () => {
    component.openCreate();
    expect(component.isFormOpen()).toBe(true);
    expect(component.formMode()).toBe('create');

    component.closeForm();
    expect(component.isFormOpen()).toBe(false);

    component.openEdit(makeSection('a'));
    expect(component.formMode()).toBe('edit');
    expect(component.editingSection()?.id).toBe('a');
  });

  it('creates a section, closes the form and reloads on success', () => {
    component.openCreate();
    const before = service.reloadCount;
    component.onFormSubmitted({ title: 'Nueva', description: '', isVisible: false });

    expect(component.isFormOpen()).toBe(false);
    expect(service.reloadCount).toBe(before + 1);
  });

  it('keeps the form open and shows the error when create fails', () => {
    service.createResponse = throwError(
      () => new HttpErrorResponse({ error: { message: 'Prohibido' }, status: 403 }),
    );
    component.openCreate();
    component.onFormSubmitted({ title: 'Nueva', description: '', isVisible: false });

    expect(component.isFormOpen()).toBe(true);
    expect(component.requestError()).toBe(i18n.t('courses.sectionErrors.forbidden'));
  });

  it('shows the save fallback and never the server text when saving fails with a 500', () => {
    service.updateResponse = throwError(() => serverError(500));
    component.openEdit(makeSection('a'));
    component.onFormSubmitted({ title: 'Nueva', description: '', isVisible: false });

    expect(component.requestError()).toBe(i18n.t('courses.sectionsPage.saveError'));
    expect(component.requestError()).not.toContain('Internal Server Error');
  });

  it('asks to reload when saving fails because the section version is missing (428)', () => {
    service.updateResponse = throwError(() => serverError(428));
    component.openEdit(makeSection('a'));
    component.onFormSubmitted({ title: 'Nueva', description: '', isVisible: false });

    expect(component.requestError()).toBe(i18n.t('courses.sectionErrors.missingVersion'));
  });

  it('shows the save fallback when the network is down (status 0)', () => {
    service.createResponse = throwError(() => serverError(0));
    component.openCreate();
    component.onFormSubmitted({ title: 'Nueva', description: '', isVisible: false });

    expect(component.requestError()).toBe(i18n.t('courses.sectionsPage.saveError'));
  });

  it('edits the targeted section via updateSection', () => {
    component.openEdit(makeSection('a', { title: 'Vieja' }));
    component.onFormSubmitted({ title: 'Nueva', description: 'd', isVisible: true });

    expect(service.updateArgs?.id).toBe('a');
    expect(service.updateArgs?.payload).toEqual({
      title: 'Nueva',
      description: 'd',
      isVisible: true,
    });
  });

  it('toggles visibility with the flipped value and announces the change', () => {
    const before = service.reloadCount;
    component.onToggleVisibility(makeSection('a', { isVisible: true }));

    expect(service.updateArgs?.payload.isVisible).toBe(false);
    expect(service.reloadCount).toBe(before + 1);
    expect(component.statusMessage()).toContain('oculta');
  });

  it('surfaces an error when toggling visibility fails', () => {
    service.updateResponse = throwError(
      () => new HttpErrorResponse({ error: { message: 'No permitido' }, status: 403 }),
    );
    component.onToggleVisibility(makeSection('a', { isVisible: true }));
    expect(component.actionError()).toBe(i18n.t('courses.sectionErrors.forbidden'));
  });

  it('shows the visibility fallback and never the server text on a 500', () => {
    service.updateResponse = throwError(() => serverError(500));
    component.onToggleVisibility(makeSection('a', { isVisible: true }));

    expect(component.actionError()).toBe(i18n.t('courses.general.visibilityError'));
    expect(component.actionError()).not.toContain('Internal Server Error');
  });

  it('confirms baja, reloads and announces; cancel makes no changes', () => {
    component.requestDelete(makeSection('a', { title: 'Unidad A' }));
    expect(component.deleteTarget()?.id).toBe('a');

    const before = service.reloadCount;
    component.confirmDelete();
    expect(component.deleteTarget()).toBeNull();
    expect(service.reloadCount).toBe(before + 1);
    expect(component.statusMessage()).toContain('dada de baja');

    component.requestDelete(makeSection('a'));
    component.cancelDelete();
    expect(component.deleteTarget()).toBeNull();
  });

  it('steps back a page when the last section of a non-first page is removed', () => {
    component.page.set(1);
    service.value.set(page([makeSection('only')], 2, 51));
    fixture.detectChanges();

    component.requestDelete(makeSection('only'));
    component.confirmDelete();

    expect(component.page()).toBe(0);
  });

  it('shows the delete error and keeps the confirmation open on failure', () => {
    service.deleteResponse = throwError(
      () => new HttpErrorResponse({ error: { message: 'No se puede' }, status: 409 }),
    );
    component.requestDelete(makeSection('a'));
    component.confirmDelete();

    expect(component.deleteError()).toBe(i18n.t('courses.sectionErrors.conflict'));
    expect(component.deleteTarget()?.id).toBe('a');
  });

  it('explains that the section no longer exists when baja fails with a 404', () => {
    service.deleteResponse = throwError(() => serverError(404));
    component.requestDelete(makeSection('a'));
    component.confirmDelete();

    expect(component.deleteError()).toBe(i18n.t('courses.sectionErrors.notFound'));
  });

  it('shows the delete fallback and never the server text on a 500', () => {
    service.deleteResponse = throwError(() => serverError(500));
    component.requestDelete(makeSection('a'));
    component.confirmDelete();

    expect(component.deleteError()).toBe(i18n.t('courses.sectionsPage.deleteError'));
    expect(component.deleteError()).not.toContain('Internal Server Error');
  });

  it('shows the load-order fallback and never the server text on a 500', () => {
    service.allSections = throwError(() => serverError(500));
    component.enterReorder();

    expect(component.orderLoadError()).toBe(i18n.t('courses.general.loadOrderError'));
    expect(component.orderLoadError()).not.toContain('Internal Server Error');
  });

  it('enters reorder mode loading every active section', () => {
    component.enterReorder();
    expect(component.isReorderMode()).toBe(true);
    expect(component.orderedSections().map(s => s.id)).toEqual(['a', 'b']);
  });

  it('keeps the full optimistic order and ignores a truncated reorder response', () => {
    component.enterReorder();
    // The backend may return a paginated (truncated) SectionPageResponse.
    service.reorderResponse = of(page([makeSection('b')]));

    component.onReorder({ orderedIds: ['b', 'a'], movedId: 'b', message: 'movida' });

    expect(service.reorderArgs?.ids).toEqual(['b', 'a']);
    // The full active set is preserved (not replaced by the truncated response).
    expect(component.orderedSections().map(s => s.id)).toEqual(['b', 'a']);
  });

  it('reverts to the previous order when a reorder is rejected', () => {
    component.enterReorder();
    const original = component.orderedSections().map(s => s.id);
    service.reorderResponse = throwError(
      () => new HttpErrorResponse({ error: { message: 'IDs inválidos' }, status: 400 }),
    );

    component.onReorder({ orderedIds: ['b', 'a'], movedId: 'b', message: 'movida' });

    expect(component.orderedSections().map(s => s.id)).toEqual(original);
    expect(component.reorderError()).toBe(i18n.t('courses.sectionsPage.saveOrderError'));
  });

  it('shows the reorder fallback and never the server text on a 500', () => {
    component.enterReorder();
    service.reorderResponse = throwError(() => serverError(500));

    component.onReorder({ orderedIds: ['b', 'a'], movedId: 'b', message: 'movida' });

    expect(component.reorderError()).toBe(i18n.t('courses.sectionsPage.saveOrderError'));
    expect(component.reorderError()).not.toContain('Internal Server Error');
  });

  it('exits reorder mode and refreshes the list', () => {
    component.enterReorder();
    const before = service.reloadCount;
    component.exitReorder();

    expect(component.isReorderMode()).toBe(false);
    expect(service.reloadCount).toBe(before + 1);
  });

  it('navigates to the section detail', () => {
    const router = TestBed.inject(Router);
    let navigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigated = [...commands];
      return Promise.resolve(true);
    };

    component.onViewSection(makeSection('a'));
    expect(navigated).toEqual(['/courses', 'cohort-1', 'sections', 'a']);
  });
});
