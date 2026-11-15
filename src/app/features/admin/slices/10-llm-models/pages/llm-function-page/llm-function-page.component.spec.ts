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

  it('landsOnSettingsAndScrollsToTheExceptionsForTheOldCoursesUrl', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const harness = await RouterTestingHarness.create('/admin/llm/models/tutor?tab=courses');
    harness.detectChanges();
    const page = harness.routeDebugElement?.componentInstance as LlmFunctionPageComponent;
    expect(page.activeTab()).toBe('settings');
    await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('listsOnlyTheExceptionsWithTheCountAndTheOthersLine', async () => {
    const { harness, page, root } = await settings();
    const section = root.querySelector('#course-exceptions')!;
    expect(section.textContent).toContain('exceptions.title');
    expect(section.textContent).toContain('exceptions.otherUse');
    expect(page.exceptionCount()).toBe(1);
    expect(page.otherCourses()).toBe(2);
    expect(page.courseRows().map(row => row['id'])).toEqual(['c1']);
    expect(section.textContent).toContain('Algebra');
    expect(section.textContent).not.toContain('Programming');
    const labels = Array.from(section.querySelectorAll('.row-actions button')).map(button =>
      button.textContent?.trim(),
    );
    expect(labels).toEqual(['admin.llm.functionPage.edit', 'admin.llm.functionPage.remove']);
    expect(section.querySelector('generic-pagination')).toBeNull();
    expect(section.querySelector('generic-input')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.bulk-bar')).toBeNull();
  });

  it('saysEveryCourseUsesTheConfigurationWhenThereAreNoExceptions', async () => {
    models.coursePoliciesResource.mockReturnValueOnce(resource([]));
    const { root } = await settings();
    const section = root.querySelector('#course-exceptions')!;
    expect(section.textContent).toContain('exceptions.allUse');
    expect(section.querySelector('generic-table')).toBeNull();
    expect(section.querySelector('generic-button')).toBeTruthy();
  });

  it('searchesTheCohortPeriodAndOnlyAmongTheExceptions', async () => {
    const { page } = await settings();
    page.setQuery('2026');
    expect(page.exceptionRows().map(row => row['id'])).toEqual(['c1']);
    page.setQuery('2027');
    expect(page.exceptionRows()).toEqual([]);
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

  const customize = async () => {
    const ctx = await settings();
    ctx.page.openCustomize();
    ctx.harness.detectChanges();
    return ctx;
  };

  it('customizeStepOneListsOnlyTheCoursesOnTheGeneralConfiguration', async () => {
    const { harness, page, root } = await customize();
    expect(page.pickCandidates().map(row => row['id'])).toEqual(['c2', 'c3']);
    const next = () =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('generic-modal [footer] button')).pop()!;
    expect(next().disabled).toBe(true);
    page.setPickSelected(['c2']);
    harness.detectChanges();
    expect(next().disabled).toBe(false);
    page.setPickQuery('Databases');
    expect(page.pickCandidates().map(row => row['id'])).toEqual(['c3']);
  });

  const stepTwo = async (ids: string[]) => {
    const ctx = await customize();
    (ctx.page as unknown as { confirmPolicyChange: unknown }).confirmPolicyChange = () =>
      of({ confirmed: true, acknowledgeDependents: false });
    ctx.page.setPickSelected(ids);
    ctx.page.pickNext();
    ctx.harness.detectChanges();
    const editor = (
      ctx.page as unknown as { applyEditor(): LlmFunctionPolicyComponent }
    ).applyEditor();
    editor.reason.set('Because');
    return { ...ctx, editor };
  };

  it('customizeStepTwoSavesSeveralCoursesWithTheBulkCall', async () => {
    const { page, editor, root } = await stepTwo(['c2', 'c3']);
    expect(page.pickOpen()).toBe(false);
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
    expect(page.pickSelected()).toEqual([]);
  });

  it('customizeStepTwoUsesTheSingleCallForOneCourseAndCanGoBack', async () => {
    const { harness, page, editor } = await stepTwo(['c2']);
    editor.save();
    expect(models.saveCoursePolicy).toHaveBeenCalledWith(
      'TUTOR',
      'c2',
      expect.objectContaining({ reason: 'Because' }),
      expect.any(String),
    );
    expect(models.saveCoursePolicies).not.toHaveBeenCalled();
    page.openCustomize();
    page.setPickSelected(['c3']);
    page.pickNext();
    page.pickBack();
    harness.detectChanges();
    expect(page.pickOpen()).toBe(true);
    expect(page.pickSelected()).toEqual(['c3']);
  });

  it('refusesMoreCoursesThanTheBulkLimit', async () => {
    const { page } = await customize();
    page.setPickSelected(Array.from({ length: 201 }, (_, index) => `x${index}`));
    page.pickNext();
    expect(page.applyIds()).toBeNull();
    expect(page.error()).toContain('selectionLimit');
  });

  it('theSummaryLinkScrollsToTheSectionWithoutChangingTab', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { harness, page, root } = await settings();
    const url = TestBed.inject(Router).url;
    root.querySelector<HTMLAnchorElement>('.summary a')!.click();
    harness.detectChanges();
    expect(scroll).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe(url);
    expect(page.activeTab()).toBe('settings');
    expect(root.querySelector('.summary a')?.getAttribute('href')).toBe('#course-exceptions');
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

  it('pointsTheAgentToTheTutorCoursesInsteadOfAUsageRule', async () => {
    const harness = await RouterTestingHarness.create('/admin/llm/models/agent');
    harness.detectChanges();
    const link = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a.settings-link');
    expect(link?.getAttribute('href')).toBe('/admin/llm/models/tutor#course-exceptions');
    expect(harness.routeNativeElement?.querySelector('app-llm-function-policy')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('#course-exceptions')).toBeNull();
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

  const tile = (page: LlmFunctionPageComponent, id: string) =>
    page.summary().find(item => item.id === id);

  it('summarizesTheFourSavedValuesAndLinksToTheCoursesTab', async () => {
    const { page, root } = await settings();
    expect(tile(page, 'model')?.value).toBe('llama-3.3-70b');
    expect(tile(page, 'credential')?.value).toBe('admin.llm.policy.segment.OFF');
    expect(tile(page, 'courses')?.value).toBe('1');
    expect(tile(page, 'courses')?.total).toBe('admin.llm.functionPage.summary.courseTotal');
    expect(root.querySelectorAll('.summary-tile')).toHaveLength(4);
    expect(root.querySelector('.summary a')?.getAttribute('href')).toBe('#course-exceptions');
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
    expect(root.querySelector('.summary a[href="#course-exceptions"]')).toBeNull();
  };
  it('hidesTheCoursesSummaryForAgent', () => hidesCoursesSummary('agent'));
  it('hidesTheCoursesSummaryForGenerator', () => hidesCoursesSummary('generator'));

  it('putsTheReadOnlySummaryOnTheRightAfterTheEditorsWithNoControls', async () => {
    const { root } = await settings();
    const layout = root.querySelector('.settings-layout')!;
    expect(layout.children[0].classList.contains('editors')).toBe(true);
    expect(layout.children[1].classList.contains('summary-col')).toBe(true);
    expect(root.querySelectorAll('.summary .summary-tile')).toHaveLength(4);
    expect(
      root.querySelector('.summary input, .summary button, .summary generic-segmented'),
    ).toBeNull();
    expect(root.querySelector('.summary app-llm-function-policy')).toBeNull();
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

  it('showsTheTutorNoteInTheCredentialCardForTheAgent', async () => {
    const { page, root } = await settings('/admin/llm/models/agent');
    const card = root.querySelector('.editors > generic-card')!;
    expect(card.textContent).toContain('agentFollowsTutor');
    expect(card.querySelector('a')?.getAttribute('href')).toBe(
      '/admin/llm/models/tutor#course-exceptions',
    );
    expect(card.querySelector('generic-segmented')).toBeNull();
    expect(root.querySelector('app-llm-function-policy')).toBeNull();
    expect(tile(page, 'credential')?.value).toBe('admin.llm.functions.inheritsTutor');
  });

  it('changingTheCredentialMarksThePolicyDirtyAndTheSummaryShowsItLiveAsUnsaved', async () => {
    const { harness, page, root } = await settings();
    expect(root.querySelector('.save-bar')).toBeNull();
    expect(tile(page, 'credential')?.unsaved).toBe(false);
    root
      .querySelectorAll<HTMLButtonElement>('app-llm-function-policy generic-segmented button')[1]
      .click();
    harness.detectChanges();
    expect(editorOf(page).mode()).toBe('TEACHER_KEY_ONLY');
    expect(page.settingsDirty()).toBe(true);
    expect(root.querySelector('.save-bar')).toBeTruthy();
    expect(tile(page, 'credential')?.value).toBe('admin.llm.policy.segment.TEACHER_KEY_ONLY');
    expect(tile(page, 'credential')?.unsaved).toBe(true);
    expect(root.querySelectorAll('.summary-tile')[1].textContent).toContain(
      'admin.llm.functionPage.summary.unsaved',
    );
  });

  it('marksTheLimitRowUnsavedWhenTheCapOrTheFallbackChanged', async () => {
    const { harness, page } = await settings();
    editorOf(page).onMode('TEACHER_KEY_ONLY');
    harness.detectChanges();
    expect(tile(page, 'limit')?.unsaved).toBe(false);
    editorOf(page).capAmount.set('99');
    harness.detectChanges();
    expect(tile(page, 'limit')?.unsaved).toBe(true);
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
    expect(root.querySelector('.summary .side-limits')).toBeNull();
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
});
