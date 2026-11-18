import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { I18nPort } from '../../../../../core/i18n';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import {
  GradeAdjustments,
  GradeChange,
  PublishRequest,
  RectificationDraft,
  Regrade,
  ReviewError,
} from '../../data-access/code-review.models';
import { ReviewBarComponent } from './review-bar.component';

const STAMP = '2026-10-20T10:00:00Z';

describe('ReviewBarComponent', () => {
  let fixture: ComponentFixture<ReviewBarComponent>;
  let root: HTMLElement;

  const component = (): ReviewBarComponent => fixture.componentInstance;
  const $ = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
  const $$ = (selector: string): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>(selector));
  const text = (): string => root.textContent ?? '';
  const flush = (): void => {
    TestBed.tick();
    fixture.detectChanges();
  };

  function setup(draftCount = 1, reviewReady = true): void {
    fixture.componentRef.setInput('draftCount', draftCount);
    fixture.componentRef.setInput('reviewReady', reviewReady);
    flush();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReviewBarComponent],
      providers: [provideSystemSettingsTesting(), provideFakeI18n()],
    });
    fixture = TestBed.createComponent(ReviewBarComponent);
    root = fixture.nativeElement as HTMLElement;
  });

  describe('regrade', () => {
    const regrade = (status: string, patch: Partial<Regrade> = {}): Regrade => ({
      regradeId: 'g1',
      attemptId: 'a1',
      codeReviewId: 'r1',
      baseCorrectionId: 'k1',
      submittedSha: 'b'.repeat(40),
      appliedCommentIds: ['c1'],
      regradeSnapshotSha: null,
      status,
      quality: null,
      verdict: null,
      errorReason: null,
      requestedAt: STAMP,
      completedAt: null,
      ...patch,
    });
    const button = (): HTMLButtonElement | null =>
      $$('.review-action button').find(item =>
        item.textContent?.includes('practicalReview.code.review.regrade.action'),
      ) as HTMLButtonElement | null;

    it('explains what is needed while no published round has a suggestion', () => {
      setup();

      expect(button()?.disabled).toBe(true);
      expect(text()).toContain('practicalReview.code.review.regrade.hint');
    });

    it('asks to re-grade when the last round has a suggestion', () => {
      setup();
      fixture.componentRef.setInput('regradeAvailable', true);
      flush();
      let asked = 0;
      component().regradeRequest.subscribe(() => (asked += 1));

      expect(button()?.disabled).toBe(false);
      expect(text()).not.toContain('practicalReview.code.review.regrade.hint');
      button()?.click();

      expect(asked).toBe(1);
    });

    it('waits while the re-correction is pending, and while another request is in flight', () => {
      setup();
      fixture.componentRef.setInput('regradeAvailable', true);
      fixture.componentRef.setInput('regrade', regrade('PENDING'));
      flush();

      expect(button()?.disabled).toBe(true);
      expect(text()).toContain('practicalReview.code.review.regrade.pending');

      fixture.componentRef.setInput('regrade', regrade('COMPLETED', { quality: 80 }));
      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      expect(button()?.disabled).toBe(true);
    });

    it('shows the grade with the suggestions and the verdict', () => {
      setup();
      const translate = vi.spyOn(TestBed.inject(I18nPort), 't');
      fixture.componentRef.setInput('regradeAvailable', true);
      fixture.componentRef.setInput(
        'regrade',
        regrade('COMPLETED', { quality: '72.50', verdict: 'NOT_PASSED' }),
      );
      flush();

      expect(translate).toHaveBeenCalledWith('practicalReview.code.review.regrade.completed', {
        quality: '72,5',
      });

      expect(text()).toContain('practicalReview.code.review.regrade.completed');
      expect(text()).toContain('practicalReview.code.review.regrade.verdict.notPassed');
      expect(button()?.disabled).toBe(false);
    });

    it('says when the delivery does not compile, and when the run failed', () => {
      setup();
      fixture.componentRef.setInput('regrade', regrade('NO_COMPILE'));
      flush();
      expect(text()).toContain('practicalReview.code.review.regrade.noCompile');

      fixture.componentRef.setInput('regrade', regrade('ERROR', { errorReason: 'TIMEOUT' }));
      flush();
      expect(text()).toContain('practicalReview.code.review.regrade.error');
    });

    it('shows neither the action nor the hint when the feature is off', () => {
      setup();
      fixture.componentRef.setInput('regradeHidden', true);
      flush();

      expect(button() ?? null).toBeNull();
      expect(text()).not.toContain('practicalReview.code.review.regrade.hint');
    });

    it('does not ask for a suggestion that is already there while the answer is awaited', () => {
      setup();
      fixture.componentRef.setInput('regradeNeedsSuggestion', false);
      flush();

      expect(button()?.disabled).toBe(true);
      expect(text()).not.toContain('practicalReview.code.review.regrade.hint');
    });

    it('waits for the re-corrections to be read before a second request', () => {
      setup();
      fixture.componentRef.setInput('regradeAvailable', true);
      fixture.componentRef.setInput('regradeBusy', true);
      flush();
      expect(button()?.disabled).toBe(true);

      fixture.componentRef.setInput('regradeBusy', false);
      flush();
      expect(button()?.disabled).toBe(false);
    });

    it('explains an unavailable runner apart from the other refusals', () => {
      setup();
      fixture.componentRef.setInput('reviewError', {
        action: 'regrade',
        kind: 'serviceDown',
        fields: [],
      } satisfies ReviewError);
      flush();

      expect(text()).toContain('practicalReview.code.review.errors.regrade.serviceDown');
    });

    it('shows the refusal of a re-correction in the review bar', () => {
      setup();
      fixture.componentRef.setInput('reviewError', {
        action: 'regrade',
        kind: 'conflict',
        fields: [],
      } satisfies ReviewError);
      flush();

      expect(text()).toContain('practicalReview.code.review.errors.regrade.conflict');
    });
  });

  describe('grade adjustment', () => {
    const typeGrade = (quality: string, reason: string): void => {
      component().adjustQuality.set(quality);
      component().adjustReason.set(reason);
      flush();
    };
    const adjustments = (
      revision: number,
      quality: number | null,
      requiredMinimumsMet: boolean | null = null,
      latestWaived = false,
    ): GradeAdjustments => ({
      attemptId: 'a1',
      currentRevision: revision,
      currentQuality: quality,
      requiredMinimumsMet,
      adjustments:
        revision < 2
          ? []
          : [
              {
                adjustmentId: 'j1',
                attemptId: 'a1',
                gradeRevision: revision,
                previousQuality: 70,
                quality: quality ?? 0,
                reason: 'Motivo',
                performedByUserId: 'p1',
                confirmedAt: STAMP,
                correctionId: null,
                codeReviewId: null,
                minimumsWaived: latestWaived,
              },
            ],
    });
    const adjustable = (info: GradeAdjustments): void => {
      setup(0, true);
      fixture.componentRef.setInput('adjustAvailable', true);
      fixture.componentRef.setInput('gradeAdjustments', info);
      flush();
    };

    it('publishes without a grade when the section is left empty', () => {
      setup();
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      component().openPublish();
      component().confirmPublish();

      expect(published).toEqual([{ summary: null, adjustment: null }]);
      expect(component().canPublish()).toBe(true);
    });

    it('publishes with the grade and its reason, reading a comma as a point', () => {
      setup();
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      component().openPublish();
      typeGrade('80,5', '  Compila: faltaba un punto y coma.  ');
      component().confirmPublish();

      expect(published).toEqual([
        {
          summary: null,
          adjustment: { quality: 80.5, reason: 'Compila: faltaba un punto y coma.' },
        },
      ]);
    });

    it('does not publish while a grade was started and is not valid, and again once cleared', () => {
      setup();
      component().openPublish();

      typeGrade('', 'Solo el motivo');
      expect(component().canPublish()).toBe(false);
      typeGrade('101', 'Fuera de rango');
      expect(component().canPublish()).toBe(false);
      typeGrade('80', '');
      expect(component().canPublish()).toBe(true);
      typeGrade('', '');
      expect(component().canPublish()).toBe(true);
    });

    it('closes the publish modal and keeps the typed grade when only the grade failed', () => {
      setup();
      component().openPublish();
      component().setPublishSummary('Revisión final');
      typeGrade('80', 'Motivo');
      component().confirmPublish();

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewError', {
        action: 'adjust',
        kind: 'failed',
        fields: [],
      } satisfies ReviewError);
      fixture.componentRef.setInput('reviewBusy', false);
      flush();

      expect(component().publishOpen()).toBe(false);
      expect(component().publishSummary()).toBe('');
      expect(component().adjustQuality()).toBe('80');
      expect(component().barNotice()).toBe('practicalReview.code.review.errors.adjust.failed');
    });

    it('asks to adjust the grade of a published round, apart from any publication', () => {
      setup(0, true);
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();
      const asked: GradeChange[] = [];
      component().gradeAdjust.subscribe(value => asked.push(value));

      component().openAdjust();
      expect(component().adjustOpen()).toBe(true);
      expect(component().canAdjust()).toBe(false);
      typeGrade('72.50', 'Con las sugerencias aplicadas.');
      component().confirmAdjust();
      expect(asked).toEqual([{ quality: 72.5, reason: 'Con las sugerencias aplicadas.' }]);

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewBusy', false);
      flush();
      expect(component().adjustOpen()).toBe(false);
      expect(component().adjustQuality()).toBe('');
    });

    it('confirms a grade without reason', () => {
      setup(0, true);
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();
      const asked: GradeChange[] = [];
      component().gradeAdjust.subscribe(value => asked.push(value));

      component().openAdjust();
      typeGrade('80', '');
      expect(component().canAdjust()).toBe(true);
      component().confirmAdjust();

      expect(asked).toEqual([{ quality: 80, reason: '' }]);
    });

    it('renders a single grade form even though two modals declare it', () => {
      setup(0, true);
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelectorAll('app-grade-adjustment-form').length).toBe(0);

      component().openAdjust();
      flush();
      expect(host.querySelectorAll('app-grade-adjustment-form').length).toBe(1);
      const ids = Array.from(host.querySelectorAll('[id]')).map(element => element.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('cannot adjust without a published round', () => {
      setup();

      component().openAdjust();

      expect(component().adjustOpen()).toBe(false);
    });

    it('keeps the adjust modal open with its error when the grade is refused', () => {
      setup();
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();
      component().openAdjust();
      typeGrade('72.50', 'Motivo');
      component().confirmAdjust();

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewError', {
        action: 'adjust',
        kind: 'conflict',
        fields: [],
      } satisfies ReviewError);
      fixture.componentRef.setInput('reviewBusy', false);
      flush();

      expect(component().adjustOpen()).toBe(true);
      expect(component().adjustQuality()).toBe('72.50');
      expect(component().adjustNotice()).toBe('practicalReview.code.review.errors.adjust.conflict');
      expect(component().barNotice()).toBeNull();
    });

    it('explains an attempt the Motor grades by hand and keeps the typed grade', () => {
      setup();
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();
      component().openAdjust();
      typeGrade('72.50', 'Motivo');
      component().confirmAdjust();

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewError', {
        action: 'adjust',
        kind: 'manualGrading',
        fields: [],
      } satisfies ReviewError);
      fixture.componentRef.setInput('reviewBusy', false);
      flush();

      expect(component().adjustOpen()).toBe(true);
      expect(component().adjustQuality()).toBe('72.50');
      expect(component().adjustNotice()).toBe(
        'practicalReview.code.review.errors.adjust.manualGrading',
      );
    });

    it('shows the grade in force only after a teacher confirmed a revision', () => {
      setup();
      fixture.componentRef.setInput('gradeAdjustments', adjustments(1, 70));
      flush();
      expect(component().gradeLine()).toBeNull();

      fixture.componentRef.setInput('gradeAdjustments', adjustments(2, 80));
      flush();
      expect(text()).toContain('practicalReview.code.review.grade.line');
    });

    it('asks to confirm a grade that waives the minimums before sending it', () => {
      adjustable(adjustments(1, 70, false));
      const asked: GradeChange[] = [];
      component().gradeAdjust.subscribe(value => asked.push(value));

      component().openAdjust();
      component().adjustWaived.set(true);
      typeGrade('80', 'Cumple lo pedido.');
      component().confirmAdjust();
      flush();
      expect(asked).toEqual([]);
      expect(text()).toContain('practicalReview.code.review.grade.minimums.confirmTitle');
      expect(text()).toContain('practicalReview.code.review.grade.minimums.confirmAction');

      component().confirmAdjust();
      expect(asked).toEqual([{ quality: 80, reason: 'Cumple lo pedido.', minimumsWaived: true }]);
    });

    it('asks again when the grade changes after the first confirmation click', () => {
      adjustable(adjustments(1, 70, false));
      const asked: GradeChange[] = [];
      component().gradeAdjust.subscribe(value => asked.push(value));

      component().openAdjust();
      component().adjustWaived.set(true);
      typeGrade('80', 'Motivo');
      component().confirmAdjust();
      typeGrade('85', 'Motivo');
      component().confirmAdjust();

      expect(asked).toEqual([]);
      expect(component().waiverConfirming()).toBe(true);
    });

    it('never waives the minimums of an attempt that did not fail them', () => {
      adjustable(adjustments(1, 70, null));
      const asked: GradeChange[] = [];
      component().gradeAdjust.subscribe(value => asked.push(value));

      component().openAdjust();
      component().adjustWaived.set(true);
      typeGrade('80', 'Motivo');
      component().confirmAdjust();

      expect(asked).toEqual([{ quality: 80, reason: 'Motivo' }]);
    });

    it('starts a new grade with the waiver of the grade in force and marks it in the grade line', () => {
      adjustable(adjustments(2, 80, false, true));
      expect(text()).toContain('practicalReview.code.review.grade.lineWaived');

      component().openAdjust();
      expect(component().adjustWaived()).toBe(true);
    });

    it('asks to confirm the waiver when publishing with a grade too', () => {
      setup();
      fixture.componentRef.setInput('gradeAdjustments', adjustments(1, 70, false));
      flush();
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      component().openPublish();
      component().adjustWaived.set(true);
      typeGrade('80', 'Motivo');
      component().confirmPublish();
      expect(published).toEqual([]);

      component().confirmPublish();
      expect(published).toEqual([
        { summary: null, adjustment: { quality: 80, reason: 'Motivo', minimumsWaived: true } },
      ]);
    });

    it('offers the re-corrected grade of a finished re-grade to the form', () => {
      setup();
      fixture.componentRef.setInput('regrade', {
        regradeId: 'g1',
        attemptId: 'a1',
        codeReviewId: 'r1',
        baseCorrectionId: 'k1',
        submittedSha: 'b'.repeat(40),
        appliedCommentIds: [],
        regradeSnapshotSha: null,
        status: 'COMPLETED',
        quality: '72.50',
        verdict: null,
        errorReason: null,
        requestedAt: STAMP,
        completedAt: STAMP,
      } satisfies Regrade);
      flush();

      expect(component().regradeQuality()).toBe(72.5);
    });
  });

  describe('review bar and publication', () => {
    it('reports the pending draft and allows publishing when it has comments', () => {
      setup(1, true);

      expect(text()).toContain('practicalReview.code.review.pendingOne');
      expect(component().canPublish()).toBe(true);
    });

    it('treats a draft left without comments as no pending review', () => {
      setup(0, true);

      expect(text()).toContain('practicalReview.code.review.none');
      expect(text()).not.toContain('practicalReview.code.review.pendingMany');
      expect(component().canPublish()).toBe(true);
    });

    it('waits for the draft to be read before offering to publish', () => {
      setup(0, false);
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      expect(component().canPublish()).toBe(false);
      expect(text()).not.toContain('practicalReview.code.review.none');
      component().openPublish();
      component().confirmPublish();
      flush();
      expect(component().publishOpen()).toBe(false);
      expect(published).toEqual([]);

      fixture.componentRef.setInput('draftCount', 1);
      fixture.componentRef.setInput('reviewReady', true);
      flush();
      expect(component().canPublish()).toBe(true);
      expect(text()).toContain('practicalReview.code.review.pendingOne');
    });

    it('publishes without comments or a draft, saying the review goes out empty', () => {
      setup(0, true);
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      expect(text()).toContain('practicalReview.code.review.none');
      expect(component().canPublish()).toBe(true);

      component().openPublish();
      flush();
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.publishConfirmEmpty',
      );

      component().setPublishSummary('Aprobado');
      component().confirmPublish();
      expect(published).toEqual([{ summary: 'Aprobado', adjustment: null }]);
    });

    it('publishes with the trimmed summary and closes the modal once the request ends', () => {
      setup();
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      component().openPublish();
      component().setPublishSummary('  Buen trabajo  ');
      component().confirmPublish();
      expect(published).toEqual([{ summary: 'Buen trabajo', adjustment: null }]);

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewBusy', false);
      flush();
      expect(component().publishOpen()).toBe(false);
      expect(component().publishSummary()).toBe('');
    });

    it('keeps the modal and the summary open when publication fails', () => {
      setup();
      component().openPublish();
      component().setPublishSummary('Revisión final');
      component().confirmPublish();

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewError', {
        action: 'publish',
        kind: 'conflict',
        fields: [],
      } satisfies ReviewError);
      fixture.componentRef.setInput('reviewBusy', false);
      flush();

      expect(component().publishOpen()).toBe(true);
      expect(component().publishSummary()).toBe('Revisión final');
      expect(component().publishNotice()).toBe(
        'practicalReview.code.review.errors.conflictPublish',
      );
    });

    it('shows a failed deletion in the review bar', () => {
      setup();
      fixture.componentRef.setInput('reviewError', {
        action: 'delete',
        kind: 'forbidden',
        fields: [],
      } satisfies ReviewError);
      flush();

      expect($('.review-bar generic-callout')?.textContent).toContain(
        'practicalReview.code.review.errors.forbidden',
      );
    });
  });

  describe('rubric rectification', () => {
    const scoreDraft = (patch: Partial<RectificationDraft> = {}): RectificationDraft => ({
      scores: { kind: 'criteria', criteria: [{ criterionId: 'c1', score: 68 }] },
      expectedRevision: 3,
      criterionFeedback: {},
      estimatedScore: 68,
      belowMinimum: false,
      editingOpen: false,
      invalid: false,
      ...patch,
    });

    const feedbackOnlyDraft = (patch: Partial<RectificationDraft> = {}): RectificationDraft => ({
      scores: null,
      expectedRevision: 3,
      criterionFeedback: { c1: 'Explicación actualizada.' },
      estimatedScore: null,
      belowMinimum: false,
      editingOpen: false,
      invalid: false,
      ...patch,
    });

    const adjustments = (
      revision: number,
      quality: number | null,
      requiredMinimumsMet: boolean | null = null,
      latestWaived = false,
    ): GradeAdjustments => ({
      attemptId: 'a1',
      currentRevision: revision,
      currentQuality: quality,
      requiredMinimumsMet,
      adjustments:
        revision < 2
          ? []
          : [
              {
                adjustmentId: 'j1',
                attemptId: 'a1',
                gradeRevision: revision,
                previousQuality: 70,
                quality: quality ?? 0,
                reason: 'Motivo',
                performedByUserId: 'p1',
                confirmedAt: STAMP,
                correctionId: null,
                codeReviewId: null,
                minimumsWaived: latestWaived,
              },
            ],
    });

    const adjustButton = (): HTMLButtonElement | null =>
      $$('.review-action button').find(item =>
        item.textContent?.includes('practicalReview.code.review.grade.adjustAction'),
      ) as HTMLButtonElement | null;

    const publishButton = (): HTMLButtonElement | null =>
      $$('.review-action button').find(item =>
        item.textContent?.includes('practicalReview.code.review.publish'),
      ) as HTMLButtonElement | null;

    const modalConfirmButton = (): HTMLButtonElement | null =>
      Array.from(document.body.querySelectorAll<HTMLButtonElement>('.modal-actions button')).find(
        item =>
          item.textContent?.includes('practicalReview.code.review.publish') ||
          item.textContent?.includes('practicalReview.code.review.grade.minimums.confirmAction'),
      ) ?? null;

    const confirmModalAction = (labelKey: string): HTMLButtonElement | null =>
      Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'),
      ).find(item => item.textContent?.includes(labelKey)) ?? null;

    it('emits editRubricRequested and skips total form when rubricEditable is true', () => {
      setup(0, true);
      fixture.componentRef.setInput('rubricEditable', true);
      fixture.componentRef.setInput('adjustAvailable', false);
      flush();

      let requested = 0;
      component().editRubricRequested.subscribe(() => (requested += 1));

      expect(adjustButton()?.disabled).toBe(false);
      adjustButton()?.click();
      flush();

      expect(requested).toBe(1);
      expect(component().adjustOpen()).toBe(false);
    });

    it('opens the total form when rubricEditable is false and adjustAvailable is true', () => {
      setup(0, true);
      fixture.componentRef.setInput('rubricEditable', false);
      fixture.componentRef.setInput('adjustAvailable', true);
      flush();

      let requested = 0;
      component().editRubricRequested.subscribe(() => (requested += 1));

      adjustButton()?.click();
      flush();

      expect(requested).toBe(0);
      expect(component().adjustOpen()).toBe(true);
    });

    it('asks destructive confirmation to discard a typed total grade before editing the rubric', () => {
      setup(0, true);
      fixture.componentRef.setInput('rubricEditable', true);
      component().adjustQuality.set('75');
      flush();

      let requested = 0;
      component().editRubricRequested.subscribe(() => (requested += 1));

      adjustButton()?.click();
      flush();

      expect(requested).toBe(0);
      expect(component().discardTotalOpen()).toBe(true);
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.grade.discardTotalTitle',
      );

      confirmModalAction('practicalReview.code.review.cancel')?.click();
      flush();
      expect(component().discardTotalOpen()).toBe(false);
      expect(requested).toBe(0);
      expect(component().adjustQuality()).toBe('75');

      adjustButton()?.click();
      flush();
      confirmModalAction('practicalReview.code.review.grade.discardTotalConfirm')?.click();
      flush();
      expect(component().discardTotalOpen()).toBe(false);
      expect(component().adjustQuality()).toBe('');
      expect(requested).toBe(1);
    });

    it('opens total grade form on totalGradeRequest increment, and confirms discard when rubric has edits', () => {
      setup(0, true);
      let discarded = 0;
      component().discardRectification.subscribe(() => (discarded += 1));

      fixture.componentRef.setInput('totalGradeRequest', 1);
      flush();
      expect(component().adjustOpen()).toBe(true);
      expect(discarded).toBe(0);

      component().cancelAdjust();
      fixture.componentRef.setInput('rectificationDraft', scoreDraft());
      fixture.componentRef.setInput('totalGradeRequest', 2);
      flush();

      expect(component().adjustOpen()).toBe(false);
      expect(component().discardRubricOpen()).toBe(true);
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.rectification.discardTitle',
      );

      confirmModalAction('practicalReview.code.review.cancel')?.click();
      flush();
      expect(component().discardRubricOpen()).toBe(false);
      expect(component().adjustOpen()).toBe(false);
      expect(discarded).toBe(0);

      fixture.componentRef.setInput('totalGradeRequest', 3);
      flush();
      confirmModalAction('practicalReview.code.review.rectification.discardConfirm')?.click();
      flush();
      expect(component().discardRubricOpen()).toBe(false);
      expect(discarded).toBe(1);
      expect(component().adjustOpen()).toBe(true);
    });

    it('requires a dedicated rectification reason when publishing score edits and ignores summary', () => {
      setup(0, true);
      fixture.componentRef.setInput('rectificationDraft', scoreDraft());
      flush();

      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      publishButton()?.click();
      flush();

      expect(component().publishOpen()).toBe(true);
      expect(document.body.querySelector('app-grade-adjustment-form')).toBeNull();
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.rectification.reasonLabel',
      );
      expect(modalConfirmButton()?.disabled).toBe(true);

      component().setPublishSummary('Resumen para el alumno');
      flush();
      expect(modalConfirmButton()?.disabled).toBe(true);

      component().setRectificationReason('  ');
      flush();
      expect(component().rectificationReasonError()).toBe(
        'practicalReview.code.review.rectification.reasonRequired',
      );
      expect(modalConfirmButton()?.disabled).toBe(true);

      component().setRectificationReason('  Ajuste por criterio 1  ');
      flush();
      expect(component().rectificationReasonError()).toBe('');
      expect(modalConfirmButton()?.disabled).toBe(false);

      modalConfirmButton()?.click();
      flush();
      expect(published).toEqual([
        {
          summary: 'Resumen para el alumno',
          adjustment: null,
          rectification: { reason: 'Ajuste por criterio 1', minimumsWaived: false },
        },
      ]);

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewBusy', false);
      flush();
      expect(component().publishOpen()).toBe(false);
      expect(component().rectificationReason()).toBe('');
      expect(component().publishSummary()).toBe('');
    });

    it('publishes explanation-only rubric edits without asking for a reason, even with zero draft comments', () => {
      setup(0, true);
      fixture.componentRef.setInput('rectificationDraft', feedbackOnlyDraft());
      flush();

      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      publishButton()?.click();
      flush();

      expect(document.body.textContent).not.toContain(
        'practicalReview.code.review.rectification.reasonLabel',
      );
      expect(modalConfirmButton()?.disabled).toBe(false);

      modalConfirmButton()?.click();
      flush();
      expect(published).toEqual([
        {
          summary: null,
          adjustment: null,
          rectification: { reason: '', minimumsWaived: false },
        },
      ]);
    });

    it('shows destructive confirmation when belowMinimum is true unless minimums are waived', () => {
      setup(0, true);
      fixture.componentRef.setInput('gradeAdjustments', adjustments(1, 70, false));
      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ belowMinimum: true }));
      flush();

      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      publishButton()?.click();
      flush();
      component().setRectificationReason('Faltó test');
      flush();

      modalConfirmButton()?.click();
      flush();
      expect(published).toEqual([]);
      expect(component().belowMinimumConfirmOpen()).toBe(true);
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.rectification.belowMinimumMessage',
      );

      confirmModalAction('practicalReview.code.review.cancel')?.click();
      flush();
      expect(component().belowMinimumConfirmOpen()).toBe(false);
      expect(published).toEqual([]);

      modalConfirmButton()?.click();
      flush();
      confirmModalAction('practicalReview.code.review.rectification.belowMinimumConfirm')?.click();
      flush();
      expect(published).toEqual([
        {
          summary: null,
          adjustment: null,
          rectification: { reason: 'Faltó test', minimumsWaived: false },
        },
      ]);
    });

    it('offers minimums waiver only when requiredMinimumsMet is false and hasScoreEdits is true', () => {
      setup(0, true);
      fixture.componentRef.setInput('gradeAdjustments', adjustments(1, 70, null));
      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ belowMinimum: true }));
      flush();

      publishButton()?.click();
      flush();
      expect(document.body.textContent).not.toContain(
        'practicalReview.code.review.grade.minimums.waiveLabel',
      );
      component().cancelPublish();

      fixture.componentRef.setInput('gradeAdjustments', adjustments(1, 70, false));
      fixture.componentRef.setInput('rectificationDraft', feedbackOnlyDraft());
      flush();
      publishButton()?.click();
      flush();
      expect(document.body.textContent).not.toContain(
        'practicalReview.code.review.grade.minimums.waiveLabel',
      );
      component().cancelPublish();

      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ belowMinimum: true }));
      flush();
      publishButton()?.click();
      flush();
      expect(document.body.textContent).toContain(
        'practicalReview.code.review.grade.minimums.waiveLabel',
      );

      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));
      component().rectificationWaived.set(true);
      component().setRectificationReason('Dispensado');
      flush();

      modalConfirmButton()?.click();
      flush();
      expect(component().waiverConfirming()).toBe(true);
      expect(component().belowMinimumConfirmOpen()).toBe(false);
      expect(published).toEqual([]);

      modalConfirmButton()?.click();
      flush();
      expect(component().belowMinimumConfirmOpen()).toBe(false);
      expect(published).toEqual([
        {
          summary: null,
          adjustment: null,
          rectification: { reason: 'Dispensado', minimumsWaived: true },
        },
      ]);
    });

    it('disables publish and shows status text on editingOpen, invalid, and rectificationPending', () => {
      setup(0, true);
      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ editingOpen: true }));
      flush();

      expect(component().canPublish()).toBe(false);
      expect(publishButton()?.disabled).toBe(true);
      expect($('[role="status"]')?.textContent).toContain(
        'practicalReview.code.review.rectification.editingOpen',
      );

      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ invalid: true }));
      flush();
      expect(component().canPublish()).toBe(false);
      expect($('[role="status"]')?.textContent).toContain(
        'practicalReview.code.review.rectification.invalid',
      );

      fixture.componentRef.setInput('rectificationDraft', scoreDraft());
      fixture.componentRef.setInput('rectificationPending', true);
      flush();
      expect(component().canPublish()).toBe(false);
      expect(text()).toContain('practicalReview.code.review.rectification.pending');
    });

    it('shows estimated score and unpublished badge in aria-live status when score edits exist', () => {
      setup(0, true);
      fixture.componentRef.setInput('gradeAdjustments', adjustments(3, 75));
      flush();

      expect($('.grade-status')).not.toBeNull();
      expect(text()).not.toContain('practicalReview.resultBreakdown.editor.unpublished');
      expect(text()).not.toContain('practicalReview.code.review.rectification.estimated');

      const translate = vi.spyOn(TestBed.inject(I18nPort), 't');
      fixture.componentRef.setInput('rectificationDraft', scoreDraft({ estimatedScore: 68 }));
      flush();

      expect(translate).toHaveBeenCalledWith(
        'practicalReview.code.review.rectification.estimated',
        { score: '68' },
      );
      expect($('[aria-live="polite"]')?.textContent).toContain(
        'practicalReview.code.review.rectification.estimated',
      );
      expect($('[aria-live="polite"] generic-badge')?.textContent).toContain(
        'practicalReview.resultBreakdown.editor.unpublished',
      );

      fixture.componentRef.setInput('rectificationDraft', feedbackOnlyDraft());
      flush();
      expect($('[aria-live="polite"]')?.textContent).not.toContain(
        'practicalReview.code.review.rectification.estimated',
      );
      expect($('[aria-live="polite"] generic-badge')?.textContent).toContain(
        'practicalReview.resultBreakdown.editor.unpublished',
      );
    });
  });
});
