import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { RouterTestingHarness } from '@angular/router/testing';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmFunctionsPanelComponent } from '../llm-functions-panel/llm-functions-panel.component';
import { LlmFunctionPageComponent } from './llm-function-page.component';

@Component({ standalone: true, template: '<p>Functions</p>' })
class FunctionsPageStub {}

/** The model editor has its own spec; here it only has to take its place in the settings tab. */
@Component({ selector: 'app-llm-functions-panel', standalone: true, template: '' })
class FunctionsPanelStub {
  readonly scope = input<unknown>();
  readonly functionFilter = input<unknown>();
  readonly inlineModelEditor = input<boolean>(false);
}

const resource = <T>(value: T) => ({
  value: signal(value),
  isLoading: signal(false),
  error: signal<unknown>(undefined),
  reload: vi.fn(),
});

describe('LlmFunctionPageComponent', () => {
  const catalog = {
    ensureLoaded: vi.fn(),
    explainFailuresWhileOnDisplay: vi.fn(),
    state: signal('ready'),
    entries: signal([
      {
        id: 'c1',
        name: 'Algebra',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-12-01',
      },
      {
        id: 'c2',
        name: 'Programming',
        status: 'ACTIVE',
        startDate: '2027-03-01',
        endDate: '2027-12-01',
      },
    ]),
  };
  const models = {
    policiesResource: vi.fn(() => resource([{ function: 'TUTOR', mode: 'OFF', version: 1 }])),
    coursePoliciesResource: vi.fn(() =>
      resource([
        {
          courseId: 'c1',
          courseName: 'Algebra',
          function: 'TUTOR',
          mode: 'TEACHER_KEY_ONLY',
          version: 2,
          fallbackToOrganization: true,
          aiHoldHours: 72,
          updatedAt: null,
          pendingRemoval: false,
        },
      ]),
    ),
    policyHistoryResource: vi.fn(() => resource([])),
    bulkCoursePolicyImpact: vi.fn(() =>
      of({ function: 'TUTOR', mode: 'ORGANIZATION', coursesAffected: 2 }),
    ),
    saveCoursePolicies: vi.fn(() => of({ items: [] })),
    removeCoursePolicies: vi.fn(() => of({ items: [] })),
    coursePolicyImpact: vi.fn(() =>
      of({ function: 'TUTOR', mode: 'TEACHER_KEY_ONLY', coursesAffected: 1 }),
    ),
    saveCoursePolicy: vi.fn(() => of({})),
    removeCoursePolicy: vi.fn(() => of({})),
  };

  beforeEach(() => {
    catalog.ensureLoaded.mockClear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n({
          'admin.llm.functionPage.errors.coursesMissing': 'Courses missing: {{ courses }}',
        }),
        provideRouter([
          { path: 'admin/llm/models', component: FunctionsPageStub },
          { path: 'admin/llm/models/:function', component: LlmFunctionPageComponent },
        ]),
        { provide: AdminCourseCatalogService, useValue: catalog },
        { provide: FunctionModelsService, useValue: models },
      ],
    });
    TestBed.overrideComponent(LlmFunctionPageComponent, {
      remove: { imports: [LlmFunctionsPanelComponent] },
      add: { imports: [FunctionsPanelStub] },
    });
  });

  it('rendersTheFunctionScreenAndKeepsTheSelectedTabInTheQuery', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.functionKey()).toBe('TUTOR');
    expect(page.activeTab()).toBe('courses');
    expect(harness.routeNativeElement?.querySelector('h1')).toBeTruthy();
    expect(harness.routeNativeElement?.textContent).toContain('Algebra');
    expect(harness.routeNativeElement?.textContent).toContain('Programming');
    expect(page.courseRows().map(row => row['hasException'])).toEqual([true, false]);
    expect(page.courseRows().map(row => row['source'])).toEqual([
      'admin.llm.functionPage.sourceOwn',
      'admin.llm.functionPage.sourceGeneral',
    ]);
  });

  it('filtersByOwnRuleAndSearchesTheCohortPeriodToo', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.setFilter('overrides');
    expect(page.filteredRows().map(row => row['id'])).toEqual(['c1']);
    page.setFilter('inherits');
    expect(page.filteredRows().map(row => row['id'])).toEqual(['c2']);
    page.setFilter('all');
    page.setQuery('2027');
    expect(page.filteredRows().map(row => row['id'])).toEqual(['c2']);
    expect(page.filteredRows()[0]['detail']).toContain('2027');
  });

  it('showsOneActionPerStateAndTheBulkBarOnlyWithASelection', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    const root = harness.routeNativeElement!;
    expect(root.querySelector('.bulk-bar')).toBeNull();
    expect(root.querySelector('generic-pagination')).toBeNull();
    const labels = Array.from(root.querySelectorAll('.row-actions')).map(cell =>
      Array.from(cell.querySelectorAll('button')).map(button => button.textContent?.trim()),
    );
    expect(labels).toEqual([
      ['admin.llm.functionPage.edit', 'admin.llm.functionPage.remove'],
      ['admin.llm.functionPage.rowSet'],
    ]);
    page.setSelected(['c2']);
    harness.detectChanges();
    expect(root.querySelector('.bulk-bar')).toBeTruthy();
    expect(page.selectedExceptions()).toEqual([]);
    expect(root.querySelector('.bulk-hint')).toBeTruthy();
  });

  it('opensOneDialogWithTheSelectedCoursesAndClosesItOnceSaved', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.setSelected(['c1', 'c2']);
    page.openApply();
    harness.detectChanges();
    expect(page.applyIds()).toEqual(['c1', 'c2']);
    expect(page.applyVersions()).toEqual({ c1: 2 });
    expect(harness.routeNativeElement?.querySelector('generic-modal')).toBeTruthy();
    page.onApplySaved(false);
    expect(page.applyIds()).toEqual(['c1', 'c2']);
    page.onApplySaved(true);
    expect(page.applyIds()).toBeNull();
    expect(page.selected()).toEqual([]);
    expect(
      (page.exceptions as unknown as { reload: ReturnType<typeof vi.fn> }).reload,
    ).toHaveBeenCalled();
  });

  it('removesOnlyTheCoursesWithAnOwnRuleAndAsksForAReason', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.setSelected(['c1', 'c2']);
    page.openRemoval();
    expect(page.removalTargets()).toEqual(['c1']);
    page.confirmRemoval();
    expect(page.error()).toContain('reasonRequired');
    expect(models.removeCoursePolicies).not.toHaveBeenCalled();
    page.reason.set('Remove reason');
    page.confirmRemoval();
    expect(models.removeCoursePolicies).toHaveBeenCalledWith(
      'TUTOR',
      expect.objectContaining({ courseIds: ['c1'], versions: { c1: 2 }, reason: 'Remove reason' }),
      expect.any(String),
    );
  });

  it('hidesTheCoursesTabForAgent', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().some(tab => tab.id === 'courses')).toBe(false);
  });

  it('mergesModelAndUsageRuleIntoOneSettingsTab', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=policy');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().map(tab => tab.id)).toEqual(['settings', 'courses', 'history']);
    expect(page.activeTab()).toBe('settings');
  });

  it('pointsTheAgentToTheTutorCoursesInsteadOfAUsageRule', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent');
    harness.detectChanges();
    const link = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a.settings-link');
    expect(link?.getAttribute('href')).toBe('/admin/llm/models/tutor?tab=courses');
    expect(harness.routeNativeElement?.querySelector('app-llm-function-policy')).toBeNull();
  });

  it('redirectsUnknownFunctionNamesToTheModelCatalog', async () => {
    await RouterTestingHarness.create('/admin/llm/models/unknown?tab=history');
    expect(TestBed.inject(Router).url).toBe('/admin/llm/models');
  });

  it('hidesTheCoursesTabForPlatformOnlyFunctions', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/generator?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().some(tab => tab.id === 'courses')).toBe(false);
    expect(page.activeTab()).toBe('history');
  });

  it('showsConflictMissingCourseAndValidationErrors', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.setSelected(['c1']);

    expect(page.requestErrorText(new HttpErrorResponse({ status: 409 }))).toContain(
      'errors.conflict',
    );
    expect(
      page.requestErrorText(new HttpErrorResponse({ status: 404, error: { course_ids: ['c1'] } })),
    ).toContain('Courses missing: Algebra');
    expect(
      page.requestErrorText(
        new HttpErrorResponse({ status: 422, error: { detail: 'Invalid mode' } }),
      ),
    ).toBe('Invalid mode');
  });

  it('routesRowRemovalThroughTheSingleCourseEndpoint', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.onRowAction('c1', 'remove');
    page.reason.set('Restore organization rule');
    page.confirmRemoval();
    expect(models.removeCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c1',
      expect.objectContaining({ version: 2, reason: 'Restore organization rule' }),
    );
    expect(models.removeCoursePolicies).not.toHaveBeenCalled();
  });

  it('editsASingleCourseThroughTheSameDialogWithItsOwnRule', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.onRowAction('c1', 'edit');
    expect(page.applyIds()).toEqual(['c1']);
    expect(page.applyPolicy()?.mode).toBe('TEACHER_KEY_ONLY');
    page.closeApply();
    page.onRowAction('c2', 'set');
    expect(page.applyPolicy()).toBeNull();
  });
});
