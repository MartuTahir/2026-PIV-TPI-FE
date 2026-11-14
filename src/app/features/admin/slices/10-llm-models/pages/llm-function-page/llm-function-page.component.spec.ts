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
  isLoading: signal(false),
  error: signal<unknown>(undefined),
  reload: vi.fn(),
});

const editorOf = (page: LlmFunctionPageComponent): LlmFunctionPolicyComponent =>
  (page as unknown as { policyEditor(): LlmFunctionPolicyComponent }).policyEditor();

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
    policyImpact: vi.fn(() =>
      of({ function: 'TUTOR', mode: 'TEACHER_KEY_ONLY', coursesAffected: 3 }),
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

  const settings = async (path = '/admin/llm/models/tutor') => {
    const harness = await RouterTestingHarness.create(path);
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    const stub = (page as unknown as { modelPanel(): FunctionsPanelStub }).modelPanel();
    return { harness, page, stub, root: harness.routeNativeElement! };
  };

  const tile = (page: LlmFunctionPageComponent, id: string) =>
    page.summary().find(item => item.id === id);

  it('summarizesTheFourSavedValuesAndLinksToTheCoursesTab', async () => {
    const { page, root } = await settings();
    expect(tile(page, 'model')?.value).toBe('llama-3.3-70b');
    expect(tile(page, 'credential')?.value).toBe('');
    expect(tile(page, 'courses')?.value).toBe('1');
    expect(tile(page, 'courses')?.total).toBe('admin.llm.functionPage.summary.courseTotal');
    expect(root.querySelectorAll('.summary-tile')).toHaveLength(4);
    expect(root.querySelector('.summary a')?.getAttribute('href')).toBe(
      '/admin/llm/models/tutor?tab=courses',
    );
  });

  it('saysTheSpendingLimitDoesNotApplyOutsideTheTeacherKeyWithFallback', async () => {
    const { page } = await settings();
    expect(tile(page, 'limit')?.value).toBe('admin.llm.functionPage.summary.notApplicable');
    expect(tile(page, 'limit')?.muted).toBe(true);
  });

  it('showsTheFallbackLimitForTheTeacherKey', async () => {
    models.policiesResource.mockReturnValueOnce(
      resource([
        {
          function: 'TUTOR',
          mode: 'TEACHER_KEY_ONLY',
          version: 3,
          fallbackToOrganization: true,
          fallbackCapUsd: 50,
          fallbackCapPeriod: 'MONTH',
        },
      ]),
    );
    const { page } = await settings();
    expect(tile(page, 'limit')?.value).toBe('admin.llm.functionPage.summary.limitValue');
    expect(tile(page, 'limit')?.muted).toBe(false);
  });

  const hidesCoursesSummary = async (fn: string): Promise<void> => {
    const { page, root } = await settings(`/admin/llm/models/${fn}`);
    expect(tile(page, 'courses')).toBeUndefined();
    expect(root.querySelectorAll('.summary-tile')).toHaveLength(3);
    expect(root.querySelector('.summary a[href*="tab=courses"]')).toBe(
      root.querySelector('.summary .settings-link'),
    );
  };
  it('hidesTheCoursesSummaryForAgent', () => hidesCoursesSummary('agent'));
  it('hidesTheCoursesSummaryForGenerator', () => hidesCoursesSummary('generator'));

  it('rendersTheCredentialEditorInTheSummaryAndOnlyTheModelCardOnTheRight', async () => {
    const { root } = await settings();
    expect(root.querySelector('.settings-layout > .summary-col dl.summary')).toBeTruthy();
    expect(root.querySelectorAll('.summary .summary-tile')).toHaveLength(4);
    expect(root.querySelector('.summary .credential-editor app-llm-function-policy')).toBeTruthy();
    const cards = root.querySelectorAll('.editors > generic-card');
    expect(cards).toHaveLength(1);
    expect(cards[0].querySelector('app-llm-functions-panel')).toBeTruthy();
    expect(root.querySelector('.editors app-llm-function-policy')).toBeNull();
    expect(root.querySelectorAll('.summary generic-radio-group input[type="radio"]')).toHaveLength(
      3,
    );
    expect(root.querySelector('app-llm-function-policy generic-option-cards')).toBeNull();
  });

  it('showsTheTutorNoteInTheCredentialRowForTheAgent', async () => {
    const { root } = await settings('/admin/llm/models/agent');
    const row = root.querySelector('.summary .credential-editor');
    expect(row?.textContent).toContain('agentFollowsTutor');
    expect(row?.querySelector('a')?.getAttribute('href')).toBe(
      '/admin/llm/models/tutor?tab=courses',
    );
    expect(root.querySelector('app-llm-function-policy')).toBeNull();
  });

  it('changingTheCredentialRadioMarksThePolicyDirtyAndShowsTheBar', async () => {
    const { harness, page, root } = await settings();
    expect(root.querySelector('.save-bar')).toBeNull();
    const radios = root.querySelectorAll<HTMLInputElement>(
      'app-llm-function-policy input[type="radio"]',
    );
    radios[1].click();
    harness.detectChanges();
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    expect(page.settingsDirty()).toBe(true);
    expect(root.querySelector('.save-bar')).toBeTruthy();
  });

  it('showsTheTeacherKeyLimitsInTheirOwnCardOnTheRightNotInTheSummary', async () => {
    const { harness, page, root } = await settings();
    expect(root.querySelector('.side-limits')).toBeNull();
    editorOf(page).onMode('TEACHER_KEY_ONLY');
    harness.detectChanges();
    const cards = root.querySelectorAll('.editors > generic-card');
    expect(cards).toHaveLength(2);
    expect(cards[1].querySelector('.side-limits generic-switch')).toBeTruthy();
    expect(root.querySelector('.summary .side-limits')).toBeNull();
    editorOf(page).onMode('ORGANIZATION');
    harness.detectChanges();
    expect(root.querySelectorAll('.editors > generic-card')).toHaveLength(1);
  });

  it('keepsTheEditsAndTheBarWhenSwitchingTabsWithoutAskingAndHidesThePanel', async () => {
    const { harness, page, root } = await settings();
    editorOf(page).mode.set('TEACHER_KEY_ONLY');
    harness.detectChanges();
    await harness.navigateByUrl('/admin/llm/models/tutor?tab=courses');
    harness.detectChanges();
    expect(page.activeTab()).toBe('courses');
    expect(page.confirmingLeave()).toBe(false);
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    expect(root.querySelector('.settings-panel')?.hasAttribute('hidden')).toBe(true);
    expect(root.querySelector('.save-bar')).toBeTruthy();
    await harness.navigateByUrl('/admin/llm/models/tutor?tab=history');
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
});
