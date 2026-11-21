/**
 * Lightweight zero-dependency tween and timeline helper for the casino 3D kit.
 *
 * Designed for seek-free, cancellable Three.js animations with first-class
 * `prefers-reduced-motion` support: under reduced motion, spatial animations
 * collapse to 0 ms and optional fade tweens cap at 120 ms.
 */

/** Maps normalized time `t` in `[0, 1]` to an eased progress value. */
export type EasingFn = (t: number) => number;

/** Maximum duration (ms) allowed for fade animations when reduced motion is active. */
export const REDUCED_MOTION_FADE_MS = 120;

/** Linear progression (identity). */
export const linear: EasingFn = (t: number): number => clamp01(t);

/** Decelerating cubic curve — smooth natural landing. */
export const easeOutCubic: EasingFn = (t: number): number => {
  const x = clamp01(t);
  return 1 - (1 - x) ** 3;
};

/** Symmetric quadratic acceleration and deceleration. */
export const easeInOutQuad: EasingFn = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
};

/** Accelerating quadratic curve. */
export const easeInQuad: EasingFn = (t: number): number => {
  const x = clamp01(t);
  return x * x;
};

/** Decelerating quadratic curve. */
export const easeOutQuad: EasingFn = (t: number): number => {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
};

/** Slight overshoot then settle — crisp card/button pop. */
export const easeOutBack: EasingFn = (t: number): number => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
};

/** Damped physical bounce — classic Robert Penner easeOutBounce. */
export const easeOutBounce: EasingFn = (t: number): number => {
  let x = clamp01(t);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  }
  if (x < 2 / d1) {
    x -= 1.5 / d1;
    return n1 * x * x + 0.75;
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1;
    return n1 * x * x + 0.9375;
  }
  x -= 2.625 / d1;
  return n1 * x * x + 0.984375;
};

/**
 * Crisp clay-chip settle curve: fast drop into a tiny 1-bounce click with no rubbery overshoot.
 * Reaches `1` at `0.78`, hops slightly back to `0.94`, then locks cleanly to `1`.
 */
export const easeChipSettle: EasingFn = (t: number): number => {
  const x = clamp01(t);
  if (x < 0.78) {
    const p = x / 0.78;
    return p * p;
  }
  const p = (x - 0.78) / 0.22;
  return 1 - 0.06 * Math.sin(p * Math.PI);
};

/** Options for {@link tween}. */
export interface TweenOptions {
  /** Starting numeric value. */
  readonly from: number;
  /** Ending numeric value. */
  readonly to: number;
  /** Duration in milliseconds. */
  readonly duration: number;
  /** Optional delay before starting, in milliseconds (collapses to 0 under reduced motion). */
  readonly delay?: number;
  /** Easing curve (defaults to {@link easeOutCubic}). */
  readonly ease?: EasingFn;
  /** Called on each frame with the interpolated value and eased progress. */
  readonly onUpdate: (value: number, progress: number) => void;
  /** Optional callback fired once the tween reaches `to` (not called if cancelled). */
  readonly onComplete?: () => void;
  /** When `true`, collapses duration to 0 ms (or <= 120 ms when `fade` is `true`). */
  readonly reducedMotion?: boolean;
  /** Marks an opacity/fade transition that may retain up to 120 ms under reduced motion. */
  readonly fade?: boolean;
  /** Optional abort signal that cancels this tween cleanly when aborted. */
  readonly signal?: AbortSignal;
  /** Optional callback invoked after every update (e.g. `stage.requestRender`). */
  readonly onFrame?: () => void;
}

/**
 * Computes the effective duration honoring `prefers-reduced-motion`.
 * Spatial tweens collapse to `0`; fade tweens cap at {@link REDUCED_MOTION_FADE_MS}.
 */
export function resolveTweenDuration(
  duration: number,
  reducedMotion = false,
  fade = false,
): number {
  const safe = Math.max(0, Number.isFinite(duration) ? duration : 0);
  if (!reducedMotion) return safe;
  return fade ? Math.min(safe, REDUCED_MOTION_FADE_MS) : 0;
}

/**
 * Animates a scalar from `from` to `to` over `duration` ms.
 *
 * Always resolves cleanly (never rejects on cancellation) so scene disposal
 * never produces unhandled promise rejections.
 */
export function tween(options: TweenOptions): Promise<void> {
  const {
    from,
    to,
    ease = easeOutCubic,
    onUpdate,
    onComplete,
    reducedMotion = false,
    fade = false,
    signal,
    onFrame,
  } = options;

  if (signal?.aborted) {
    return Promise.resolve();
  }

  const effectiveDuration = resolveTweenDuration(options.duration, reducedMotion, fade);
  const effectiveDelay = reducedMotion ? 0 : Math.max(0, options.delay ?? 0);

  if (effectiveDuration === 0 && effectiveDelay === 0) {
    onUpdate(to, 1);
    onFrame?.();
    onComplete?.();
    return Promise.resolve();
  }

  return new Promise<void>(resolve => {
    const startTime = nowMs() + effectiveDelay;
    let rafId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let settled = false;

    const cleanup = (): void => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = (completed: boolean): void => {
      if (settled) return;
      settled = true;
      cleanup();
      if (completed) {
        onComplete?.();
      }
      resolve();
    };

    const onAbort = (): void => {
      finish(false);
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    const scheduleNext = (cb: () => void): void => {
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          cb();
        });
      } else {
        timerId = setTimeout(() => {
          timerId = null;
          cb();
        }, 16);
      }
    };

    const step = (): void => {
      if (settled || signal?.aborted) {
        finish(false);
        return;
      }

      const current = nowMs();
      if (current < startTime) {
        scheduleNext(step);
        return;
      }

      if (effectiveDuration === 0) {
        onUpdate(to, 1);
        onFrame?.();
        finish(true);
        return;
      }

      const raw = clamp01((current - startTime) / effectiveDuration);
      const eased = raw >= 1 ? 1 : ease(raw);
      const value = raw >= 1 ? to : from + (to - from) * eased;
      onUpdate(value, eased);
      onFrame?.();

      if (raw >= 1) {
        finish(true);
      } else {
        scheduleNext(step);
      }
    };

    scheduleNext(step);
  });
}

/** Options for {@link wait}. */
export interface WaitOptions {
  readonly reducedMotion?: boolean;
  readonly signal?: AbortSignal;
}

/** Waits `ms` milliseconds, collapsing to 0 under reduced motion and cancelling on abort. */
export function wait(ms: number, options: WaitOptions = {}): Promise<void> {
  const { reducedMotion = false, signal } = options;
  if (signal?.aborted) return Promise.resolve();
  const effective = reducedMotion ? 0 : Math.max(0, ms);
  if (effective === 0) return Promise.resolve();

  return new Promise<void>(resolve => {
    let settled = false;
    const onAbort = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(id);
      resolve();
    };
    const id = setTimeout(() => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, effective);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Runs async animation steps strictly one after another.
 * Stops early without running subsequent steps when `signal` is aborted.
 */
export async function sequence(
  steps: readonly (() => Promise<void>)[],
  signal?: AbortSignal,
): Promise<void> {
  for (const step of steps) {
    if (signal?.aborted) return;
    await step();
  }
}

/**
 * Runs multiple animation tasks concurrently and resolves when all complete.
 * Accepts either lazy task thunks or already-created promises.
 */
export async function parallel(
  tasks: readonly ((() => Promise<void>) | Promise<void>)[],
): Promise<void> {
  if (tasks.length === 0) return;
  await Promise.all(tasks.map(task => (typeof task === 'function' ? task() : task)));
}

/**
 * Tracks a group of tweens (for example, all animations owned by a {@link CasinoStage})
 * so they can be cancelled together on reset or disposal.
 */
export class TweenGroup {
  private controller = new AbortController();
  private running = 0;

  /**
   * @param getReducedMotion returns whether reduced motion is currently active
   * @param onActivityChange optional hook notified when active tween count toggles between 0 and >0
   * @param onFrame optional hook called after every tween frame (e.g. `requestRender`)
   */
  constructor(
    private readonly getReducedMotion: () => boolean = () => false,
    private readonly onActivityChange?: (active: boolean) => void,
    private readonly onFrame?: () => void,
  ) {}

  /** Number of currently active tweens in this group. */
  get activeCount(): number {
    return this.running;
  }

  /** Abort signal that fires when {@link cancelAll} or {@link dispose} is called. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** Starts a tween bound to this group's lifecycle and reduced-motion flag. */
  tween(
    options: Omit<TweenOptions, 'signal' | 'onFrame'> & { signal?: AbortSignal },
  ): Promise<void> {
    const mergedSignal = mergeSignals(this.controller.signal, options.signal);
    const wasIdle = this.running === 0;
    this.running++;
    if (wasIdle) this.onActivityChange?.(true);

    return tween({
      ...options,
      reducedMotion: options.reducedMotion ?? this.getReducedMotion(),
      signal: mergedSignal,
      onFrame: this.onFrame,
    }).finally(() => {
      this.running = Math.max(0, this.running - 1);
      if (this.running === 0) this.onActivityChange?.(false);
    });
  }

  /** Delays inside this group's lifecycle. */
  wait(ms: number): Promise<void> {
    return wait(ms, {
      reducedMotion: this.getReducedMotion(),
      signal: this.controller.signal,
    });
  }

  /** Runs steps in sequence, aborting if this group is cancelled or disposed. */
  sequence(steps: readonly (() => Promise<void>)[]): Promise<void> {
    return sequence(steps, this.controller.signal);
  }

  /** Runs tasks in parallel. */
  parallel(tasks: readonly ((() => Promise<void>) | Promise<void>)[]): Promise<void> {
    return parallel(tasks);
  }

  /** Cancels all running tweens and prepares a fresh signal for future animations. */
  cancelAll(): void {
    this.controller.abort();
    this.controller = new AbortController();
    if (this.running > 0) {
      this.running = 0;
      this.onActivityChange?.(false);
    }
  }

  /** Permanently cancels all tweens (no new tweens will run after disposal). */
  dispose(): void {
    this.controller.abort();
    this.running = 0;
  }
}

function clamp01(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function mergeSignals(primary: AbortSignal, secondary?: AbortSignal): AbortSignal {
  if (!secondary) return primary;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([primary, secondary]);
  }
  const merged = new AbortController();
  const abort = (): void => merged.abort();
  if (primary.aborted || secondary.aborted) {
    merged.abort();
    return merged.signal;
  }
  primary.addEventListener('abort', abort, { once: true });
  secondary.addEventListener('abort', abort, { once: true });
  return merged.signal;
}
