import { ApiError, type ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { RouterTestingHarness } from '@angular/router/testing';
import { expect, vi } from 'vitest';

import { unsavedChangesGuard } from '../../../../../../core/guards/unsaved-changes.guard';
import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmFunctionPolicyComponent } from '../../ui/llm-function-card/llm-function-policy.component';
import { LlmFunctionsPanelComponent } from '../llm-functions-panel/llm-functions-panel.component';
import { LlmFunctionPageComponent } from './llm-function-page.component';
import { NotebookSettingsService } from '../../data-access/notebook-settings.service';
import { NotebookSettingsPanelComponent } from '../notebook-settings-panel/notebook-settings-panel.component';

@Component({ standalone: true, template: '<p>Functions</p>' })
class FunctionsPageStub {}

/** The model editor has its own spec; here it only has to take its place in the settings tab. */
@Component({
  selector: 'app-llm-functions-panel',
  standalone: true,
  template: '',
  providers: [{ provide: LlmFunctionsPanelComponent, useExisting: FunctionsPanelStub }],
})
class FunctionsPanelStub {
  readonly scope = input<unknown>();
  readonly functionFilter = input<unknown>();
  readonly inlineModelEditor = input<boolean>(false);
  readonly hostPolicies = input<unknown>();
  readonly modelSaved = output<boolean>();
  readonly principalLabel = signal('llama-3.3-70b');
  readonly modelDirty = signal(false);
  readonly modelInvalid = signal(false);
  readonly modelChanges = signal<{ label: string; before: string; after: string }[]>([]);
  readonly calls: string[] = [];
  readonly discardModel = vi.fn(() => {
    this.modelDirty.set(false);
    this.modelChanges.set([]);
  });
  readonly saveModel = vi.fn(() => this.calls.push('model'));
}

const resource = <T>(value: T) => ({
  value: signal(value),
  hasValue: () => true,
  isLoading: signal(false),
  error: signal<unknown>(undefined),
  reload: vi.fn(),
});

/** A resource in the error state: like Angular's, reading its value throws. */
const failedResource = () => ({
  value: () => {
    throw new Error('Resource is currently in an error state');
  },
  hasValue: () => false,
  isLoading: signal(false),
  error: signal<unknown>(new Error('404')),
  reload: vi.fn(),
});

const editorOf = (page: LlmFunctionPageComponent): LlmFunctionPolicyComponent =>
  (page as unknown as { policyEditor(): LlmFunctionPolicyComponent }).policyEditor();

describe('LlmFunctionPageComponent', () => {
  const catalog = {
    ensureLoaded: vi.fn(),
    reload: vi.fn(),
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
      {
        id: 'c3',
        name: 'Databases',
        status: 'ACTIVE',
        startDate: '2028-03-01',
        endDate: '2028-12-01',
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
    policyImpact: vi.fn(() =>
      of({ function: 'TUTOR', mode: 'TEACHER_KEY_ONLY', coursesAffected: 3 }),
    ),
    saveCoursePolicy: vi.fn(() => of({})),
    removeCoursePolicy: vi.fn(() => of({})),
  };

  const notebookValues = {
    notebookEnabled: true,
    studentKeyEnabled: false,
    questions: { period: 'DAILY', limit: 40, resetDay: null, resetHour: 0, resetMinute: 0 },
    files: { maxFiles: 10, maxFileMb: 20, maxLinksAndNotes: 8 },
    teacherLimits: {
      questions: { daily: 200, weekly: 1000, monthly: 3000 },
      maxFiles: 50,
      maxFileMb: 24,
      maxLinksAndNotes: 30,
    },
  } as const;
  const notebook = {
    settings: vi.fn(() =>
      of({
        ...notebookValues,
        serviceDefaults: notebookValues,
        technical: { maxFileMb: 24, maxFiles: 500, maxQuestions: 100000, maxLinksAndNotes: 500 },
        customizedCourses: [],
        updatedAt: null,
        updatedBy: null,
      }),
    ),
    save: vi.fn(),
  };

  beforeEach(() => {
    catalog.ensureLoaded.mockClear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n({
          'admin.llm.functionPage.errors.coursesMissing': 'Courses missing: {{ courses }}',
          'admin.llm.functionPage.selectCourse': 'Select {{ course }}',
        }),
        provideRouter([
          { path: 'admin/llm/models', component: FunctionsPageStub },
          {
            path: 'admin/llm/models/:function',
            component: LlmFunctionPageComponent,
            canDeactivate: [unsavedChangesGuard],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
          },
        ]),
        { provide: AdminCourseCatalogService, useValue: catalog },
        { provide: FunctionModelsService, useValue: models },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        { provide: NotebookSettingsService, useValue: notebook },
      ],
    });
    TestBed.overrideComponent(LlmFunctionPageComponent, {
      remove: { imports: [LlmFunctionsPanelComponent] },
      add: { imports: [FunctionsPanelStub] },
    });
  });

  it('rendersTheFunctionScreenWithOnlyTheSettingsAndHistoryTabs', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.functionKey()).toBe('TUTOR');
    expect(page.activeTab()).toBe('history');
    expect(
      harness.routeNativeElement?.querySelector('[role="heading"][aria-level="1"]'),
    ).toBeTruthy();
    expect(page.tabItems().map(tab => tab.id)).toEqual(['settings', 'history']);
  });

  it('givesOnlyTheCourseAgentANotebookTabBetweenSettingsAndHistory', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent?tab=notebook');
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().map(tab => tab.id)).toEqual(['settings', 'notebook', 'history']);
    expect(page.activeTab()).toBe('notebook');
    expect(harness.routeNativeElement?.querySelector('app-notebook-settings-panel')).toBeTruthy();
  });

  it('fallsBackToSettingsWhenTheNotebookTabIsAskedOnAnotherFunction', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=notebook');
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().map(tab => tab.id)).toEqual(['settings', 'history']);
    expect(page.activeTab()).toBe('settings');
    expect(harness.routeNativeElement?.querySelector('app-notebook-settings-panel')).toBeNull();
  });

  it('asksBeforeLeavingWithUnsavedNotebookEdits', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent?tab=notebook');
    harness.detectChanges();
    await harness.fixture.whenStable();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    const panel = harness.routeDebugElement?.query(
      element => element.componentInstance instanceof NotebookSettingsPanelComponent,
    )?.componentInstance as NotebookSettingsPanelComponent & {
      setFiles: (field: 'maxFiles' | 'maxFileMb', value: string) => void;
    };
    panel.setFiles('maxFiles', '5');
    expect(page.notebookDirty()).toBe(true);

    const leave = page.canLeave('/admin/llm/models') as Promise<boolean>;
    page.answerLeave(false);
    await expect(leave).resolves.toBe(false);
    expect(page.canLeave('/admin/llm/models/agent?tab=history')).toBe(true);
  });

  it('formats history dates in the active language', async () => {
    models.policyHistoryResource.mockReturnValueOnce(
      resource([{ action: 'UPDATED', changedAt: '2026-11-17T04:29:00Z', reason: 'test' }]) as never,
    );
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    harness.detectChanges();
    const date = new Date('2026-11-17T04:29:00Z');
    expect(harness.routeNativeElement?.querySelector('.history-list')?.textContent).toContain(
      date.toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }),
    );
  });

  it('tells a course without its own exception apart from a failed history', async () => {
    const missing = failedResource();
    // The interceptor turns the 404 into an ApiError, as in the live page.
    missing.error.set(
      new ApiError(
        { status: 404, code: 'LLM_COURSE_COHORT_NOT_FOUND' } as unknown as ProblemDetails,
        null,
      ),
    );
    models.policyHistoryResource
      .mockReturnValueOnce(resource([]))
      .mockReturnValueOnce(missing as never);
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.historyCourseId.set('a1');
    harness.detectChanges();
    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).toContain('admin.llm.functionPage.historyNoException');
    expect(text).not.toContain('admin.llm.functionPage.historyError');

    missing.error.set(new HttpErrorResponse({ status: 500 }));
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain(
      'admin.llm.functionPage.historyError',
    );
  });

  it('landsOnSettingsAndScrollsToTheExceptionsForTheOldCoursesUrl', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.activeTab()).toBe('settings');
    await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('listsEveryCourseInOneTableWithTheCustomizedOnesFirst', async () => {
    const { harness, page, root } = await settings();
    const section = root.querySelector('#course-exceptions')!;
    expect(section.textContent).toContain('functionPage.courses.title');
    expect(page.exceptionCount()).toBe(1);
    expect(page.otherCourses()).toBe(2);
    expect(page.courseRows().map(row => row['id'])).toEqual(['c1', 'c2', 'c3']);
    expect(section.textContent).toContain('Algebra');
    expect(section.textContent).toContain('Programming');
    const labels = Array.from(section.querySelectorAll('.row-actions')).map(cell =>
      Array.from(cell.querySelectorAll('button')).map(button => button.textContent?.trim()),
    );
    expect(labels).toEqual([
      ['admin.llm.functionPage.edit', 'admin.llm.functionPage.remove'],
      ['admin.llm.functionPage.customizeOne'],
      ['admin.llm.functionPage.customizeOne'],
    ]);
    expect(page.courseRows()[1]['effectiveMode']).toBe('admin.llm.functionPage.sourceGeneral');
    expect(section.querySelector('generic-pagination')).toBeNull();
    expect(section.querySelector('generic-input')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.bulk-bar')).toBeNull();
  });

  it('readsTheCourseCatalogAgainOnEntering_soCoursesCreatedOrClosedSinceCount', async () => {
    await settings();

    expect(catalog.ensureLoaded).toHaveBeenCalled();
    expect(catalog.reload).toHaveBeenCalledTimes(1);
  });

  it('anExceptionOfACourseTheCatalogDoesNotListCountsNowhere', async () => {
    const own = (
      courseId: string,
    ): {
      courseId: string;
      courseName: string;
      function: string;
      mode: string;
      version: number;
      fallbackToOrganization: boolean;
      aiHoldHours: number;
      updatedAt: null;
      pendingRemoval: boolean;
    } => ({
      courseId,
      courseName: courseId,
      function: 'TUTOR',
      mode: 'TEACHER_KEY_ONLY',
      version: 2,
      fallbackToOrganization: true,
      aiHoldHours: 72,
      updatedAt: null,
      pendingRemoval: false,
    });
    models.coursePoliciesResource.mockReturnValueOnce(resource([own('c1'), own('closed')]));
    const { page } = await settings();

    expect(page.exceptionCount()).toBe(1);
    expect(page.otherCourses()).toBe(2);
  });

  it('offersToCustomizeEveryCourseWhenNoneHasItsOwnRule', async () => {
    models.coursePoliciesResource.mockReturnValueOnce(resource([]));
    const { page, root } = await settings();
    const section = root.querySelector('#course-exceptions')!;
    expect(section.querySelector('generic-table')).toBeTruthy();
    expect(page.courseRows().every(row => !row['hasException'])).toBe(true);
  });

  it('keepsThePageWorkingWhenTheCourseExceptionsCannotBeRead', async () => {
    models.coursePoliciesResource.mockReturnValueOnce(failedResource() as never);
    const { page, root } = await settings();
    const section = root.querySelector('#course-exceptions')!;
    expect(page.exceptionCount()).toBe(0);
    expect(section.textContent).toContain('exceptions.loadError');
    expect(section.querySelector('generic-table')).toBeNull();
  });

  it('blocksSavingWithoutBreakingThePageWhenThePoliciesCannotBeRead', async () => {
    models.policiesResource.mockReturnValueOnce(failedResource() as never);
    const { page } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');

    expect(page.policyOfFunction()).toBeNull();
    expect(page.organizationMode()).toBe('ORGANIZATION');
    expect(page.policyUnreadable()).toBe(true);
    expect(page.saveBlocked()).toBe(true);
    page.openReview();
    expect(page.reviewOpen()).toBe(false);
  });

  it('asksForTheCourseCatalogWhenSwitchingToAFunctionWithCourseExceptions', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/generator?tab=settings');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(catalog.ensureLoaded).not.toHaveBeenCalled();

    await harness.navigateByUrl('/admin/llm/models/tutor?tab=settings');

    expect(harness.routeDebugElement?.componentInstance).toBe(page);
    expect(catalog.ensureLoaded).toHaveBeenCalled();
  });

  it('answersTheFirstLeaveAsStayWhenASecondOneArrivesWithTheDialogOpen', async () => {
    const { page } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');

    const first = page.canLeave('/admin/llm/models') as Promise<boolean>;
    const second = page.canLeave('/admin/llm/models') as Promise<boolean>;

    await expect(first).resolves.toBe(false);
    page.answerLeave(true);
    await expect(second).resolves.toBe(true);
  });

  it('filtersByOwnRuleAndSearchesTheCohortPeriod', async () => {
    const { page } = await settings();
    expect(page.filterOptions().map(option => option.value)).toEqual(['all', 'own', 'general']);
    page.setCourseFilter('own');
    expect(page.tableRows().map(row => row['id'])).toEqual(['c1']);
    page.setCourseFilter('general');
    expect(page.tableRows().map(row => row['id'])).toEqual(['c2', 'c3']);
    page.setCourseFilter('nonsense');
    expect(page.courseFilter()).toBe('general');
    page.clearCourseFilters();
    page.setQuery('2027');
    expect(page.tableRows().map(row => row['id'])).toEqual(['c2']);
  });

  it('editAndRemoveOpenTheExistingDialogs', async () => {
    const { harness, page, root } = await settings();
    const buttons = root.querySelectorAll<HTMLElement>('#course-exceptions .row-actions button');
    buttons[0].click();
    harness.detectChanges();
    expect(page.applyIds()).toEqual(['c1']);
    expect(page.applyPolicy()?.mode).toBe('TEACHER_KEY_ONLY');
    expect(root.querySelector('generic-modal app-llm-function-policy')).toBeTruthy();
    page.closeApply();
    buttons[1].click();
    harness.detectChanges();
    expect(page.removeIds()).toEqual(['c1']);
    page.confirmRemoval();
    expect(page.error()).toContain('reasonRequired');
    page.reason.set('Remove reason');
    page.confirmRemoval();
    expect(models.removeCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c1',
      expect.objectContaining({ version: 2, reason: 'Remove reason' }),
    );
  });

  const customizeSelected = async (ids: string[]) => {
    const ctx = await settings();
    (ctx.page as unknown as { confirmPolicyChange: unknown }).confirmPolicyChange = () =>
      of({ confirmed: true, acknowledgeDependents: false });
    ctx.page.setSelected(ids);
    ctx.harness.detectChanges();
    ctx.page.customizeSelected();
    ctx.harness.detectChanges();
    const editor = (
      ctx.page as unknown as { applyEditor(): LlmFunctionPolicyComponent }
    ).applyEditor();
    editor.reason.set('Because');
    return { ...ctx, editor };
  };

  it('showsTheSelectionBarOnlyWhileSomeCourseIsTicked', async () => {
    const { harness, page, root } = await settings();
    page.setSelected(['c2']);
    harness.detectChanges();
    expect(root.querySelector('.bulk-bar')?.textContent).toContain('bulk.count');
    page.setSelected([]);
    harness.detectChanges();
    expect(root.querySelector('.bulk-bar')).toBeNull();
  });

  it('customizesSeveralTickedCoursesWithTheBulkCall', async () => {
    const { page, editor, root } = await customizeSelected(['c2', 'c3']);
    expect(root.querySelectorAll('generic-modal')).toHaveLength(1);
    expect(editor.courseIds()).toEqual(['c2', 'c3']);
    editor.save();
    expect(models.saveCoursePolicies).toHaveBeenCalledWith(
      'TUTOR',
      expect.objectContaining({ courseIds: ['c2', 'c3'] }),
      expect.any(String),
    );
    expect(models.saveCoursePolicy).not.toHaveBeenCalled();
    expect(page.applyIds()).toBeNull();
    expect(page.selected()).toEqual([]);
  });

  it('customizesOneCourseFromItsRowWithTheSingleCall', async () => {
    const { page, root, harness } = await settings();
    (page as unknown as { confirmPolicyChange: unknown }).confirmPolicyChange = () =>
      of({ confirmed: true, acknowledgeDependents: false });
    root
      .querySelectorAll<HTMLElement>('#course-exceptions .row-actions')[1]
      .querySelector('button')!
      .click();
    harness.detectChanges();
    expect(page.applyIds()).toEqual(['c2']);
    const editor = (page as unknown as { applyEditor(): LlmFunctionPolicyComponent }).applyEditor();
    editor.reason.set('Because');
    editor.save();
    expect(models.saveCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c2',
      expect.objectContaining({ reason: 'Because' }),
      expect.any(String),
    );
    expect(models.saveCoursePolicies).not.toHaveBeenCalled();
  });

  it('refusesMoreCoursesThanTheBulkLimit', async () => {
    const { page } = await settings();
    page.setSelected(Array.from({ length: 201 }, (_, index) => `x${index}`));
    page.customizeSelected();
    expect(page.applyIds()).toBeNull();
    expect(page.error()).toContain('selectionLimit');
  });

  it('showsTheAffectedCoursesInTheBarAndTheReviewOnlyWhenThePolicyIsDirty', async () => {
    const { harness, page, stub, root } = await settings();
    stub.modelDirty.set(true);
    stub.modelChanges.set([{ label: 'Principal', before: 'a', after: 'b' }]);
    harness.detectChanges();
    expect(root.querySelector('.save-bar')?.textContent).not.toContain('functionPage.affects');
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    harness.detectChanges();
    expect(root.querySelector('.save-bar')?.textContent).toContain('functionPage.affects');
    page.openReview();
    harness.detectChanges();
    expect(root.querySelector('generic-modal')?.textContent).toContain('functionPage.affects');
  });

  it('namesTheCredentialOptionsCardAfterTheModeAndExplainsTheHoldWhenOff', async () => {
    models.policiesResource.mockReturnValueOnce(
      resource([{ function: 'EVALUATOR', mode: 'OFF', version: 1 }]),
    );
    const { harness, page, root } = await settings('/admin/llm/models/evaluator');
    const card = () => root.querySelectorAll('.editors > generic-card')[0];
    expect(card().textContent).toContain('policy.limits.OFF.title');
    expect(card().textContent).toContain('policy.limits.OFF.description');
    expect(card().querySelector('.hold-input')).toBeTruthy();
    editorOf(page).onMode('TEACHER_KEY_ONLY');
    harness.detectChanges();
    expect(card().textContent).toContain('policy.limits.TEACHER_KEY_ONLY.title');
    expect(card().querySelector('generic-switch')).toBeTruthy();
  });

  it('mergesModelAndUsageRuleIntoOneSettingsTab', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=policy');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.tabItems().map(tab => tab.id)).toEqual(['settings', 'history']);
    expect(page.activeTab()).toBe('settings');
  });

  it('showsTheAgentUsageRuleAndCourseExceptions', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent');
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('a.settings-link')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-llm-function-policy')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('#course-exceptions')).toBeTruthy();
  });

  it('redirectsUnknownFunctionNamesToTheModelCatalog', async () => {
    await RouterTestingHarness.create('/admin/llm/models/unknown?tab=history');
    expect(TestBed.inject(Router).url).toBe('/admin/llm/models');
  });

  it('hasNoExceptionsSectionForPlatformOnlyFunctions', async () => {
    const { root } = await settings('/admin/llm/models/generator');
    expect(root.querySelector('#course-exceptions')).toBeNull();
  });

  it('showsConflictMissingCourseAndValidationErrors', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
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
    // The auth interceptor hands a problem+json answer over as an ApiError, not the raw response:
    // a stale version must still read as a conflict, never as "check your connection".
    expect(
      page.requestErrorText(
        new ApiError({ status: 409, code: 'CONFLICT' } as ProblemDetails, null),
      ),
    ).toContain('errors.conflict');
    expect(
      page.requestErrorText(
        new ApiError({ status: 422, detail: 'Invalid reason' } as ProblemDetails, null),
      ),
    ).toBe('Invalid reason');
  });

  it('doesNotAskTwiceWhenTheLeaveIsRedirectedToTheOrganizationPath', async () => {
    const { page } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    const first = page.canLeave('/admin/llm/models') as Promise<boolean>;
    page.answerLeave(true);
    await expect(first).resolves.toBe(true);
    expect(page.canLeave('/o/tup/admin/llm/models')).toBe(true);
    expect(page.confirmingLeave()).toBe(false);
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
  });

  it('editsASingleCourseThroughTheSameDialogWithItsOwnRule', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    page.onRowAction('c1', 'edit');
    expect(page.applyIds()).toEqual(['c1']);
    expect(page.applyPolicy()?.mode).toBe('TEACHER_KEY_ONLY');
  });

  const settings = async (path = '/admin/llm/models/tutor') => {
    const harness = await RouterTestingHarness.create(path);
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    const stub = (page as unknown as { modelPanel(): FunctionsPanelStub }).modelPanel();
    return { harness, page, stub, root: harness.routeNativeElement! };
  };

  it('readsThePolicyAndTheExceptionsAgainWhenAScheduledChangePassedWhileTheTabWasHidden', async () => {
    const start = Date.now();
    const soon = new Date(start + 60_000).toISOString();
    const policies = resource([
      {
        function: 'TUTOR',
        mode: 'OFF',
        version: 1,
        pendingMode: 'ORGANIZATION',
        pendingEffectiveAt: soon,
      },
    ]);
    const exceptions = resource([]);
    models.policiesResource.mockReturnValueOnce(policies);
    models.coursePoliciesResource.mockReturnValueOnce(exceptions);
    await settings();
    expect(policies.reload).not.toHaveBeenCalled();

    // The tab was hidden for two minutes: the clock moved past the date, the timer did not fire.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start + 120_000);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    clock.mockRestore();

    expect(policies.reload).toHaveBeenCalledTimes(1);
    expect(exceptions.reload).toHaveBeenCalledTimes(1);
  });

  it('readsThePolicyAgainWhenCancellingTheScheduledChangeFails', async () => {
    const policies = resource([{ function: 'TUTOR', mode: 'OFF', version: 1 }]);
    models.policiesResource.mockReturnValueOnce(policies);
    const { page } = await settings();

    editorOf(page).policyStale.emit();

    expect(policies.reload).toHaveBeenCalledTimes(1);
  });

  it('hasNoSummaryColumnThatRepeatsTheEditors', async () => {
    const { root } = await settings();
    expect(root.querySelector('.summary-col, .summary')).toBeNull();
    expect(root.querySelector('.settings-layout > .editors')).toBeTruthy();
  });

  it('rendersTheCredentialCardFirstWithTheSegmentedControlAndNoOptionsCard', async () => {
    const { root } = await settings();
    const cards = root.querySelectorAll('.editors > generic-card');
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('app-llm-function-policy generic-segmented')).toBeTruthy();
    expect(cards[0].querySelector('input[type="radio"], generic-radio-group')).toBeNull();
    expect(cards[0].querySelector('.credential-limits')).toBeNull();
    expect(cards[1].querySelector('app-llm-functions-panel')).toBeTruthy();
    expect(cards[2].id).toBe('course-exceptions');
    expect(root.querySelector('app-llm-function-policy generic-option-cards')).toBeNull();
  });

  it('showsTheAgentCredentialEditorAndCourseExceptions', async () => {
    const { root } = await settings('/admin/llm/models/agent');
    expect(root.querySelector('app-llm-function-policy')).toBeTruthy();
    expect(root.querySelector('#course-exceptions')).toBeTruthy();
  });

  it('changingTheCredentialMarksThePolicyDirtyAndShowsTheSaveBar', async () => {
    const { harness, page, root } = await settings();
    expect(root.querySelector('.save-bar')).toBeNull();
    root
      .querySelectorAll<HTMLButtonElement>('app-llm-function-policy generic-segmented button')[1]
      .click();
    harness.detectChanges();
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    expect(page.settingsDirty()).toBe(true);
    expect(root.querySelector('.save-bar')).toBeTruthy();
  });

  it('showsTheTeacherKeyLimitsInTheCredentialCardBelowADividerOnlyWhenTheyApply', async () => {
    const { harness, page, root } = await settings();
    expect(root.querySelector('.side-limits')).toBeNull();
    editorOf(page).onMode('TEACHER_KEY_ONLY');
    harness.detectChanges();
    const cards = root.querySelectorAll('.editors > generic-card');
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('.credential-limits .side-limits generic-switch')).toBeTruthy();
    expect(cards[0].querySelector('.credential-limits')?.textContent).toContain(
      'policy.limits.TEACHER_KEY_ONLY.title',
    );
    editorOf(page).onMode('ORGANIZATION');
    harness.detectChanges();
    expect(root.querySelector('.credential-limits')).toBeNull();
  });

  it('keepsTheEditsAndTheBarWhenSwitchingTabsWithoutAskingAndHidesThePanel', async () => {
    const { harness, page, root } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    harness.detectChanges();
    await harness.navigateByUrl('/admin/llm/models/tutor?tab=history');
    harness.detectChanges();
    expect(page.activeTab()).toBe('history');
    expect(page.confirmingLeave()).toBe(false);
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    expect(root.querySelector('.settings-panel')?.hasAttribute('hidden')).toBe(true);
    expect(root.querySelector('.save-bar')).toBeTruthy();
    await harness.navigateByUrl('/admin/llm/models/tutor?tab=settings');
    harness.detectChanges();
    expect(root.querySelector('.save-bar')).toBeTruthy();
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    // The review opens from any tab.
    page.openReview();
    harness.detectChanges();
    expect(page.reviewOpen()).toBe(true);
  });

  it('asksOnlyWhenTheTargetLeavesThisFunctionPage', async () => {
    const { page } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    expect(page.canLeave('/admin/llm/models/tutor?tab=courses')).toBe(true);
    expect(page.confirmingLeave()).toBe(false);
    const otherFunction = page.canLeave('/admin/llm/models/evaluator') as Promise<boolean>;
    expect(page.confirmingLeave()).toBe(true);
    page.answerLeave(false);
    await expect(otherFunction).resolves.toBe(false);
    const otherPage = page.canLeave('/admin/users') as Promise<boolean>;
    expect(page.confirmingLeave()).toBe(true);
    page.answerLeave(true);
    await expect(otherPage).resolves.toBe(true);
  });

  it('leavingToAnotherRouteStillAsksThroughTheGuard', async () => {
    const { harness, page } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    const navigation = harness.navigateByUrl('/admin/llm/models');
    await vi.waitFor(() => expect(page.confirmingLeave()).toBe(true));
    page.answerLeave(false);
    await navigation;
    expect(TestBed.inject(Router).url).toContain('/admin/llm/models/tutor');
  });

  it('showsTheSaveBarOnlyWhenDirtyAndDiscardResetsBothEditors', async () => {
    const { harness, page, stub, root } = await settings();
    expect(root.querySelector('.save-bar')).toBeNull();
    const editor = editorOf(page);
    editor.mode.set('TEACHER_KEY_ONLY');
    stub.modelChanges.set([{ label: 'Principal', before: 'a', after: 'b' }]);
    stub.modelDirty.set(true);
    harness.detectChanges();
    expect(root.querySelector('.save-bar')).toBeTruthy();
    expect(page.changes().length).toBe(2);
    expect(root.querySelectorAll('.save-bar generic-button')).toHaveLength(2);
    page.discardSettings();
    harness.detectChanges();
    expect(stub.discardModel).toHaveBeenCalled();
    expect(editor.mode()).toBe('OFF');
    expect(root.querySelector('.save-bar')).toBeNull();
  });

  it('asksForReasonAndDateOnlyWhenThePolicyChanged', async () => {
    const { harness, page, stub, root } = await settings();
    stub.modelChanges.set([{ label: 'Principal', before: 'a', after: 'b' }]);
    stub.modelDirty.set(true);
    harness.detectChanges();
    page.openReview();
    harness.detectChanges();
    expect(root.querySelectorAll('.review-list li')).toHaveLength(1);
    expect(root.querySelector('generic-textarea')).toBeNull();
    page.closeReview();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    harness.detectChanges();
    page.openReview();
    harness.detectChanges();
    expect(root.querySelectorAll('.review-list li').length).toBeGreaterThan(1);
    expect(root.querySelector('generic-textarea')).toBeTruthy();
    expect(root.querySelector('generic-segmented')).toBeTruthy();
    page.confirmReview();
    expect(page.reviewError()).not.toBe('');
    expect(stub.saveModel).not.toHaveBeenCalled();
  });

  it('savesTheModelBeforeThePolicyAndKeepsTheFormDirtyWhenThePolicyFails', async () => {
    const { harness, page, stub } = await settings();
    const editor = editorOf(page);
    stub.modelDirty.set(true);
    stub.modelChanges.set([{ label: 'Principal', before: 'a', after: 'b' }]);
    editor.mode.set('TEACHER_KEY_ONLY');
    editor.reason.set('Because');
    vi.spyOn(editor, 'save').mockImplementation(() => {
      stub.calls.push('policy');
    });
    page.openReview();
    harness.detectChanges();
    page.confirmReview();
    expect(stub.calls).toEqual(['model']);
    stub.modelDirty.set(false);
    page.onModelSaved(true);
    expect(stub.calls).toEqual(['model', 'policy']);
    editor.failure.set('Boom');
    page.onPolicySaveDone(false);
    harness.detectChanges();
    expect(page.reviewError()).toContain('policyAfterModel');
    expect(page.reviewError()).toContain('Boom');
    expect(page.reviewOpen()).toBe(true);
    expect(page.reviewSaving()).toBe(false);
    expect(page.settingsDirty()).toBe(true);
    page.onPolicySaveDone(true);
    expect(page.reviewOpen()).toBe(true);
  });

  it('closesTheReviewOnceBothSavesSucceed', async () => {
    const { harness, page, stub } = await settings();
    const editor = editorOf(page);
    stub.modelDirty.set(true);
    editor.mode.set('TEACHER_KEY_ONLY');
    editor.reason.set('Because');
    vi.spyOn(editor, 'save').mockImplementation(() => undefined);
    page.openReview();
    harness.detectChanges();
    page.confirmReview();
    page.onModelSaved(true);
    page.onPolicySaveDone(true);
    expect(page.reviewOpen()).toBe(false);
    expect(page.notice()).toContain('savedSettings');
  });

  it('showsTheImpactInTheReviewDialogAndOpensNoSecondDialog', async () => {
    const { harness, page, root } = await settings();
    const editor = editorOf(page);
    editor.mode.set('TEACHER_KEY_ONLY');
    editor.reason.set('Because');
    harness.detectChanges();
    page.openReview();
    harness.detectChanges();
    expect(models.policyImpact).toHaveBeenCalledWith('TUTOR', 'TEACHER_KEY_ONLY');
    const review = root.querySelector('generic-modal');
    expect(review?.querySelector('app-function-policy-impact')).toBeTruthy();
    expect(review?.textContent).toContain('impact.coursesAffected');
    expect(review?.querySelector('generic-checkbox')).toBeNull();
    // The editor's confirmation answers from the review: no impact dialog is opened.
    let decision: unknown;
    page.confirmFromReview('TUTOR', 'TEACHER_KEY_ONLY').subscribe(value => (decision = value));
    expect(decision).toEqual({ confirmed: true, acknowledgeDependents: false });
    expect(document.querySelector('app-function-policy-impact-dialog')).toBeNull();
  });

  it('keepsTheConfirmDisabledUntilTheDependentsAreAcknowledged', async () => {
    const { harness, page, root } = await settings('/admin/llm/models/moderator');
    const editor = editorOf(page);
    editor.mode.set('TEACHER_KEY_ONLY');
    editor.reason.set('Because');
    harness.detectChanges();
    page.openReview();
    harness.detectChanges();
    const checkbox = root.querySelector<HTMLInputElement>('generic-modal generic-checkbox input')!;
    expect(checkbox).toBeTruthy();
    expect(page.canConfirmReview()).toBe(false);
    const save = vi.spyOn(editor, 'save').mockImplementation(() => undefined);
    page.confirmReview();
    expect(save).not.toHaveBeenCalled();
    checkbox.click();
    harness.detectChanges();
    expect(page.canConfirmReview()).toBe(true);
    let decision: unknown;
    page.confirmFromReview('MODERATOR', 'TEACHER_KEY_ONLY').subscribe(value => (decision = value));
    expect(decision).toEqual({ confirmed: true, acknowledgeDependents: true });
    page.confirmReview();
    expect(save).toHaveBeenCalled();
  });

  it('askedBeforeLeavingWithUnsavedChanges', async () => {
    const { page, stub } = await settings();
    expect(page.canLeave()).toBe(true);
    stub.modelDirty.set(true);
    const answer = page.canLeave() as Promise<boolean>;
    expect(page.confirmingLeave()).toBe(true);
    page.answerLeave(false);
    await expect(answer).resolves.toBe(false);
    expect(page.confirmingLeave()).toBe(false);
    const second = page.canLeave() as Promise<boolean>;
    page.answerLeave(true);
    await expect(second).resolves.toBe(true);
  });

  describe('theAuditOfTheCourseTable', () => {
    it('givenTheCourseTable_whenARowCheckboxIsNamed_thenItSaysTheCourseAndItsPeriod_notItsId', async () => {
      const { page, root } = await settings();
      const row = page.courseRows()[0];

      const label = page.selectRowLabel(row);

      expect(label).toContain('Select Algebra (');
      expect(label).toContain('2026');
      expect(label).not.toContain('c1');
      const box = root.querySelector<HTMLInputElement>(
        '#course-exceptions tbody input[type="checkbox"]',
      );
      expect(box?.getAttribute('aria-label')).toBe(label);
    });

    it('givenNoCourseWithItsOwnRule_whenFilteringThePersonalizedOnes_thenItSaysNoneHasARuleYet', async () => {
      models.coursePoliciesResource.mockReturnValueOnce(resource([]));
      const { harness, page, root } = await settings();

      page.setCourseFilter('own');
      harness.detectChanges();

      const section = root.querySelector('#course-exceptions')!;
      expect(section.textContent).toContain('functionPage.noOwnRulesTitle');
      expect(section.textContent).toContain('functionPage.noOwnRulesDescription');
      expect(section.textContent).toContain('functionPage.showAllCourses');
      expect(section.textContent).not.toContain('functionPage.filteredEmptyTitle');

      section.querySelector<HTMLButtonElement>('generic-empty-state button')!.click();
      harness.detectChanges();

      expect(page.courseFilter()).toBe('all');
      expect(section.querySelector('generic-table')).toBeTruthy();
    });

    it('givenCoursesWithTheirOwnRule_whenASearchFindsNone_thenItStillSaysTheFiltersFoundNothing', async () => {
      const { harness, page, root } = await settings();

      page.setCourseFilter('own');
      page.setQuery('nothing matches this');
      harness.detectChanges();

      const section = root.querySelector('#course-exceptions')!;
      expect(section.textContent).toContain('functionPage.filteredEmptyTitle');
      expect(section.textContent).not.toContain('functionPage.noOwnRulesTitle');
    });

    it('givenTwoCohortsOfTheSameCourse_whenTheHistoryFilterListsThem_thenThePeriodTellsThemApart', async () => {
      const before = catalog.entries();
      catalog.entries.set([
        {
          id: 'a1',
          name: 'Programming',
          status: 'ACTIVE',
          startDate: '2026-03-01',
          endDate: '2026-07-01',
        },
        {
          id: 'a2',
          name: 'Programming',
          status: 'ACTIVE',
          startDate: '2027-03-01',
          endDate: '2027-07-01',
        },
        { id: 'a3', name: 'No dates', status: 'ACTIVE', startDate: '', endDate: '' },
      ]);
      const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
      const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;

      const labels = page.historyCourseOptions().map(option => option.label);

      expect(labels[1]).toContain('Programming · ');
      expect(labels[1]).toContain('2026');
      expect(labels[2]).toContain('2027');
      expect(labels[1]).not.toBe(labels[2]);
      expect(labels[3]).toBe('No dates');
      page.historyCourseId.set('a2');
      expect(page.historyCourseName()).toBe(labels[2]);
      catalog.entries.set(before);
    });
  });

  describe('theTabsAndTheUrl', () => {
    it('givenTheHistoryTab_whenGoingBackToSettings_thenTheUrlSaysSettings', async () => {
      const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=history');
      harness.detectChanges();
      const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
      const router = TestBed.inject(Router);
      const links =
        harness.routeNativeElement!.querySelectorAll<HTMLAnchorElement>('generic-nav-tabs a');

      links[0].click();
      await harness.fixture.whenStable();

      expect(router.url).toBe('/admin/llm/models/tutor?tab=settings');
      expect(page.activeTab()).toBe('settings');
    });

    it('givenAnOrganizationUrl_whenTheTabsAreBuilt_thenTheyStayOnThatSamePath', async () => {
      TestBed.inject(Router).resetConfig([
        { path: 'o/:slug/admin/llm/models/:function', component: LlmFunctionPageComponent },
      ]);
      const harness = await RouterTestingHarness.create(
        '/o/tup/admin/llm/models/tutor?tab=history',
      );
      harness.detectChanges();
      const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
      const router = TestBed.inject(Router);

      // A link without `/o/<org>` is redirected: the tab must change on the URL being looked at.
      expect(page.tabItems().map(tab => tab.link)).toEqual([
        '/o/tup/admin/llm/models/tutor',
        '/o/tup/admin/llm/models/tutor',
      ]);
      expect(page.tabItems().map(tab => tab.href)).toEqual([
        '/o/tup/admin/llm/models/tutor?tab=settings',
        '/o/tup/admin/llm/models/tutor?tab=history',
      ]);

      harness
        .routeNativeElement!.querySelectorAll<HTMLAnchorElement>('generic-nav-tabs a')[0]
        .click();
      await harness.fixture.whenStable();

      expect(router.url).toBe('/o/tup/admin/llm/models/tutor?tab=settings');
      expect(page.activeTab()).toBe('settings');
    });
  });

  it('givenThePoliciesOfThePage_whenTheModelEditorRenders_thenItReceivesThemInsteadOfReadingAgain', async () => {
    const { page, stub } = await settings();

    expect(stub.hostPolicies()).toBe(page.policyList());
    expect(page.policyList()).toEqual([{ function: 'TUTOR', mode: 'OFF', version: 1 }]);
    expect(models.policiesResource).toHaveBeenCalledTimes(1);
  });
});
