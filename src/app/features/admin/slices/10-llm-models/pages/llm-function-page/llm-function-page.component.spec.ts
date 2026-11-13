import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { RouterTestingHarness } from '@angular/router/testing';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmFunctionPageComponent } from './llm-function-page.component';

@Component({ standalone: true, template: '<p>Functions</p>' })
class FunctionsPageStub {}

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
      { id: 'c1', name: 'Algebra', status: 'ACTIVE', startDate: '', endDate: '' },
      { id: 'c2', name: 'Programming', status: 'ACTIVE', startDate: '', endDate: '' },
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
  });

  it('rendersTheFunctionScreenAndKeepsTheSelectedTabInTheQuery', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.functionKey()).toBe('TUTOR');
    expect(page.activeTab()).toBe('courses');
    expect(harness.routeNativeElement?.querySelector('h1')).toBeTruthy();
    expect(harness.routeNativeElement?.textContent).toContain('Algebra');
    expect(harness.routeNativeElement?.textContent).toContain('Programming');
    expect(page.courseRows().map(row => row['mode'])).toEqual(['TEACHER_KEY_ONLY', 'OFF']);
    page.setFilter('overrides');
    expect(page.courseRows().map(row => row['id'])).toEqual(['c1']);
    page.setFilter('inherits');
    expect(page.courseRows().map(row => row['id'])).toEqual(['c2']);
    page.setFilter('all');
    page.setSelected(['c1', 'c2']);
    page.reason.set('Same reason');
    page.requestApply();
    expect(models.bulkCoursePolicyImpact).toHaveBeenCalledWith(
      'TUTOR',
      ['c1', 'c2'],
      'ORGANIZATION',
    );
    page.confirmBulk();
    expect(models.saveCoursePolicies).toHaveBeenCalledWith(
      'TUTOR',
      expect.objectContaining({
        courseIds: ['c1', 'c2'],
        versions: { c1: 2 },
        reason: 'Same reason',
      }),
      expect.any(String),
    );
    page.setSelected(['c1', 'c2']);
    page.reason.set('Remove reason');
    page.requestRemoval();
    page.confirmBulk();
    expect(models.removeCoursePolicies).toHaveBeenCalledWith(
      'TUTOR',
      expect.objectContaining({
        courseIds: ['c1'],
        versions: { c1: 2 },
        reason: 'Remove reason',
      }),
      expect.any(String),
    );
  });

  it('hidesTheCoursesTabForAgent', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().some(tab => tab.id === 'courses')).toBe(false);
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
    page.reason.set('Reason');

    vi.mocked(models.bulkCoursePolicyImpact).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    page.requestApply();
    expect(page.error()).toContain('errors.conflict');

    vi.mocked(models.bulkCoursePolicyImpact).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 404, error: { course_ids: ['c1'] } })),
    );
    page.requestApply();
    expect(page.error()).toContain('Courses missing: Algebra');
    expect(page.error()).toContain('Algebra');

    vi.mocked(models.bulkCoursePolicyImpact).mockReturnValueOnce(
      of({ function: 'TUTOR', mode: 'ORGANIZATION', coursesAffected: 1 }),
    );
    vi.mocked(models.saveCoursePolicies).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Invalid mode' } })),
    );
    page.requestApply();
    page.confirmBulk();
    expect(page.error()).toBe('Invalid mode');
  });

  it('requiresAReasonBeforeRemovingCourseExceptions', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.setSelected(['c1']);
    page.requestRemoval();
    expect(page.confirming()).toBeNull();
    expect(page.error()).toContain('reasonRequired');
    expect(models.removeCoursePolicies).not.toHaveBeenCalled();
  });

  it('routesRowEditAndRemovalThroughTheSingleCourseEndpoints', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    const row = page.courseRows()[0];
    page.onRowAction({ row, action: { id: 'edit', label: 'Edit' } });
    page.reason.set('Update one course');
    page.effectiveAt.set('2030-01-01T12:00');
    page.requestApply();
    expect(models.coursePolicyImpact).toHaveBeenCalledWith('TUTOR', 'c1', 'TEACHER_KEY_ONLY');
    page.confirmBulk();
    expect(models.saveCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c1',
      expect.objectContaining({ version: 2, reason: 'Update one course' }),
      expect.any(String),
    );

    page.onRowAction({ row, action: { id: 'remove', label: 'Remove' } });
    page.reason.set('Restore organization rule');
    page.requestRemoval();
    page.confirmBulk();
    expect(models.removeCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c1',
      expect.objectContaining({ version: 2, reason: 'Restore organization rule' }),
    );
  });
});
