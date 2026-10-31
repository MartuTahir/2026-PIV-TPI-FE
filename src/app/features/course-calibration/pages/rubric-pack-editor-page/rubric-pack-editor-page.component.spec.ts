import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { GoldenSetVersion, Page } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { PackDimension, RubricPack } from '../../data-access/catalogs.models';
import { CourseGoldenSetsService } from '../../data-access/course-calibration-api';
import { RubricPackEditorPageComponent } from './rubric-pack-editor-page.component';

const dimension = (key: string, weight: number | null): PackDimension => ({
  key,
  label: `Dimensión ${key}`,
  criterion: 'Qué mira',
  weight,
  anchors: {
    low: { behavior: 'bajo', reference_score: 30, example: 'ej' },
    medium: { behavior: 'medio', reference_score: 60, example: 'ej' },
    high: { behavior: 'alto', reference_score: 90, example: 'ej' },
  },
});

const PACK: RubricPack = {
  id: 'p1',
  family_id: 'f1',
  version: 1,
  name: 'Pack',
  state: 'DRAFT',
  revision: 3,
  dimensions: [dimension('a', 60), dimension('b', 40)],
};

const GOLDEN_SET: GoldenSetVersion = {
  id: 'g1',
  family_id: 'gf',
  name: 'Banco',
  version: 1,
  state: 'PUBLISHED',
  cases: [0, 1, 2].map(i => ({ id: `c${i}`, order: i })),
};

describe('RubricPackEditorPageComponent', () => {
  let fixture: ComponentFixture<RubricPackEditorPageComponent>;
  let page: RubricPackEditorPageComponent;
  let pack: FakeResource<RubricPack | undefined>;
  let api: Record<string, Mock>;
  let toast: { success: Mock; error: Mock };
  let navigate: Mock;

  function render(
    loaded: RubricPack = PACK,
    options: { canWrite?: boolean; goldenSets?: GoldenSetVersion[] } = {},
  ): HTMLElement {
    pack = fakeResource<RubricPack | undefined>(structuredClone(loaded));
    api = {
      packResource: vi.fn(() => pack),
      save: vi.fn(() => of({ ...loaded, revision: loaded.revision + 1 })),
      publish: vi.fn(() => of({ ...loaded, state: 'PUBLISHED' })),
      deriveGoldenSet: vi.fn(() => of({ id: 'g2' })),
      nextVersion: vi.fn(() => of({ id: 'p2' })),
      remove: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [RubricPackEditorPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: CourseRubricPacksService, useValue: api },
        {
          provide: CourseGoldenSetsService,
          useValue: {
            goldenSetsResource: (): FakeResource<Page<GoldenSetVersion>> =>
              fakeResource({ items: options.goldenSets ?? [GOLDEN_SET] }),
          },
        },
        { provide: ToastService, useValue: toast },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RubricPackEditorPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'p1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('savesTheDraftWithItsRevisionAndKeepsTheNewOne', () => {
    render();
    page.setName('  Pack nuevo ');

    page.save();

    expect(api['save']).toHaveBeenCalledWith(
      'c1',
      'p1',
      3,
      expect.objectContaining({ name: 'Pack nuevo' }),
    );
    expect(page.revision()).toBe(4);
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.packs.editor.saved');
  });

  it('checksEveryFieldBeforeSavingAndASecondKeyLikeTheFirst', () => {
    render();
    page.addDimension();
    page.setField(2, 'key', 'a');

    page.save();

    expect(api['save']).not.toHaveBeenCalled();
    expect(page.errorOf('2.key')).toBe('courses.calibration.packs.errors.duplicateKey');
    expect(page.errorOf('2.label')).toBe('courses.calibration.packs.errors.required');
    expect(page.errorOf('2.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(page.errorOf('2.low.example')).toBe('courses.calibration.packs.errors.required');
    expect(page.errorOf('2.high.reference_score')).toBe(
      'courses.calibration.rubricEditor.errors.score',
    );

    page.setField(2, 'key', 'c');
    expect(page.errorOf('2.key')).toBe('');
  });

  it('rejectsADecimalWeightBeforeSaving', () => {
    render();
    page.setWeight(0, '59.5');

    page.save();

    expect(page.errorOf('0.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(api['save']).not.toHaveBeenCalled();
  });

  it('publishingNeedsWeightsThatAddUpTo100', () => {
    render();
    page.setWeight(1, '30');

    page.publish();

    expect(page.errorOf('dimensions')).toBe('courses.calibration.packs.errors.weights');
    expect(api['save']).not.toHaveBeenCalled();
  });

  it('publishingAPackWithoutDimensionsIsRefusedFirst', () => {
    render({ ...PACK, dimensions: [] });

    page.publish();

    expect(page.errorOf('dimensions')).toBe('courses.calibration.packs.errors.noDimensions');
  });

  it('savesThenPublishesWithTheChosenGoldenSet', () => {
    render();

    page.publish();

    expect(api['save']).toHaveBeenCalled();
    expect(api['publish']).toHaveBeenCalledWith('c1', 'p1', 'g1');
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.packs.editor.published');
    expect(pack.reload).toHaveBeenCalled();
  });

  it('showsTheServerReasonWhenPublishingIsRefused', () => {
    render();
    api['publish'].mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'Falta un puntaje' } }),
      ),
    );

    page.publish();

    expect(page.actionError()).toBe('courses.calibration.packs.errors.invalid');
    expect(page.publishing()).toBe(false);
  });

  it('aConflictOnPublishSaysThePackIsNoLongerADraft', () => {
    render();
    api['publish'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.publish();

    expect(page.actionError()).toBe('courses.calibration.packs.errors.notPublishable');
  });

  it('aConflictOnSaveAsksToReload', () => {
    render();
    api['save'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.save();
    expect(page.stale()).toBe(true);

    page.reload();
    expect(page.stale()).toBe(false);
    expect(pack.reload).toHaveBeenCalled();
  });

  it('anyOtherFailureIsGeneric', () => {
    render();
    api['save'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));

    page.save();

    expect(page.actionError()).toBe('courses.calibration.errors.generic');
  });

  it('derivesAGoldenSetForThePackAndOpensIt', () => {
    render();

    page.deriveGoldenSet();

    expect(api['deriveGoldenSet']).toHaveBeenCalledWith('c1', 'p1', 'g1');
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'golden-sets',
      'g2',
    ]);
  });

  it('aFailedDeriveStaysOnThePage', () => {
    render();
    api['deriveGoldenSet'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    page.deriveGoldenSet();

    expect(page.deriving()).toBe(false);
    expect(page.actionError()).toBe('courses.calibration.errors.generic');
  });

  it('aPublishedPackIsReadOnlyAndOffersItsNextVersion', () => {
    const host = render({ ...PACK, state: 'PUBLISHED' });

    expect(page.editable()).toBe(false);
    expect(page.canCreateNext()).toBe(true);
    expect(host.textContent).not.toContain('courses.calibration.packs.editor.save');

    page.createNextVersion();
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'rubric-packs',
      'p2',
    ]);
  });

  it('nextVersionConflictExplainsItself', () => {
    render({ ...PACK, state: 'PUBLISHED' });
    api['nextVersion'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );

    page.createNextVersion();

    expect(page.actionError()).toBe('courses.calibration.packs.errors.nextConflict');
  });

  it('retiresThePackAndGoesBackToTheList', () => {
    render();
    page.removeOpen.set(true);

    page.confirmRemove();

    expect(api['remove']).toHaveBeenCalledWith('c1', 'p1');
    expect(page.removeOpen()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.packs.editor.removed');
  });

  it('aPackInUseCannotBeRetired', () => {
    render();
    api['remove'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.confirmRemove();

    expect(page.actionError()).toBe('courses.calibration.packs.errors.removeConflict');
  });

  it('removesADimensionAndAddsTheNextNumberedOne', () => {
    render();
    page.removeDimension(0);
    page.addDimension();

    expect(page.dimensions().map(item => item.key)).toEqual(['b', 'dimension_2']);
    expect(page.totalWeight()).toBe(40);
    expect(page.titleOf(page.dimensions()[1], 1)).toBe('courses.calibration.packs.editor.untitled');
    expect(page.summaryOf(page.dimensions()[1])).toBe('dimension_2 · —');
  });

  it('editsTheAnchorsOfALevel', () => {
    render();

    page.setAnchor(0, 'low', 'reference_score', '25');
    page.setAnchor(0, 'low', 'behavior', 'nuevo');
    page.setAnchor(0, 'low', 'reference_score', 'x');

    expect(page.dimensions()[0].anchors.low).toEqual({
      behavior: 'nuevo',
      reference_score: null,
      example: 'ej',
    });
    expect(page.numberText(null)).toBe('');
    expect(page.levelKey('low')).toBe('courses.calibration.rubricEditor.levels.low');
  });

  it('withoutAPublishedGoldenSetItSaysSo', () => {
    const host = render(PACK, { goldenSets: [] });

    expect(host.textContent).toContain('courses.calibration.packs.editor.noGoldenSet');
  });

  it('aReadOnlyTeacherCannotEdit', () => {
    render(PACK, { canWrite: false });

    page.save();

    expect(page.editable()).toBe(false);
    expect(api['save']).not.toHaveBeenCalled();
  });

  it('aFailedLoadOffersToRetry', () => {
    const host = render();
    pack.value.set(undefined);
    pack.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(host.textContent).toContain('courses.calibration.packs.loadError');
  });
  describe('leaving with unsaved edits', () => {
    it('leavesRightAwayWithoutEdits', () => {
      render();

      expect(page.canLeave()).toBe(true);
    });

    it('asksBeforeLeavingWithEditsAndStaysWhenTheTeacherCancels', async () => {
      const host = render();
      page.setName('Pack editado');

      const answer = page.canLeave();
      fixture.detectChanges();
      expect(answer).toBeInstanceOf(Promise);
      const dialog = host.querySelector('[role="alertdialog"]');
      expect(dialog?.textContent).toContain('courses.calibration.leave.title');

      page.stayOnPage();
      await expect(answer).resolves.toBe(false);
      expect(page.name()).toBe('Pack editado');
    });

    it('leavesWhenTheTeacherConfirms', async () => {
      render();
      page.setWeight(0, '55');

      const answer = page.canLeave();
      page.leavePage();

      await expect(answer).resolves.toBe(true);
    });

    it('aSavedDraftLeavesWithoutAsking', () => {
      render();
      page.setName('Pack nuevo');

      page.save();

      expect(page.canLeave()).toBe(true);
    });

    it('asksTheBrowserBeforeClosingTheTabWithEdits', () => {
      render();
      const clean = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(clean);
      expect(clean.defaultPrevented).toBe(false);

      page.setName('Pack editado');
      const dirty = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });

    it('aRetiredPackLeavesWithoutAsking', () => {
      render();
      page.setName('Pack editado');

      page.confirmRemove();

      expect(page.canLeave()).toBe(true);
    });
  });
});
