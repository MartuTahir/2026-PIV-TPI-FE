import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import {
  CodeComment,
  CodeCommentDraft,
  CodeReview,
  CodeReviewList,
  CodeReviewView,
  GradeAdjustments,
  GradeChange,
  PublishRequest,
  Regrade,
  ReviewError,
  StudentCodeReviews,
} from '../../data-access/code-review.models';
import { SubmissionDiff, SubmissionFile } from '../../data-access/attempt-feedback.models';
import { CODE_TOKENIZER, SubmissionCodeViewerComponent } from './submission-code-viewer.component';

const PATH = 'src/Calculator.java';

/** Twelve lines; line 10 holds the statement a teacher corrects with a suggestion. */
const FILE_LINES = Array.from({ length: 12 }, (_, index) =>
  index === 9 ? '        return total' : `line ${index + 1}`,
);
const files: SubmissionFile[] = [{ path: PATH, content: `${FILE_LINES.join('\n')}\n` }];

const CALCULATOR_PATCH = [
  '@@ -3,2 +3,3 @@ public class Calculator {',
  ' int a;',
  '-int b;',
  '+int b = 1;',
  '+int c;',
].join('\n');

const diff: SubmissionDiff = {
  attemptId: 'a1',
  baseSha: 'a'.repeat(40),
  submittedSha: 'b'.repeat(40),
  truncated: false,
  files: [
    {
      path: PATH,
      previousPath: null,
      status: 'MODIFIED',
      additions: 2,
      deletions: 1,
      patch: CALCULATOR_PATCH,
    },
  ],
};

const STAMP = '2026-10-20T10:00:00Z';

function comment(commentId: string, overrides: Partial<CodeComment> = {}): CodeComment {
  return {
    commentId,
    path: PATH,
    startLine: 10,
    endLine: 10,
    body: 'Falta el punto y coma.',
    suggestion: 'return total;',
    createdAt: STAMP,
    updatedAt: STAMP,
    ...overrides,
  };
}

function review(
  state: 'DRAFT' | 'PUBLISHED',
  comments: CodeComment[],
  publishedAt: string | null = null,
): CodeReview {
  return {
    reviewId: `review-${state}`,
    submissionSha: 'b'.repeat(40),
    reviewerId: 'teacher-1',
    state,
    summary: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    publishedAt,
    comments,
  };
}

const withDraft: CodeReviewList = {
  draft: review('DRAFT', [comment('c1')]),
  published: [
    review(
      'PUBLISHED',
      [
        comment('c2', {
          startLine: 2,
          endLine: 2,
          body: 'Nombre poco claro.',
          suggestion: null,
        }),
      ],
      '2026-10-19T12:00:00Z',
    ),
  ],
};

/** What the student's endpoint answers: the published rounds only, with no draft member. */
const studentRounds: StudentCodeReviews = {
  published: [
    {
      summary: 'Buena estructura; corregí dos puntos.',
      publishedAt: '2026-10-19T12:00:00Z',
      comments: [
        {
          commentId: 's1',
          path: PATH,
          startLine: 2,
          endLine: 2,
          body: 'Nombre poco claro.',
          suggestion: null,
        },
        {
          commentId: 's2',
          path: PATH,
          startLine: 10,
          endLine: 10,
          body: 'Falta el punto y coma.',
          suggestion: 'return total;',
        },
      ],
    },
  ],
};

describe('SubmissionCodeViewerComponent review', () => {
  let fixture: ComponentFixture<SubmissionCodeViewerComponent>;
  let root: HTMLElement;

  const component = (): SubmissionCodeViewerComponent => fixture.componentInstance;
  const $ = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
  const $$ = (selector: string): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>(selector));
  const text = (): string => root.textContent ?? '';
  const trigger = (line: number): HTMLElement | null =>
    $(`[data-comment-trigger][data-comment-line="${line}"]`);
  const row = (line: number): HTMLElement | null =>
    $(`.row[data-file="${PATH}"][data-new-line="${line}"]`);
  const flush = (): void => {
    TestBed.tick();
    fixture.detectChanges();
  };
  const shiftClick = (element: HTMLElement | null): void => {
    element?.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  };

  /** Teacher or student mode with the changes view; `files` switches to the whole file. */
  function setup(
    reviewable: boolean,
    list: CodeReviewView | null = null,
    view: 'changes' | 'files' = 'changes',
  ): void {
    fixture.componentRef.setInput('reviewable', reviewable);
    fixture.componentRef.setInput('review', list);
    fixture.componentRef.setInput('reviewReady', reviewable);
    fixture.componentRef.setInput('diff', diff);
    fixture.componentRef.setInput('files', files);
    fixture.componentRef.setInput('selectedPath', PATH);
    flush();
    component().view.set(view);
    flush();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SubmissionCodeViewerComponent],
      providers: [
        provideSystemSettingsTesting(),
        provideFakeI18n(),
        {
          provide: CODE_TOKENIZER,
          useValue: (): Promise<() => never[][]> => Promise.resolve(() => []),
        },
      ],
    });
    fixture = TestBed.createComponent(SubmissionCodeViewerComponent);
    root = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('changesState', 'ready');
    fixture.componentRef.setInput('filesState', 'ready');
    fixture.componentRef.setInput('languageCode', 'JAVA');
  });

  describe('student mode', () => {
    it('shows no "+", composer, review bar or publish modal, even with a review', () => {
      setup(false, withDraft);

      expect($('.comment-trigger')).toBeNull();
      expect($('.review-bar')).toBeNull();
      expect($('[data-composer]')).toBeNull();
      expect($('generic-modal')).toBeNull();
    });

    it('shows the published comments in line, read only and with the suggestion', () => {
      setup(false, studentRounds, 'files');

      const plain = $('article[data-comment-id="s1"]');
      const suggested = $('article[data-comment-id="s2"]');
      expect($$('article.thread')).toHaveLength(2);
      expect(plain?.textContent).toContain('Nombre poco claro.');
      expect(plain?.querySelector('.suggestion')).toBeNull();
      expect(suggested?.querySelector('.suggestion')).not.toBeNull();
      expect(suggested?.textContent).toContain('practicalReview.code.review.publishedOn');
      expect(root.querySelector('.thread-actions')).toBeNull();
      expect(root.querySelector('[data-comment-trigger]')).toBeNull();
    });

    it('puts the comment after the row of its last line in the changes view too', () => {
      setup(false, studentRounds, 'changes');

      expect(row(10)?.nextElementSibling?.querySelector('[data-comment-id="s2"]')).not.toBeNull();
    });

    it('shows the summary of a round published without comments', () => {
      setup(false, {
        published: [
          { summary: '  Buen trabajo.  ', publishedAt: '2026-10-20T12:00:00Z', comments: [] },
          { summary: '   ', publishedAt: '2026-10-19T12:00:00Z', comments: [] },
        ],
      });

      const summaries = $$('.round-summary');
      expect(summaries).toHaveLength(1);
      expect(summaries[0].querySelector('.thread-body')?.textContent).toBe('Buen trabajo.');
      expect(summaries[0].textContent).toContain('practicalReview.code.review.publishedOn');
      expect($$('article.thread')).toHaveLength(0);
    });

    it('shows no summary when no round has one', () => {
      setup(false, withDraft);

      expect($('.round-summaries')).toBeNull();
    });

    it('shows no card when the student has no published round', () => {
      setup(false, { published: [] });

      expect($$('article.thread')).toHaveLength(0);
    });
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
      setup(true, withDraft);

      expect(button()?.disabled).toBe(true);
      expect(text()).toContain('practicalReview.code.review.regrade.hint');
    });

    it('asks to re-grade when the last round has a suggestion', () => {
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
      fixture.componentRef.setInput('regrade', regrade('NO_COMPILE'));
      flush();
      expect(text()).toContain('practicalReview.code.review.regrade.noCompile');

      fixture.componentRef.setInput('regrade', regrade('ERROR', { errorReason: 'TIMEOUT' }));
      flush();
      expect(text()).toContain('practicalReview.code.review.regrade.error');
    });

    it('shows neither the action nor the hint when the feature is off', () => {
      setup(true, withDraft);
      fixture.componentRef.setInput('regradeHidden', true);
      flush();

      expect(button() ?? null).toBeNull();
      expect(text()).not.toContain('practicalReview.code.review.regrade.hint');
    });

    it('does not ask for a suggestion that is already there while the answer is awaited', () => {
      setup(true, withDraft);
      fixture.componentRef.setInput('regradeNeedsSuggestion', false);
      flush();

      expect(button()?.disabled).toBe(true);
      expect(text()).not.toContain('practicalReview.code.review.regrade.hint');
    });

    it('waits for the re-corrections to be read before a second request', () => {
      setup(true, withDraft);
      fixture.componentRef.setInput('regradeAvailable', true);
      fixture.componentRef.setInput('regradeBusy', true);
      flush();
      expect(button()?.disabled).toBe(true);

      fixture.componentRef.setInput('regradeBusy', false);
      flush();
      expect(button()?.disabled).toBe(false);
    });

    it('explains an unavailable runner apart from the other refusals', () => {
      setup(true, withDraft);
      fixture.componentRef.setInput('reviewError', {
        action: 'regrade',
        kind: 'serviceDown',
        fields: [],
      } satisfies ReviewError);
      flush();

      expect(text()).toContain('practicalReview.code.review.errors.regrade.serviceDown');
    });

    it('shows the refusal of a re-correction in the review bar', () => {
      setup(true, withDraft);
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
      setup(true, { draft: null, published: withDraft.published });
      fixture.componentRef.setInput('adjustAvailable', true);
      fixture.componentRef.setInput('gradeAdjustments', info);
      flush();
    };

    it('publishes without a grade when the section is left empty', () => {
      setup(true, withDraft);
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      component().openPublish();
      component().confirmPublish();

      expect(published).toEqual([{ summary: null, adjustment: null }]);
      expect(component().canPublish()).toBe(true);
    });

    it('publishes with the grade and its reason, reading a comma as a point', () => {
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, { draft: null, published: withDraft.published });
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
      setup(true, { draft: null, published: withDraft.published });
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
      setup(true, { draft: null, published: withDraft.published });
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
      setup(true, withDraft);

      component().openAdjust();

      expect(component().adjustOpen()).toBe(false);
    });

    it('keeps the adjust modal open with its error when the grade is refused', () => {
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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

  describe('teacher mode triggers', () => {
    it('offers "+" only on rows with a line of the submitted file, never on deleted rows', () => {
      setup(true);

      const commentable = $$(`.row[data-file="${PATH}"]`).filter(element =>
        element.hasAttribute('data-new-line'),
      );
      expect($$('.comment-trigger')).toHaveLength(commentable.length);
      expect($$('.row-del .comment-trigger')).toHaveLength(0);
    });

    it('opens the composer on one line, and extends the range with shift+click', () => {
      setup(true, null, 'files');

      trigger(3)?.click();
      flush();
      expect(component().composer()).toMatchObject({ startLine: 3, endLine: 3, commentId: null });

      shiftClick(trigger(6));
      flush();
      expect(component().composer()).toMatchObject({ startLine: 3, endLine: 6 });
      expect(row(4)?.classList.contains('row-selected')).toBe(true);
      expect(row(7)?.classList.contains('row-selected')).toBe(false);
    });

    it('starts a new comment on shift+click once the previous composer is closed', () => {
      setup(true, null, 'files');
      trigger(3)?.click();
      flush();
      component().closeComposer();
      flush();

      shiftClick(trigger(6));
      flush();

      expect(component().composer()).toMatchObject({ startLine: 6, endLine: 6, commentId: null });
    });

    it('keeps the text of the composer when a shift+click extends its range', () => {
      setup(true, null, 'files');
      trigger(3)?.click();
      flush();
      component().setBody('Revisar este bloque');

      shiftClick(trigger(5));
      flush();
      expect(component().composer()).toMatchObject({
        body: 'Revisar este bloque',
        startLine: 3,
        endLine: 5,
      });
    });
  });

  describe('composer', () => {
    beforeEach(() => setup(true, null, 'files'));

    it('saves a trimmed comment without suggestion, and stays open until the save ends', () => {
      const saved: CodeCommentDraft[] = [];
      component().commentSave.subscribe(value => saved.push(value));
      trigger(3)?.click();
      flush();
      component().setBody('  Cuidado con el nombre  ');

      component().submitComposer();
      expect(saved).toEqual([
        {
          commentId: null,
          path: PATH,
          startLine: 3,
          endLine: 3,
          body: 'Cuidado con el nombre',
          suggestion: null,
        },
      ]);
      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      expect(component().composer()).not.toBeNull();

      fixture.componentRef.setInput('reviewBusy', false);
      flush();
      expect(component().composer()).toBeNull();
    });

    it('does not submit an empty body', () => {
      const saved: CodeCommentDraft[] = [];
      component().commentSave.subscribe(value => saved.push(value));
      trigger(3)?.click();
      flush();

      component().submitComposer();
      expect(saved).toHaveLength(0);
      expect(component().canSubmit(component().composer()!)).toBe(false);
    });

    it('closes with Esc and gives the focus back to the "+" of the line', () => {
      trigger(3)?.click();
      flush();

      $('[data-composer]')?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      flush();
      expect(component().composer()).toBeNull();
      expect(trigger(3)?.contains(document.activeElement)).toBe(true);
    });

    it('pre-fills "Sugerir cambio" with the code of the lines and keeps later edits', () => {
      trigger(10)?.click();
      flush();

      component().toggleSuggestion();
      expect(component().composer()?.suggestion).toBe('        return total');
      component().setSuggestion('        return total;');
      component().toggleSuggestion();
      component().toggleSuggestion();
      expect(component().composer()?.suggestion).toBe('        return total');
    });

    it('keeps the typed text when a field error comes back, and shows it on the field', () => {
      trigger(3)?.click();
      flush();
      component().setBody('Hola');
      component().submitComposer();

      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      const error: ReviewError = { action: 'save', kind: 'validation', fields: ['body'] };
      fixture.componentRef.setInput('reviewError', error);
      fixture.componentRef.setInput('reviewBusy', false);
      flush();

      expect(component().composer()?.body).toBe('Hola');
      expect(text()).toContain('practicalReview.code.review.fields.body');
      expect(component().saveNotice()).toBeNull();
    });

    it('shows a callout for a failure that is not a field, and keeps the composer', () => {
      trigger(3)?.click();
      flush();
      component().setBody('Hola');
      component().submitComposer();
      fixture.componentRef.setInput('reviewBusy', false);
      fixture.componentRef.setInput('reviewError', {
        action: 'save',
        kind: 'conflict',
        fields: [],
      } satisfies ReviewError);
      flush();

      expect(component().composer()?.body).toBe('Hola');
      expect($('.composer generic-callout')?.textContent).toContain(
        'practicalReview.code.review.errors.conflictSave',
      );
    });
  });

  describe('threads', () => {
    it('puts a draft card after the row of its last line, with the suggestion as - and + lines', () => {
      setup(true, withDraft, 'files');

      const card = $('article[data-comment-id="c1"]');
      expect(card?.previousElementSibling?.getAttribute('data-new-line')).toBe('10');
      expect(card?.classList.contains('thread-draft')).toBe(true);
      expect(text()).toContain('practicalReview.code.review.pending');
      expect(card?.querySelector('.suggestion-row.is-removed')?.textContent).toContain(
        '        return total',
      );
      expect(card?.querySelector('.suggestion-row.is-added')?.textContent).toContain(
        'return total;',
      );
    });

    it('shows a published comment with its date and no actions', () => {
      setup(true, withDraft, 'files');

      const card = $('article[data-comment-id="c2"]');
      expect(card?.classList.contains('thread-draft')).toBe(false);
      expect(card?.textContent).toContain('practicalReview.code.review.publishedOn');
      expect(card?.querySelector('.thread-actions')).toBeNull();
    });

    it('puts a comment on a hidden line after the nearest visible row above it', () => {
      setup(true, withDraft);

      const card = $('article[data-comment-id="c1"]');
      expect(card?.previousElementSibling?.getAttribute('data-new-line')).toBe('5');
    });

    it('edits a draft in the composer, and sends the change through the output', () => {
      setup(true, withDraft, 'files');
      const saved: CodeCommentDraft[] = [];
      component().commentSave.subscribe(value => saved.push(value));

      $$('.thread-actions generic-button')[0]?.click();
      flush();
      expect(component().composer()).toMatchObject({
        commentId: 'c1',
        body: 'Falta el punto y coma.',
      });
      expect($('article[data-comment-id="c1"]')).toBeNull();

      component().setBody('Falta el punto y coma final.');
      component().submitComposer();
      expect(saved[0]).toMatchObject({ commentId: 'c1', body: 'Falta el punto y coma final.' });
      fixture.componentRef.setInput('reviewBusy', true);
      flush();
      fixture.componentRef.setInput('reviewBusy', false);
      flush();
      expect(component().composer()).toBeNull();
    });

    it('deletes a draft comment through the output', () => {
      setup(true, withDraft, 'files');
      const deleted: string[] = [];
      component().commentDelete.subscribe(value => deleted.push(value));

      $$('.thread-actions generic-button')[1]?.click();
      flush();
      expect(deleted).toEqual([]);
      expect(component().pendingDelete()?.commentId).toBe('c1');

      component().cancelDelete();
      expect(component().pendingDelete()).toBeNull();

      $$('.thread-actions generic-button')[1]?.click();
      component().confirmDelete();
      flush();
      expect(deleted).toEqual(['c1']);
    });
  });

  describe('review bar and publication', () => {
    it('reports the pending draft and allows publishing when it has comments', () => {
      setup(true, withDraft);

      expect(text()).toContain('practicalReview.code.review.pendingOne');
      expect(component().canPublish()).toBe(true);
    });

    it('treats a draft left without comments as no pending review', () => {
      setup(true, { draft: review('DRAFT', []), published: [] });

      expect(text()).toContain('practicalReview.code.review.none');
      expect(text()).not.toContain('practicalReview.code.review.pendingMany');
      expect(component().canPublish()).toBe(true);
    });

    it('waits for the draft to be read before offering to publish', () => {
      setup(true, null);
      fixture.componentRef.setInput('reviewReady', false);
      flush();
      const published: PublishRequest[] = [];
      component().reviewPublish.subscribe(value => published.push(value));

      expect(component().canPublish()).toBe(false);
      expect(text()).not.toContain('practicalReview.code.review.none');
      component().openPublish();
      component().confirmPublish();
      flush();
      expect(component().publishOpen()).toBe(false);
      expect(published).toEqual([]);

      fixture.componentRef.setInput('review', withDraft);
      fixture.componentRef.setInput('reviewReady', true);
      flush();
      expect(component().canPublish()).toBe(true);
      expect(text()).toContain('practicalReview.code.review.pendingOne');
    });

    it('publishes without comments or a draft, saying the review goes out empty', () => {
      setup(true, { draft: null, published: [] });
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
      setup(true, withDraft);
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
});
