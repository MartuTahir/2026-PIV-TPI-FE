import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  REDUCED_MOTION_FADE_MS,
  TweenGroup,
  easeChipSettle,
  easeInOutQuad,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  linear,
  parallel,
  resolveTweenDuration,
  sequence,
  tween,
  wait,
} from './tween';

describe('casino-3d tween', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('easing functions', () => {
    it.each([
      ['linear', linear],
      ['easeOutCubic', easeOutCubic],
      ['easeInOutQuad', easeInOutQuad],
      ['easeOutBack', easeOutBack],
      ['easeOutBounce', easeOutBounce],
      ['easeChipSettle', easeChipSettle],
    ])('%s starts at 0 and ends at 1', (_name, fn) => {
      expect(fn(0)).toBeCloseTo(0, 5);
      expect(fn(1)).toBeCloseTo(1, 5);
      expect(fn(-0.5)).toBeCloseTo(0, 5);
      expect(fn(1.5)).toBeCloseTo(1, 5);
    });

    it('easeOutBack overshoots past 1 before settling', () => {
      expect(easeOutBack(0.6)).toBeGreaterThan(1);
    });

    it('easeChipSettle stays <= 1 (no rubbery overshoot) with a tiny click bounce', () => {
      for (let i = 0; i <= 20; i++) {
        expect(easeChipSettle(i / 20)).toBeLessThanOrEqual(1.0001);
      }
      expect(easeChipSettle(0.78)).toBeCloseTo(1, 2);
      expect(easeChipSettle(0.89)).toBeLessThan(1);
      expect(easeChipSettle(0.89)).toBeGreaterThan(0.92);
    });
  });

  describe('resolveTweenDuration', () => {
    it('keeps normal durations when reducedMotion is false', () => {
      expect(resolveTweenDuration(400, false, false)).toBe(400);
      expect(resolveTweenDuration(400, false, true)).toBe(400);
    });

    it('collapses spatial animations to 0 and caps fades at 120 ms under reducedMotion', () => {
      expect(resolveTweenDuration(400, true, false)).toBe(0);
      expect(resolveTweenDuration(400, true, true)).toBe(REDUCED_MOTION_FADE_MS);
      expect(resolveTweenDuration(80, true, true)).toBe(80);
    });
  });

  describe('tween()', () => {
    it('interpolates from start to end and resolves on completion', async () => {
      const updates: number[] = [];
      let completed = false;

      const promise = tween({
        from: 10,
        to: 50,
        duration: 200,
        ease: linear,
        onUpdate: v => updates.push(v),
        onComplete: () => {
          completed = true;
        },
      });

      await vi.advanceTimersByTimeAsync(100);
      expect(updates.length).toBeGreaterThan(0);
      expect(updates[updates.length - 1]).toBeGreaterThan(10);
      expect(updates[updates.length - 1]).toBeLessThan(50);
      expect(completed).toBe(false);

      await vi.advanceTimersByTimeAsync(150);
      await promise;

      expect(updates[updates.length - 1]).toBe(50);
      expect(completed).toBe(true);
    });

    it('completes synchronously at final value when reducedMotion is true', async () => {
      const onUpdate = vi.fn();
      const onComplete = vi.fn();

      await tween({
        from: 0,
        to: 100,
        duration: 500,
        delay: 200,
        reducedMotion: true,
        onUpdate,
        onComplete,
      });

      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(100, 1);
      expect(onComplete).toHaveBeenCalledOnce();
    });

    it('caps fade tweens to <= 120 ms under reducedMotion', async () => {
      let current = 0;
      const promise = tween({
        from: 0,
        to: 1,
        duration: 500,
        reducedMotion: true,
        fade: true,
        onUpdate: v => {
          current = v;
        },
      });

      await vi.advanceTimersByTimeAsync(60);
      expect(current).toBeGreaterThan(0);
      expect(current).toBeLessThan(1);

      await vi.advanceTimersByTimeAsync(80);
      await promise;
      expect(current).toBe(1);
    });

    it('stops updating and does not call onComplete when aborted', async () => {
      const controller = new AbortController();
      const onUpdate = vi.fn();
      const onComplete = vi.fn();

      const promise = tween({
        from: 0,
        to: 100,
        duration: 400,
        signal: controller.signal,
        onUpdate,
        onComplete,
      });

      await vi.advanceTimersByTimeAsync(80);
      const countAtAbort = onUpdate.mock.calls.length;
      controller.abort();
      await promise;

      await vi.advanceTimersByTimeAsync(500);
      expect(onUpdate.mock.calls.length).toBe(countAtAbort);
      expect(onComplete).not.toHaveBeenCalled();
    });
  });

  describe('sequence, parallel and TweenGroup', () => {
    it('runs sequence steps strictly in order and stops on abort', async () => {
      const order: string[] = [];
      const controller = new AbortController();

      const promise = sequence(
        [
          async (): Promise<void> => {
            order.push('a-start');
            await wait(100, { signal: controller.signal });
            order.push('a-end');
          },
          async (): Promise<void> => {
            order.push('b-start');
            await wait(100, { signal: controller.signal });
            order.push('b-end');
          },
        ],
        controller.signal,
      );

      await vi.advanceTimersByTimeAsync(100);
      expect(order).toEqual(['a-start', 'a-end', 'b-start']);
      controller.abort();
      await promise;
      expect(order).toEqual(['a-start', 'a-end', 'b-start', 'b-end']);
    });

    it('runs parallel tasks concurrently', async () => {
      let a = 0;
      let b = 0;

      const promise = parallel([
        (): Promise<void> =>
          tween({
            from: 0,
            to: 10,
            duration: 100,
            onUpdate: v => {
              a = v;
            },
          }),
        (): Promise<void> =>
          tween({
            from: 0,
            to: 20,
            duration: 200,
            onUpdate: v => {
              b = v;
            },
          }),
      ]);

      await vi.advanceTimersByTimeAsync(120);
      expect(a).toBe(10);
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThan(20);

      await vi.advanceTimersByTimeAsync(120);
      await promise;
      expect(b).toBe(20);
    });

    it('cancels all active tweens when TweenGroup.dispose() is called', async () => {
      const activity: boolean[] = [];
      const onComplete = vi.fn();
      const group = new TweenGroup(
        () => false,
        active => activity.push(active),
      );

      const p1 = group.tween({
        from: 0,
        to: 1,
        duration: 300,
        onUpdate: () => undefined,
        onComplete,
      });
      expect(group.activeCount).toBe(1);
      expect(activity).toEqual([true]);

      group.dispose();
      await p1;

      expect(group.activeCount).toBe(0);
      expect(onComplete).not.toHaveBeenCalled();
    });
  });
});
