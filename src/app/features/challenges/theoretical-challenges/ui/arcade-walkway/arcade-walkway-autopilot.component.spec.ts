import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { StudentQuestion } from '../../data-access/student-attempt.models';
import { ArcadeWalkwayComponent, START_X, TALK_RANGE } from './arcade-walkway.component';
import { SceneArt, sceneArt } from './arcade-scenes';
import { isChosen } from './walkway-stations';
import { levelAt } from './walkway-terrain';

/** A flat scene without extras: the tests are about the rules of the automatic walk. */
const FLAT_SCENE: SceneArt = {
  ...sceneArt('MEADOW'),
  door: null,
  props: undefined,
  terrain: undefined,
  finale: undefined,
  sign: { ...sceneArt('MEADOW').sign, art: undefined },
};

/** The longest the first walk and the others last, in seconds, as the component limits them. */
const FIRST_LEG_SECONDS = 1.5;
const LEG_SECONDS = 4;
const FRAME_MS = 50;

describe('ArcadeWalkwayComponent with the autopilot', () => {
  const questions: StudentQuestion[] = [1, 2, 3].map(itemVersionId => ({
    itemVersionId,
    statement: `Pregunta ${itemVersionId}`,
    type: 'TRUE_FALSE',
    points: 0,
    payload: {},
  }));

  let fixture: ComponentFixture<ArcadeWalkwayComponent>;
  let walkway: ArcadeWalkwayComponent;
  let frames: Map<number, FrameRequestCallback>;
  let now: number;

  /** Replaces the animation frames with a queue that the test runs by hand. */
  const queueFrames = (): void => {
    frames = new Map<number, FrameRequestCallback>();
    let lastId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      lastId += 1;
      frames.set(lastId, callback);
      return lastId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  };

  /** Runs frames of 50 ms until the condition holds; returns how many seconds it took. */
  const runUntil = (done: () => boolean, maxSeconds = 12): number => {
    let seconds = 0;
    while (!done() && seconds < maxSeconds) {
      const oldest = frames.keys().next();
      if (oldest.done) {
        // Nothing is moving: a timer (the stop at a chest) is what is left.
        vi.advanceTimersByTime(FRAME_MS);
      } else {
        const callback = frames.get(oldest.value);
        frames.delete(oldest.value);
        now += FRAME_MS;
        callback?.(now);
      }
      seconds += FRAME_MS / 1000;
    }
    fixture.detectChanges();
    return seconds;
  };

  const render = (
    navigation: 'FREE' | 'FORWARD_ONLY' = 'FREE',
    answers: Record<number, unknown> = {},
    asked: StudentQuestion[] = questions,
  ): void => {
    fixture = TestBed.createComponent(ArcadeWalkwayComponent);
    fixture.componentRef.setInput('questions', asked);
    fixture.componentRef.setInput('answers', answers);
    fixture.componentRef.setInput('navigation', navigation);
    fixture.componentRef.setInput('sceneOverride', FLAT_SCENE);
    fixture.componentRef.setInput('autopilot', true);
    fixture.detectChanges();
    walkway = fixture.componentInstance;
    // The walk starts after the first render, as the scene shows.
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideSpanishI18n({})] });
    now = performance.now();
    queueFrames();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('walks to the first character by itself and opens its dialog, in no more than the first-walk limit', () => {
    render();

    const seconds = runUntil(() => walkway.openIndex() === 0);

    expect(walkway.openIndex()).toBe(0);
    expect(seconds).toBeLessThanOrEqual(FIRST_LEG_SECONDS + 0.2);
    expect(walkway.playerX()).toBe(walkway.npcX(0) - TALK_RANGE / 2);
  });

  it('goes on to the next character, within the walk limit, when the dialog is closed', () => {
    render();
    runUntil(() => walkway.openIndex() === 0);

    walkway.closeDialog();
    const seconds = runUntil(() => walkway.openIndex() === 1);

    expect(walkway.openIndex()).toBe(1);
    expect(seconds).toBeLessThanOrEqual(LEG_SECONDS + 0.2);
  });

  it('goes to the door after the last character and asks whether to submit', () => {
    render();
    for (const index of [0, 1, 2]) {
      runUntil(() => walkway.openIndex() === index);
      walkway.closeDialog();
    }

    runUntil(() => walkway.confirmingExit());

    expect(walkway.confirmingExit()).toBe(true);
    expect(walkway.playerX()).toBe(walkway.doorX());
  });

  it('ignores the arrows and E: the student does not move the player', () => {
    render();
    const walking = frames.size;

    // The autopilot walks to the right; the left arrow would turn the player around.
    walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    walkway.onKeyDown(new KeyboardEvent('keydown', { key: 'e', cancelable: true }));

    expect(walkway.direction()).not.toBe(-1);
    expect(frames.size).toBe(walking);
    expect(walkway.openIndex()).toBeNull();
  });

  it('does not start when the scene is not interactive', () => {
    fixture = TestBed.createComponent(ArcadeWalkwayComponent);
    fixture.componentRef.setInput('questions', questions);
    fixture.componentRef.setInput('sceneOverride', FLAT_SCENE);
    fixture.componentRef.setInput('autopilot', true);
    fixture.componentRef.setInput('interactive', false);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(frames.size).toBe(0);
    expect(fixture.componentInstance.playerX()).toBe(START_X);
  });

  describe('showing the answer', () => {
    it('stops at the chest the student chose before going to the next character', () => {
      render('FREE', { 1: { value: true } });
      const chosen = (walkway.stations()[0]?.spots ?? []).findIndex(
        spot => spot.kind === 'door' && isChosen(spot, { value: true }),
      );
      const chestX = walkway.spotX(0, chosen);
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();
      runUntil(() => walkway.playerX() === chestX);

      expect(chosen).toBeGreaterThanOrEqual(0);
      expect(walkway.playerX()).toBe(chestX);
      expect(walkway.openIndex()).toBeNull();

      runUntil(() => walkway.openIndex() === 1);
      expect(walkway.openIndex()).toBe(1);
    });

    it('goes straight on when the question has no answer to show', () => {
      render();
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();
      runUntil(() => walkway.openIndex() === 1);

      expect(walkway.openIndex()).toBe(1);
    });
  });

  describe('the delivery', () => {
    const reachTheDoor = (): void => {
      for (const index of [0, 1, 2]) {
        runUntil(() => walkway.openIndex() === index);
        walkway.closeDialog();
      }
      runUntil(() => walkway.confirmingExit());
    };

    it('tells that the student can come back to the questions, in a free walkway', () => {
      render('FREE');
      reachTheDoor();
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(walkway.exitNavigationKey()).toBe('arcadeWalkway.exitFree');
      expect(walkway.pendingCount()).toBe(3);
      expect(text).toContain('Te faltan 3 preguntas por responder.');
    });

    it('tells that the student cannot come back, in a forward-only walkway', () => {
      render('FORWARD_ONLY');
      reachTheDoor();

      expect(walkway.exitNavigationKey()).toBe('arcadeWalkway.exitForwardOnly');
    });

    it('goes back to the first question left without an answer when the student keeps playing', () => {
      render('FREE', { 1: { value: true } });
      reachTheDoor();

      walkway.cancelExit();
      runUntil(() => walkway.openIndex() !== null);

      expect(walkway.confirmingExit()).toBe(false);
      expect(walkway.openIndex()).toBe(1);
    });

    it('goes through the door, then the result may show once the scene is closed', () => {
      render('FREE', { 1: { value: true }, 2: { value: true }, 3: { value: true } });
      const submitted = vi.fn();
      walkway.exit.subscribe(submitted);
      reachTheDoor();

      walkway.confirmExit();
      expect(submitted).toHaveBeenCalledTimes(1);
      expect(walkway.closing()).toBe(true);

      runUntil(() => !walkway.closing(), 6);

      expect(walkway.closing()).toBe(false);
      expect(walkway.playerX()).toBeGreaterThan(walkway.doorX());
    });
  });

  describe('going back to a question', () => {
    it('walks to any question from the chips of a free walkway', () => {
      render('FREE');
      runUntil(() => walkway.openIndex() === 0);

      expect(walkway.canJump()).toBe(true);
      walkway.jumpTo(2);
      runUntil(() => walkway.openIndex() === 2);

      expect(walkway.openIndex()).toBe(2);
    });

    it('does not let the student go back in a forward-only walkway', () => {
      render('FORWARD_ONLY');
      runUntil(() => walkway.openIndex() === 0);

      expect(walkway.canJump()).toBe(false);
      walkway.jumpTo(2);
      fixture.detectChanges();

      expect(walkway.openIndex()).toBe(0);
    });

    it('marks the answered questions and the one the player is at', () => {
      render('FREE', { 1: { value: true } });
      runUntil(() => walkway.openIndex() === 0);

      expect(walkway.questionChips().map(chip => [chip.answered, chip.current])).toEqual([
        [true, true],
        [false, false],
        [false, false],
      ]);
    });
  });

  describe('showing an ordering and a matching', () => {
    const ordering: StudentQuestion = {
      itemVersionId: 5,
      statement: 'Ordená los pasos',
      type: 'ORDERING',
      points: 0,
      payload: { items: ['push', 'add', 'commit', 'editar'] },
    };
    const matching: StudentQuestion = {
      itemVersionId: 6,
      statement: 'Uní cada cláusula',
      type: 'MATCHING',
      points: 0,
      payload: { left: ['WHERE', 'GROUP BY'], right: ['Filtra', 'Agrupa', 'Ordena'] },
    };

    it('visits the scrolls in the order the student gave', () => {
      render('FREE', { 5: { order: ['add', 'push', 'commit', 'editar'] } }, [ordering]);
      const spots = walkway.stations()[0]?.spots ?? [];
      const x = (item: string): number =>
        walkway.spotX(
          0,
          spots.findIndex(spot => spot.kind === 'scroll' && spot.item === item),
        );
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();

      for (const item of ['add', 'push', 'commit', 'editar']) {
        runUntil(() => walkway.playerX() === x(item));
        expect(walkway.playerX()).toBe(x(item));
      }
    });

    it('takes each object to the pedestal the student put it on', () => {
      render('FREE', { 6: { pairs: [{ left: 'GROUP BY', right: 'Agrupa' }] } }, [matching]);
      const spots = walkway.stations()[0]?.spots ?? [];
      const objectX = walkway.spotX(
        0,
        spots.findIndex(spot => spot.kind === 'item' && spot.left === 'GROUP BY'),
      );
      const pedestalX = walkway.spotX(
        0,
        spots.findIndex(spot => spot.kind === 'pedestal' && spot.right === 'Agrupa'),
      );
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();
      runUntil(() => walkway.playerX() === objectX);
      expect(walkway.playerX()).toBe(objectX);

      runUntil(() => walkway.playerX() === pedestalX);
      expect(walkway.playerX()).toBe(pedestalX);
    });
  });

  describe('showing an answer typed on a machine', () => {
    const cloze: StudentQuestion = {
      itemVersionId: 7,
      statement: 'Completá',
      type: 'CLOZE',
      points: 0,
      payload: {
        text: 'Java es ___ y vale ___',
        blanks: [
          { type: 'SHORT_ANSWER', payload: {} },
          { type: 'NUMERIC', payload: {} },
        ],
      },
    };
    const wholeMachine: StudentQuestion = {
      itemVersionId: 8,
      statement: '¿Cuánto es 2 + 2?',
      type: 'NUMERIC',
      points: 0,
      payload: {},
    };

    it('walks to the machine of each blank that took an answer, and not to the other', () => {
      render('FREE', { 7: { blanks: [{ index: 1, response: { value: 4 } }] } }, [cloze]);
      const spots = walkway.stations()[0]?.spots ?? [];
      const calculatorX = walkway.spotX(
        0,
        spots.findIndex(spot => spot.kind === 'calculator'),
      );
      const typewriterX = walkway.spotX(
        0,
        spots.findIndex(spot => spot.kind === 'typewriter'),
      );
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();
      runUntil(() => walkway.playerX() === calculatorX);

      expect(walkway.playerX()).toBe(calculatorX);
      expect(walkway.playerX()).not.toBe(typewriterX);
    });

    it('goes straight on from a question that is answered by a machine of its own', () => {
      render('FREE', { 8: { value: 4 } }, [wholeMachine, cloze]);
      runUntil(() => walkway.openIndex() === 0);

      walkway.closeDialog();
      runUntil(() => walkway.openIndex() === 1);

      expect(walkway.openIndex()).toBe(1);
    });
  });

  describe('on a walkway with heights', () => {
    it('climbs the ladder rung by rung, at the pace of the climb, and not in one step', () => {
      fixture = TestBed.createComponent(ArcadeWalkwayComponent);
      fixture.componentRef.setInput('questions', questions);
      fixture.componentRef.setInput('sceneOverride', sceneArt('PIRATE_ISLAND'));
      fixture.componentRef.setInput('autopilot', true);
      fixture.detectChanges();
      fixture.detectChanges();
      walkway = fixture.componentInstance;
      const levels = new Set<number>();
      let climbed = false;
      // The second character stands on a higher floor than the first.
      runUntil(() => walkway.openIndex() === 0, 30);
      walkway.closeDialog();

      runUntil(() => {
        climbed ||= walkway.playerMode() === 'climb';
        if (walkway.playerMode() === 'climb') {
          levels.add(Math.round(walkway.playerLevel() * 10));
        }
        return walkway.openIndex() === 1;
      }, 30);

      expect(walkway.openIndex()).toBe(1);
      expect(climbed).toBe(true);
      expect(levels.size).toBeGreaterThan(3);
      expect(walkway.playerLevel()).toBe(levelAt(walkway.terrain(), walkway.playerX()));
    });
  });
});
