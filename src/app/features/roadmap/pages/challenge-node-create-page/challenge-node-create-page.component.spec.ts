import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RegionalFormatService } from '../../../../core/format';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { provideFakeAuthoringParameters } from '../../../challenges/data-access/authoring-parameters.testing';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { TeachingOptionsService } from '../../../challenges/data-access/teaching-options.service';
import { ChallengeAuthoringService } from '../../../challenges/practical-challenges/data-access/challenge-authoring.service';
import { provideFakeLanguageCatalog } from '../../../challenges/practical-challenges/data-access/language-catalog-testing';
import { provideFakeTechnologySelection } from '../../../challenges/practical-challenges/data-access/technology-selection-testing';
import { CHALLENGE_ITEM_EFFECTS } from '../../../challenges/types/challenge-settings';
import { CREATED_CHALLENGE_STATE_KEY } from '../../../challenges/utils/challenge-authoring-context.util';
import type {
  Challenge,
  CreateChallengeRequest,
} from '../../../challenges/types/challenge-response';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { SectionsService } from '../../../courses/data-access/sections.service';
import { CatalogManageService } from '../../../marketplace/data-access/catalog-manage.service';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import type { Activity, NewActivity, RuleGroup } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ChallengeNodeCreatePageComponent } from './challenge-node-create-page.component';

const COHORT_ID = '865d70ba-e2e5-44d0-9f13-95e1bc70c65a';
const SECTION_ID = 'bee7aff8-0a62-4b01-bea1-f29f7a188376';
const UNIT_ID = 'unit-1';
const RETURN_URL = `/courses/${COHORT_ID}/general`;

const CREATED: Challenge = {
  id: 'challenge-1',
  authorId: 'author-1',
  type: 'THEORETICAL',
  status: 'DRAFT',
  incomplete: true,
  currentVersion: 1,
  title: 'Recursión',
  description: '',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 60,
  createdAt: '2026-10-27T00:00:00Z',
};

type AddActivity = (
  sectionId: string,
  dto: NewActivity,
  onOk?: (created?: Activity) => void,
  onError?: () => void,
) => void;
type AddActivityAt = (
  sectionId: string,
  dto: NewActivity,
  position: string,
  onOk?: (created?: Activity) => void,
  onError?: () => void,
  rule?: RuleGroup,
) => void;

class RoadmapStoreStub {
  readonly roadmapStatus = signal<'ready' | 'loading'>('ready');
  readonly sections = signal([{ id: UNIT_ID, name: 'Unidad 1', activities: [] }]);
  readonly connections = signal([]);
  readonly ensureOpen = vi.fn();
  /** Whether the next node create fails. */
  failNode = false;
  readonly addActivityAfterPrevious = vi.fn<AddActivity>((_unit, _dto, onOk, onError) => {
    if (this.failNode) onError?.();
    else onOk?.({ id: 'node-1' } as Activity);
  });
  readonly addActivityAt = vi.fn<AddActivityAt>((_unit, _dto, _position, onOk) =>
    onOk?.({ id: 'node-1' } as Activity),
  );
  /** Whether the next availability change fails. */
  failHide = false;
  readonly updateAvailability = vi.fn<
    (nodeId: string, available: boolean, onOk?: () => void, onError?: () => void) => void
  >((_node, _available, onOk, onError) => {
    if (this.failHide) onError?.();
    else onOk?.();
  });
  sectionById(id: string): unknown {
    return this.sections().find(section => section.id === id);
  }
}

const EMPTY_POOL: ChallengePoolCatalog = {
  PRACTICAL: { status: 'ready', challenges: [] },
  THEORETICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: 'existing-1',
        type: 'THEORETICAL',
        title: 'Listas enlazadas',
        difficulty: 'BASIC',
        authorId: 'author-1',
      },
    ],
  },
};

describe('ChallengeNodeCreatePageComponent', () => {
  let fixture: ComponentFixture<ChallengeNodeCreatePageComponent>;
  let page: ChallengeNodeCreatePageComponent;
  let store: RoadmapStoreStub;
  let createChallenge: ReturnType<
    typeof vi.fn<(payload: CreateChallengeRequest) => Observable<Challenge>>
  >;
  const navigate = vi.fn<Router['navigate']>();
  const navigateByUrl = vi.fn<Router['navigateByUrl']>();
  const success = vi.fn();

  beforeEach(async () => {
    store = new RoadmapStoreStub();
    createChallenge = vi.fn(() => of(CREATED));
    navigate.mockReset().mockResolvedValue(true);
    navigateByUrl.mockReset().mockResolvedValue(true);
    success.mockReset();

    TestBed.overrideComponent(ChallengeNodeCreatePageComponent, {
      set: {
        template: '',
        imports: [],
        styleUrls: [],
        styles: [],
        providers: [provideFakeTechnologySelection()],
      },
    });
    await TestBed.configureTestingModule({
      imports: [ChallengeNodeCreatePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeLanguageCatalog(),
        provideFakeAuthoringParameters(),
        provideSpanishI18n(),
        { provide: RoadmapStore, useValue: store },
        { provide: ChallengePoolStore, useValue: { catalog: signal(EMPTY_POOL), reload: vi.fn() } },
        { provide: ChallengesService, useValue: { createChallenge } },
        { provide: ChallengeAuthoringService, useValue: { ensureFromMotor: vi.fn() } },
        {
          provide: TeachingOptionsService,
          useValue: {
            enabled: signal(true),
            loading: signal(false),
            error: signal(undefined),
            options: signal({ courses: [], cohorts: [] }),
            load: vi.fn(),
          },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal(null), canWrite: signal(true) },
        },
        {
          provide: SectionsService,
          useValue: {
            getSectionById: (): unknown => ({
              hasValue: (): boolean => false,
              value: signal(undefined),
            }),
          },
        },
        {
          provide: CatalogManageService,
          useValue: {
            catalogResource: (): unknown => ({ error: signal(undefined), value: signal([]) }),
            templatesResource: (): unknown => ({ error: signal(undefined), value: signal([]) }),
          },
        },
        { provide: ToastService, useValue: { success } },
        {
          provide: RegionalFormatService,
          useValue: { dateTime: (value: string): string => value },
        },
        { provide: Router, useValue: { navigate, navigateByUrl } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeNodeCreatePageComponent);
    fixture.componentRef.setInput('cohortId', COHORT_ID);
    fixture.componentRef.setInput('sectionId', SECTION_ID);
    fixture.componentRef.setInput('nodeUnitId', UNIT_ID);
    fixture.componentRef.setInput('returnUrl', RETURN_URL);
    fixture.detectChanges();
    page = fixture.componentInstance;
  });

  /** Lets the mocked navigation promises settle; the page's flow is otherwise synchronous. */
  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  afterEach(() => {
    TestBed.inject(HttpTestingController)
      .match(() => true)
      .forEach(request => request.flush({}));
  });

  /** Fills the challenge step with a valid theoretical challenge. */
  function fillTheoretical(): void {
    page.form.title.set('Recursión');
    page.form.type.set('THEORETICAL');
  }

  /** Walks every step forward up to the review. */
  function reachReview(): void {
    for (let step = 0; step < 4 && page.step() !== 'review'; step++) page.next();
    expect(page.step()).toBe('review');
  }

  it('keeps the teacher on the first step until the challenge has a title', () => {
    page.next();

    expect(page.step()).toBe('challenge');
    expect(page.titleError()).not.toBe('');
  });

  it('refuses a node name longer than the roadmap accepts', () => {
    page.form.title.set('x'.repeat(81));
    page.next();

    expect(page.step()).toBe('challenge');
    expect(page.nodeNameError()).not.toBe('');
  });

  it('skips the rules of an existing challenge: they are the Motor’s, already set', () => {
    page.setSource('existing');
    page.existingId.set('existing-1');

    page.next();

    expect(page.step()).toBe('course');
    expect(page.steps().find(step => step.id === 'rules')?.locked).toBe(true);
  });

  it('creates the challenge, then its node hidden and linked, then goes back to the course', async () => {
    fillTheoretical();
    reachReview();

    page.submit();
    await settle();

    expect(createChallenge).toHaveBeenCalledTimes(1);
    expect(createChallenge.mock.calls[0][0]).toMatchObject({
      title: 'Recursión',
      type: 'THEORETICAL',
      // One attempt unless the teacher picks retries; the XP of the difficulty, written flat.
      retries: 0,
      settings: { xp: 250, xpSemantics: 'FLAT' },
    });
    const [unitId, dto] = store.addActivityAfterPrevious.mock.calls[0];
    expect(unitId).toBe(UNIT_ID);
    expect(dto).toMatchObject({
      name: 'Recursión',
      type: 'theoretical-challenge',
      challengeId: CREATED.id,
      available: false,
    });
    // The node inherits the Motor's rules: nothing is overridden on it.
    expect(dto.allowedRetries).toBeUndefined();
    expect(dto.timeLimitMinutes).toBeUndefined();
    expect(dto.allowedItemEffects).toBeUndefined();
    // Without the dates switch on, the node is open from its creation: no window is sent.
    expect(dto.availableFrom).toBeUndefined();
    expect(dto.availableUntil).toBeUndefined();
    // The roadmap creates nodes available whatever the body says: the page hides it right after.
    expect(store.updateAvailability).toHaveBeenCalledWith(
      'node-1',
      false,
      expect.any(Function),
      expect.any(Function),
    );
    // A theoretical challenge has its content in «Contenido»: no other editor opens. The course
    // gets it back as the content editors hand it, to report it and keep its node hidden.
    expect(navigate).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL, {
      state: {
        [CREATED_CHALLENGE_STATE_KEY]: {
          nodeUnitId: UNIT_ID,
          challengeId: CREATED.id,
          nodeId: 'node-1',
          publishVisible: true,
        },
      },
    });
  });

  it('retries only the node when it failed, never creating the challenge twice', async () => {
    fillTheoretical();
    reachReview();
    store.failNode = true;

    page.submit();
    await settle();
    expect(page.errorMessage()).not.toBe('');
    expect(navigateByUrl).not.toHaveBeenCalled();

    store.failNode = false;
    page.submit();
    await settle();

    expect(createChallenge).toHaveBeenCalledTimes(1);
    expect(store.addActivityAfterPrevious).toHaveBeenCalledTimes(2);
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
  });

  it('saves the chosen prerequisites as the unlock rule of the new node', async () => {
    fillTheoretical();
    reachReview();
    page.togglePrerequisite('node-a');
    page.togglePrerequisite('node-b');
    page.setPrerequisiteMode('OR');

    page.submit();
    await settle();

    expect(store.addActivityAfterPrevious).not.toHaveBeenCalled();
    const call = store.addActivityAt.mock.calls[0];
    expect(call[2]).toBe('__end');
    expect(call[5]?.op).toBe('OR');
  });

  it('adds an existing challenge to the course without creating one or opening its content', async () => {
    page.setSource('existing');
    page.existingId.set('existing-1');
    reachReview();

    page.submit();
    await settle();

    expect(createChallenge).not.toHaveBeenCalled();
    expect(store.addActivityAfterPrevious.mock.calls[0][1]).toMatchObject({
      challengeId: 'existing-1',
      available: true,
    });
    expect(store.updateAvailability).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL);
    expect(success).toHaveBeenCalled();
  });

  it('retries only hiding the node when that failed, never creating anything twice', async () => {
    fillTheoretical();
    reachReview();
    store.failHide = true;

    page.submit();
    await settle();
    expect(page.errorMessage()).not.toBe('');
    expect(navigateByUrl).not.toHaveBeenCalled();

    store.failHide = false;
    page.submit();
    await settle();

    expect(createChallenge).toHaveBeenCalledTimes(1);
    expect(store.addActivityAfterPrevious).toHaveBeenCalledTimes(1);
    expect(store.updateAvailability).toHaveBeenCalledTimes(2);
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
  });

  it('shows the engine refusal and creates no node when the challenge is refused', async () => {
    createChallenge.mockReturnValue(throwError(() => new Error('refused')));
    fillTheoretical();
    reachReview();

    page.submit();
    await settle();

    expect(page.errorMessage()).not.toBe('');
    expect(store.addActivityAfterPrevious).not.toHaveBeenCalled();
  });

  it('offers none to three retries and the XP of each difficulty up to 1000', () => {
    expect(page.retryChoices()).toEqual([0, 1, 2, 3]);
    expect(page.timeLimitMax).toBe(599);

    page.form.difficulty.set('BASIC');
    expect(page.rulesContext()).toMatchObject({ baseXp: 100, xpRange: { min: 0, max: 1000 } });
    page.form.difficulty.set('ADVANCED');
    expect(page.rulesContext().baseXp).toBe(500);
  });

  it('turns store items off and on again, giving back the ones that were chosen', () => {
    page.setItemEffects(['ABSORB_FAILURE']);
    expect(page.form.settings().itemsAllowed).toBe(true);

    page.setItemsAllowed('off');
    expect(page.form.settings()).toMatchObject({ itemsAllowed: false, allowedItemEffects: [] });

    page.setItemsAllowed('on');
    expect(page.form.settings().itemsAllowed).toBe(true);
    expect(page.itemEffects()).toEqual(['ABSORB_FAILURE']);
  });

  it('never allows items without any: none chosen blocks the rules, switching on again allows all', () => {
    page.setItemEffects([]);
    expect(page.itemsMissing()).toBe(true);
    expect(page.rulesStepValid()).toBe(false);

    page.setItemsAllowed('off');
    expect(page.itemsMissing()).toBe(false);

    page.setItemsAllowed('on');
    expect(page.itemsMissing()).toBe(false);
    expect(page.form.settings().allowedItemEffects).toEqual(
      CHALLENGE_ITEM_EFFECTS.map(effect => effect.alias),
    );
  });

  it('keeps «all» or «any» in place, usable only with two prerequisites or more', () => {
    expect(page.modeOptions().every(option => option.disabled)).toBe(true);

    page.prerequisiteIds.set(['node-a', 'unit-b']);

    expect(page.modeOptions().some(option => option.disabled)).toBe(false);
  });

  it('keeps the XP the teacher typed instead of the default of the difficulty', async () => {
    fillTheoretical();
    page.form.settings.update(settings => ({ ...settings, xp: 800, xpSemantics: 'FLAT' }));
    reachReview();

    page.submit();
    await settle();

    expect(createChallenge.mock.calls[0][0].settings).toMatchObject({ xp: 800 });
  });

  it('keeps the challenges and the units of the rule apart, and «none» empties only its select', () => {
    const options = {
      sections: [],
      elements: [
        { id: 'node-a', kind: 'node', name: 'Recursión', path: '', blocked: false },
        { id: 'unit-b', kind: 'section', name: 'Unidad 2', path: '', blocked: false },
      ],
    };
    vi.spyOn(page, 'prerequisiteOptions').mockReturnValue(
      options as unknown as ReturnType<typeof page.prerequisiteOptions>,
    );

    expect(page.prerequisiteNodeSelection()).toEqual(['none']);
    page.pickPrerequisites('node', ['none', 'node-a']);
    page.pickPrerequisites('section', ['none', 'unit-b']);
    expect(page.prerequisiteNodeIds()).toEqual(['node-a']);
    expect(page.prerequisiteUnitIds()).toEqual(['unit-b']);

    page.pickPrerequisites('node', ['node-a', 'none']);

    expect(page.prerequisiteNodeIds()).toEqual([]);
    expect(page.prerequisiteUnitIds()).toEqual(['unit-b']);
    expect(page.prerequisiteNodeSelection()).toEqual(['none']);
  });

  it('reviews the unlock rule in its own groups: the nodes, then the units, only those chosen', () => {
    const options = {
      sections: [],
      elements: [
        { id: 'node-a', kind: 'node', name: 'Recursión', path: '', blocked: false },
        { id: 'node-b', kind: 'node', name: 'Pilas', path: '', blocked: false },
        { id: 'unit-c', kind: 'section', name: 'Unidad 2', path: '', blocked: false },
      ],
    };
    vi.spyOn(page, 'prerequisiteOptions').mockReturnValue(
      options as unknown as ReturnType<typeof page.prerequisiteOptions>,
    );
    const labels = (): string[] => page.reviewNode().map(item => item.label);

    expect(labels()).toContain('Se desbloquea');
    // Without dates it says it is always open; with them, from and until on their own.
    expect(labels()).toContain('Disponible');
    page.hasWindow.set(true);
    expect(labels()).toEqual(expect.arrayContaining(['Desde', 'Hasta']));

    page.prerequisiteIds.set(['node-a', 'node-b', 'unit-c']);
    expect(labels()).toEqual(
      expect.arrayContaining(['Se desbloquea al completar los nodos', 'Y la unidad']),
    );
    expect(labels()).not.toContain('Se desbloquea');
    expect(page.reviewUnlock().nodes).toEqual(['Recursión', 'Pilas']);

    page.prerequisiteMode.set('OR');
    expect(labels()).toEqual(
      expect.arrayContaining(['Se desbloquea al completar alguno de los nodos', 'O la unidad']),
    );

    page.prerequisiteIds.set(['unit-c']);
    expect(labels()).toContain('Se desbloquea al completar la unidad');
    expect(page.reviewNode().some(item => item.key === 'nodes')).toBe(false);
  });

  it('reviews the challenge figures and the allowed items with their sprites', () => {
    page.form.retries.set('2');
    page.form.settings.update(settings => ({
      ...settings,
      coins: 50,
      itemsAllowed: true,
      allowedItemEffects: ['SHIELD'],
    }));

    expect(page.reviewStats().map(stat => stat.value)).toEqual([60, 2, 250]);
    expect(page.reviewCoins()).toBe(50);
    expect(page.reviewItems().map(item => item.kind)).toEqual(['shield']);

    page.form.settings.update(settings => ({ ...settings, itemsAllowed: false }));
    expect(page.reviewItems()).toEqual([]);
  });

  it('does not let the node open before the page was opened, to the minute', () => {
    page.hasWindow.set(true);
    expect(page.fromError()).toBe('');

    page.availableFrom.set('2000-01-01T00:00');

    expect(page.fromError()).not.toBe('');
    expect(page.courseStepValid()).toBe(false);
  });

  it('checks the dates only while they are switched on', () => {
    page.availableFrom.set('2000-01-01T00:00');

    expect(page.courseStepValid()).toBe(true);
    page.hasWindow.set(true);
    expect(page.courseStepValid()).toBe(false);
  });

  it('saves the lives policy the roadmap keeps and warns past the lives a student holds', () => {
    expect(page.livesPolicy()).toBe('STANDARD');

    page.setLivesAmount('4');
    expect(page.livesWarning()).toBe(true);
    page.setLivesAmount('9');
    expect(page.livesAmount()).toBe(4);

    // Giving back offers up to three: four comes down, with nothing to warn about.
    page.setLivesMode('RECOVERY');
    expect(page.livesPolicy()).toBe('RECOVERY');
    expect(page.livesAmount()).toBe(3);
    expect(page.livesAmountOptions().map(option => option.value)).toEqual(['1', '2', '3']);
    page.setLivesAmount('4');
    expect(page.livesAmount()).toBe(3);
    expect(page.livesWarning()).toBe(false);

    // «No life» has no value in the roadmap yet: the node keeps the standard policy.
    page.setLivesMode('NONE');
    expect(page.livesPolicy()).toBe('STANDARD');
    expect(page.livesWarning()).toBe(false);
  });

  it('goes back a step, skipping the rules of an existing challenge', () => {
    page.setSource('existing');
    page.existingId.set('existing-1');
    page.next();
    expect(page.step()).toBe('course');

    page.back();

    expect(page.step()).toBe('challenge');
  });

  it('opens the description as rich text', () => {
    expect(page.form.descriptionMode()).toBe('rich');
  });

  /**
   * A stand-in for the quiz composer of «Contenido» (the template is not rendered here): one
   * question, with the given problem, and a save that reports as told.
   */
  function fakeComposer(
    problem: { text: string; position: number | null } | null,
    onSave: () => void = () => undefined,
  ): { save: ReturnType<typeof vi.fn> } {
    const composer = {
      selected: signal([{}]),
      contentProblem: signal(problem),
      totalLabel: signal('100'),
      save: vi.fn(onSave),
    };
    Object.defineProperty(page, 'composer', { value: signal(composer) });
    return composer;
  }

  it('goes through five steps, and an existing challenge skips its rules and its content', () => {
    fillTheoretical();
    expect(page.steps().map(step => step.id)).toEqual([
      'challenge',
      'rules',
      'course',
      'content',
      'review',
    ]);
    page.next();
    page.next();
    page.next();
    expect(page.step()).toBe('content');

    page.setSource('existing');
    page.existingId.set('existing-1');
    page.goTo(0);
    page.next();
    expect(page.step()).toBe('course');
    page.next();
    expect(page.step()).toBe('review');
    page.back();
    expect(page.step()).toBe('course');
  });

  it('leaves the content for later: no quiz is saved and the course gets the challenge', async () => {
    fillTheoretical();
    page.setContentTiming('later');
    reachReview();
    expect(page.contentState()).toBe('later');

    page.submit();
    await settle();

    expect(navigate).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL, expect.anything());
  });

  it('saves the quiz written in «Contenido» after the node, and retries only it when it failed', async () => {
    fillTheoretical();
    let fails = true;
    const composer = fakeComposer(null, () =>
      fails ? page.onContentFailed() : page.onContentSaved(),
    );
    reachReview();
    expect(page.contentState()).toBe('configured');

    page.submit();
    await settle();
    expect(composer.save).toHaveBeenCalledWith(CREATED.id);
    expect(page.errorMessage()).not.toBe('');
    expect(page.step()).toBe('content');
    expect(navigateByUrl).not.toHaveBeenCalled();

    fails = false;
    page.submit();
    await settle();

    expect(createChallenge).toHaveBeenCalledTimes(1);
    expect(store.addActivityAfterPrevious).toHaveBeenCalledTimes(1);
    expect(composer.save).toHaveBeenCalledTimes(2);
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
  });

  it('does not go on from «Contenido» with a quiz whose points do not add up', () => {
    fillTheoretical();
    fakeComposer({ text: 'faltan puntos', position: 1 });
    page.next();
    page.next();
    page.next();
    expect(page.step()).toBe('content');

    page.next();

    expect(page.step()).toBe('content');
    expect(page.contentState()).toBe('invalid');
  });

  it('asks before leaving once something was typed', () => {
    expect(page.canLeave('/elsewhere')).toBe(true);

    page.form.title.set('Recursión');

    expect(page.canLeave('/elsewhere')).toBe(false);
    expect(page.pendingNavigation()).toEqual({ url: '/elsewhere' });
  });
});
