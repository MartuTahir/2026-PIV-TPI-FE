import { DOCUMENT } from '@angular/common';
import { Injectable, InjectionToken, inject } from '@angular/core';

import { LoggerService } from '../../../logger/logger.service';
import { PetVariant, petSpec } from './help-mascot.catalog';
import { MascotMotion, Offset } from './help-mascot.pose';
import { MascotRenderer, StageArea, createThreeRenderer } from './help-mascot.renderer';

/** Creates the renderer for a canvas. */
export type RendererFactory = (canvas: HTMLCanvasElement) => Promise<MascotRenderer>;

/** The factory the stage uses. Tests replace it with a fake renderer. */
export const HELP_MASCOT_RENDERER_FACTORY = new InjectionToken<RendererFactory>(
  'HELP_MASCOT_RENDERER_FACTORY',
  { providedIn: 'root', factory: (): RendererFactory => createThreeRenderer },
);

/** Clock of the stage, in seconds. Tests replace it to control time. */
export const HELP_MASCOT_CLOCK = new InjectionToken<() => number>('HELP_MASCOT_CLOCK', {
  providedIn: 'root',
  factory: () => (): number => performance.now() / 1000,
});

/** What the stage needs to show one mascot. */
export interface StageRequest {
  /** Lowercase value of the pet identifier. */
  readonly kind: string;
  /** Optional color variant (`'A'` or `'B'`, used by `chicken` and `robot`). */
  readonly variant?: PetVariant;
  /** Where the mascot stands (the free column beside the pop). Read every frame: the pop moves. */
  readonly area: () => StageArea | null;
  /** The info button: the mascot flies in from it and back to it. */
  readonly origin: () => DOMRect | null;
}

/**
 * The one place where the help mascot is drawn: a single full-screen, transparent canvas for the
 * whole app. Nothing is created until a mascot is requested, so while there is no mascot source
 * the stage costs nothing: no canvas, no WebGL context and no `three` download.
 */
@Injectable({ providedIn: 'root' })
export class HelpMascotStage {
  private readonly document = inject(DOCUMENT);
  private readonly createRenderer = inject(HELP_MASCOT_RENDERER_FACTORY);
  private readonly logger = inject(LoggerService);
  private readonly now = inject(HELP_MASCOT_CLOCK);

  private canvas: HTMLCanvasElement | null = null;
  private renderer: Promise<MascotRenderer | null> | null = null;
  /** The renderer once it is up, so the frame loop does not wait on a promise each time. */
  private ready: MascotRenderer | null = null;
  private motion: MascotMotion | null = null;
  private request: StageRequest | null = null;
  private frame = 0;
  private lastTime = 0;
  private session = 0;
  /** Last spot the mascot stood on: it keeps flying back after the pop (and its spot) is gone. */
  private lastArea: StageArea | null = null;

  /** True while a mascot is on stage (or still leaving). */
  get active(): boolean {
    return this.motion !== null;
  }

  /**
   * Shows a mascot: loads its model, flies it in from the info button and starts the loop.
   * Never throws: when anything fails there is simply no mascot.
   */
  async show(request: StageRequest): Promise<void> {
    const mine = ++this.session;
    this.stopLoop();
    this.motion = null;
    this.lastArea = null;

    const spec = petSpec(request.kind, request.variant);
    if (!spec) return;

    const renderer = await this.ensureRenderer();
    if (!renderer || mine !== this.session) return;
    this.ready = renderer;
    const roles = await renderer.setPet(request.kind, spec);
    if (!roles || mine !== this.session) return;

    const motion = new MascotMotion({
      kind: request.kind,
      type: spec.type,
      reducedMotion: (): boolean => this.prefersReducedMotion(),
    });
    motion.setClipRoles(roles);
    this.request = request;
    this.motion = motion;
    this.raise();

    const now = this.now();
    motion.enter(now, this.offsetFromOrigin(renderer, request));
    this.lastTime = now;
    this.startLoop();
  }

  /** Flies the mascot back to the info button and clears the stage when it arrives. */
  async hide(): Promise<void> {
    if (!this.motion || !this.request) return;
    const renderer = this.ready ?? (await this.ensureRenderer());
    if (!renderer || !this.motion || !this.request) return;
    this.motion.leave(this.now(), this.offsetFromOrigin(renderer, this.request));
  }

  /** A jump: used when the student moves to another step of the help. */
  hop(): void {
    this.motion?.hop(this.now());
  }

  /** A bigger celebration: used when the student reaches the last step. */
  cheer(): void {
    this.motion?.cheer(this.now());
  }

  /** Triggers a signature gesture or reacts on user interaction / click. */
  react(): void {
    if (!this.motion) return;
    this.motion.gesture(this.now());
    this.motion.hop(this.now());
  }

  /** Gentle nod while the student reads a text of `duration` seconds. */
  speak(duration: number): void {
    this.motion?.speak(this.now(), duration);
  }

  /**
   * Advances the stage to `time` (seconds) and draws one frame. Exposed so tests can drive the
   * loop without waiting on `requestAnimationFrame`.
   */
  advance(time: number): void {
    if (!this.motion || !this.request || !this.ready) return;
    const delta = Math.min(Math.max(time - this.lastTime, 0.001), 0.05);
    this.lastTime = time;

    const pose = this.motion.update(time);
    const requests = this.motion.takeClipRequests();
    const area = this.request.area() ?? this.lastArea;
    if (area) this.lastArea = area;

    if (!pose.visible || !area) {
      this.ready.clear();
    } else {
      this.ready.draw(pose, requests, area, time, delta);
    }

    if (this.motion.gone) {
      this.stopLoop();
      this.ready.clear();
      this.motion = null;
      this.request = null;
      this.lastArea = null;
      this.lower();
    }
  }

  private startLoop(): void {
    if (this.frame) return;
    const step = (): void => {
      this.frame = 0;
      this.advance(this.now());
      if (this.motion) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private stopLoop(): void {
    if (!this.frame) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private ensureRenderer(): Promise<MascotRenderer | null> {
    if (!this.renderer) {
      const canvas = this.ensureCanvas();
      this.renderer = this.createRenderer(canvas).catch((error: unknown) => {
        this.logger.warn(
          'HelpMascotStage: could not start the 3D renderer, showing no mascot',
          error,
        );
        this.renderer = null;
        return null;
      });
    }
    return this.renderer;
  }

  private ensureCanvas(): HTMLCanvasElement {
    if (this.canvas) return this.canvas;
    const canvas = this.document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    // Inline style: the canvas lives on `document.body`, outside any component view encapsulation.
    // The CDK opens the help pop as a native `popover` (browser top layer), which no z-index can
    // beat. So the canvas is a manual popover too: shown after the pop, it is drawn above it.
    // The reset (margin, border, background...) undoes the browser's default popover styles.
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;' +
      'margin:0;padding:0;border:0;background:transparent;overflow:visible;' +
      'pointer-events:none;z-index:99999';
    if (this.supportsPopover(canvas)) canvas.setAttribute('popover', 'manual');
    canvas.hidden = true;
    this.document.body.appendChild(canvas);
    this.canvas = canvas;
    return canvas;
  }

  /** Shows the canvas on top of everything, including the pop already open in the top layer. */
  private raise(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    canvas.hidden = false;
    if (!this.supportsPopover(canvas)) {
      if (this.document.body.lastElementChild !== canvas) this.document.body.appendChild(canvas);
      return;
    }
    // Re-entering the top layer puts it last, i.e. above the popover opened before it.
    if (canvas.matches(':popover-open')) canvas.hidePopover();
    canvas.showPopover();
  }

  private lower(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    if (this.supportsPopover(canvas) && canvas.matches(':popover-open')) canvas.hidePopover();
    canvas.hidden = true;
  }

  private supportsPopover(canvas: HTMLCanvasElement): boolean {
    return typeof canvas.showPopover === 'function' && typeof canvas.hidePopover === 'function';
  }

  /** Vector from the center of the mascot's spot to the info button, in scene units. */
  private offsetFromOrigin(renderer: MascotRenderer, request: StageRequest): Offset {
    const area = request.area() ?? this.lastArea;
    const origin = request.origin();
    if (!area || !origin) return { x: 0, y: 0 };
    const units = renderer.unitsPerPixel(area.height);
    const areaX = area.left + area.width / 2;
    const areaY = area.top + area.height / 2;
    const originX = origin.left + origin.width / 2;
    const originY = origin.top + origin.height / 2;
    return {
      x: (originX - areaX) * units,
      y: (areaY - originY) * units, // screen y grows downwards; scene y grows upwards
    };
  }

  private prefersReducedMotion(): boolean {
    const view = this.document.defaultView;
    if (!view || typeof view.matchMedia !== 'function') return false;
    return view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
