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
import { PackDimension } from '../../data-access/catalogs.models';
import { ChallengeRubricOverlaysService } from '../../data-access/overlays-api';
import { EffectiveProfile, OverlayInput, RubricOverlay } from '../../data-access/overlays.models';
import { ChallengeRubricOverlayEditorPageComponent } from './challenge-rubric-overlay-editor-page.component';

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

const OVERLAY: RubricOverlay = {
  id: 'v1',
  family_id: 'f1',
  version: 1,
  name: 'Propia',
  state: 'DRAFT',
  revision: 3,
  rubric_kind: 'MODULAR_CUSTOM',
  baseline_version_id: 'r1',
  user_prompt: 'Mirá la ejecución',
  custom_dimensions: [dimension('a', 60), dimension('b', 40)],
};

const failure = (status: number, body: unknown = null): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: body });

describe('ChallengeRubricOverlayEditorPageComponent', () => {
  let fixture: ComponentFixture<ChallengeRubricOverlayEditorPageComponent>;
  let page: ChallengeRubricOverlayEditorPageComponent;
  let overlay: FakeResource<RubricOverlay | undefined>;
  let api: Record<string, Mock>;
  let toast: { success: Mock; error: Mock };
  let navigate: Mock;

  function render(
    loaded: RubricOverlay = OVERLAY,
    options: { canWrite?: boolean } = {},
  ): HTMLElement {
    overlay = fakeResource<RubricOverlay | undefined>(structuredClone(loaded));
    api = {
      overlayResource: vi.fn(() => overlay),
      effectiveResource: vi.fn(() =>
        fakeResource<EffectiveProfile | undefined>({
          dimensions: [
            { key: 'a', label: 'A', criterion: 'c', weight: 100, origin: 'OVERLAY' as const },
          ],
        }),
      ),
      save: vi.fn(() => of({ ...loaded, revision: loaded.revision + 1 })),
      publish: vi.fn(() => of(undefined)),
      nextVersion: vi.fn(() => of({ ...loaded, id: 'v2' })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ChallengeRubricOverlayEditorPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: ChallengeRubricOverlaysService, useValue: api },
        { provide: ToastService, useValue: toast },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(ChallengeRubricOverlayEditorPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'ch1');
    fixture.componentRef.setInput('versionId', 'v1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('savesTheDraftWithItsRevisionAndKeepsTheNewOne', () => {
    render();
    page.setName('  Propia nueva ');

    page.save();

    const [address, revision, sent] = api['save'].mock.calls[0] as [unknown, number, OverlayInput];
    expect(address).toEqual({ courseId: 'c1', challengeId: 'ch1', versionId: 'v1' });
    expect(revision).toBe(3);
    expect(sent.name).toBe('Propia nueva');
    expect(sent.user_prompt).toBe('Mirá la ejecución');
    expect(sent.custom_dimensions.map(item => item.key)).toEqual(['a', 'b']);
    expect(page.revision()).toBe(4);
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.overlays.editor.saved');
  });

  it('leavesTheGuidingMessageOutWhenItIsBlank', () => {
    render();
    page.userPrompt.set('   ');

    page.save();

    expect(api['save'].mock.calls[0][2]).not.toHaveProperty('user_prompt');
  });

  it('doesNotSaveADraftWithAnEmptyField', () => {
    render();
    page.setName(' ');

    page.save();

    expect(api['save']).not.toHaveBeenCalled();
    expect(page.errorOf('name')).toBe('courses.calibration.packs.errors.required');
  });

  it('canSaveASingleDimensionDraftAndPublishItWithTheWholeWeight', () => {
    render({ ...OVERLAY, custom_dimensions: [dimension('a', 100)] });

    page.publish();

    expect(api['save']).toHaveBeenCalledTimes(1);
    expect(api['publish']).toHaveBeenCalledWith(
      { courseId: 'c1', challengeId: 'ch1', versionId: 'v1' },
      expect.any(String),
    );
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.overlays.editor.published');
  });

  it('doesNotPublishWhenTheWeightsDoNotAddUpTo100', () => {
    render({ ...OVERLAY, custom_dimensions: [dimension('a', 60), dimension('b', 30)] });

    page.publish();

    expect(api['save']).not.toHaveBeenCalled();
    expect(api['publish']).not.toHaveBeenCalled();
    expect(page.errorOf('dimensions')).toBe('courses.calibration.packs.errors.weights');
  });

  it('addsAndRemovesDimensionsFromOneToMany', () => {
    render({ ...OVERLAY, custom_dimensions: [dimension('a', 100)] });

    page.setDimensions([...page.dimensions(), dimension('b', null), dimension('c', null)]);
    expect(page.dimensions().map(item => item.key)).toEqual(['a', 'b', 'c']);

    page.setDimensions(page.dimensions().filter(item => item.key === 'a'));
    expect(page.dimensions()).toHaveLength(1);
  });

  it('asksToReloadWhenAnotherDeviceSavedFirst', () => {
    render();
    api['save'].mockReturnValue(throwError(() => failure(409)));

    page.save();

    expect(page.stale()).toBe(true);
    expect(page.revision()).toBe(3);
  });

  it('explainsARefusedRubricWithoutTheServerDetail', () => {
    render();
    api['save'].mockReturnValue(throwError(() => failure(422, { detail: 'peso inválido' })));

    page.save();

    expect(page.actionError()).toBe('courses.calibration.overlays.errors.invalid');
    expect(page.stale()).toBe(false);
  });

  it('isReadOnlyForAPublishedVersionAndOffersTheNextOne', () => {
    const element = render({ ...OVERLAY, state: 'PUBLISHED' });

    expect(page.editable()).toBe(false);
    expect(page.canCreateNext()).toBe(true);
    expect(element.textContent).toContain('courses.calibration.overlays.effective.title');

    page.createNextVersion();

    expect(api['nextVersion']).toHaveBeenCalledWith(
      { courseId: 'c1', challengeId: 'ch1', versionId: 'v1' },
      expect.any(String),
    );
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'challenges',
      'ch1',
      'rubric-overlay',
      'v2',
    ]);
  });

  it('replaysThePublishKeyWhenItsAnswerWasLost', () => {
    render({ ...OVERLAY, custom_dimensions: [dimension('a', 100)] });
    api['publish']
      .mockReturnValueOnce(throwError(() => failure(0)))
      .mockReturnValueOnce(of(undefined));

    page.publish();
    page.publish();

    const keys = api['publish'].mock.calls.map(call => call[1] as string);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.overlays.editor.published');
  });

  it('publishesThePendingRetryEvenWhenTheDraftIsNoLongerSaveable', () => {
    render({ ...OVERLAY, custom_dimensions: [dimension('a', 100)] });
    api['publish']
      .mockReturnValueOnce(throwError(() => failure(503)))
      .mockReturnValueOnce(of(undefined));
    page.publish();
    api['save'].mockReturnValue(throwError(() => failure(409)));

    page.publish();

    expect(api['publish']).toHaveBeenCalledTimes(2);
    expect(page.stale()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.overlays.editor.published');
  });

  it('explainsAConflictOnTheNextVersionInsteadOfAskingToReloadTheDraft', () => {
    render({ ...OVERLAY, state: 'PUBLISHED' });
    api['nextVersion'].mockReturnValue(throwError(() => failure(409)));

    page.createNextVersion();

    expect(page.stale()).toBe(false);
    expect(page.actionError()).toBe('courses.calibration.overlays.errors.nextConflict');
  });

  it('keepsTheErrorsOfTheFieldsThatDidNotChange', () => {
    render({
      ...OVERLAY,
      name: '',
      custom_dimensions: [dimension('a', null), dimension('b', null)],
    });
    page.save();
    expect(page.errorOf('0.weight')).not.toBe('');

    const [first, second] = page.dimensions();
    page.setDimensions([{ ...first, weight: 50 }, second]);

    expect(page.errorOf('0.weight')).toBe('');
    expect(page.errorOf('1.weight')).not.toBe('');
    expect(page.errorOf('name')).not.toBe('');

    page.setDimensions([page.dimensions()[0]]);

    expect(page.errorOf('1.weight')).toBe('');
    expect(page.errorOf('name')).not.toBe('');
  });

  it('asksBeforeLeavingWithUnsavedEditsAndLetsTheSavedDraftGo', () => {
    render();
    expect(page.canLeave('/elsewhere')).toBe(true);

    page.setName('Otra');
    expect(page.canLeave('/elsewhere')).toBe(false);
    expect(page.leaveTarget()).toBe('/elsewhere');

    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    page.leave();
    expect(navigateByUrl).toHaveBeenCalledWith('/elsewhere');

    page.save();
    expect(page.canLeave('/elsewhere')).toBe(true);
  });

  it('asksTheBrowserBeforeClosingTheTabWithUnsavedEdits', () => {
    render();
    const event = new Event('beforeunload', { cancelable: true });
    page.onBeforeUnload(event);
    expect(event.defaultPrevented).toBe(false);

    page.userPrompt.set('Otro mensaje');
    page.onBeforeUnload(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('doesNotLetAReadOnlyTeacherEditOrSave', () => {
    const element = render(OVERLAY, { canWrite: false });

    page.save();

    expect(page.editable()).toBe(false);
    expect(api['save']).not.toHaveBeenCalled();
    expect(element.textContent).toContain('courses.calibration.readOnly');
  });
});
