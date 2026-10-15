import { DOCUMENT } from '@angular/common';
import { Injectable, InjectionToken, inject } from '@angular/core';

import { LoggerService } from '../../../logger/logger.service';
import { petSpec } from './help-mascot.catalog';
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
  /** Value of the avatar's `pet` field. */
  readonly kind: string;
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

    const spec = petSpec(request.kind);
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

  hop(): void {
    this.motion?.hop(this.now());
  }

  cheer(): void {
    this.motion?.cheer(this.now());
  }

  /** The mascot "talks" for `seconds` (about as long as it takes to read the step). */
  speak(seconds: number): void {
    this.motion?.speak(this.now(), seconds);
  }

  /** Flies the mascot back to the info button and removes it from the stage. */
  async hide(): Promise<void> {
    const motion = this.motion;
    const request = this.request;
    if (!motion || !request) {
      this.session++;
      return;
    }
    const renderer = await this.ensureRenderer();
    const to = renderer ? this.offsetFromOrigin(renderer, request) : { x: 0, y: 0 };
    motion.leave(this.now(), to);
  }

  /**
   * Draws one frame at `time` (seconds). The animation loop calls it; tests call it directly.
   */
  advance(time: number): void {
    const motion = this.motion;
    const request = this.request;
    if (!motion || !request) return;
    const delta = Math.min(Math.max(time - this.lastTime, 0), 0.05);
    this.lastTime = time;

    const pose = motion.update(time);
    const requests = motion.takeClipRequests();
    const area = request.area() ?? this.lastArea;
    if (area) this.lastArea = area;

    if (area) this.ready?.draw(pose, requests, area, time, delta);
    else this.ready?.clear();

    if (motion.gone) {
      this.stopLoop();
      this.motion = null;
      this.request = null;
      this.lastArea = null;
      this.ready?.clear();
      this.lower();
    }
  }

  private ensureRenderer(): Promise<MascotRenderer | null> {
    this.renderer ??= this.createRenderer(this.canvasElement()).catch((error: unknown) => {
      // WebGL not available, or the three.js chunk failed to load: no mascot, no error page.
      this.logger.warn('Help mascot: the renderer could not start', error);
      this.renderer = null;
      return null;
    });
    return this.renderer;
  }

  private canvasElement(): HTMLCanvasElement {
    if (!this.canvas) {
      const canvas = this.document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      // The overlays of the library are drawn in the browser top layer, which no z-index can
      // beat. The stage lives there too (shown after them) so the mascot is in front of the pop.
      if (this.usesTopLayer(canvas)) canvas.popover = 'manual';
      else canvas.hidden = true;
      // Layout only: it covers the screen and lets every click through. The rest resets the
      // default look of a popover element (frame, padding, background).
      Object.assign(canvas.style, {
        position: 'fixed',
        inset: '0',
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: '0',
        padding: '0',
        border: '0',
        background: 'transparent',
        overflow: 'visible',
        pointerEvents: 'none',
        zIndex: '1100',
      });
      this.document.body.appendChild(canvas);
      this.canvas = canvas;
    }
    return this.canvas;
  }

  /** Puts the canvas on top of everything, including the pop that was opened just before. */
  private raise(): void {
    const canvas = this.canvasElement();
    if (!this.usesTopLayer(canvas)) {
      canvas.hidden = false;
      return;
    }
    // Showing it again moves it to the top of the top layer, above the newest overlay.
    try {
      canvas.hidePopover();
    } catch {
      /* it was not open */
    }
    try {
      canvas.showPopover();
    } catch {
      canvas.hidden = false;
    }
  }

  private lower(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    if (!this.usesTopLayer(canvas)) {
      canvas.hidden = true;
      return;
    }
    try {
      canvas.hidePopover();
    } catch {
      /* it was not open */
    }
  }

  private usesTopLayer(canvas: HTMLCanvasElement): boolean {
    return 'popover' in canvas && typeof canvas.showPopover === 'function';
  }

  /** From the mascot's spot to the info button, in scene units (y grows upwards). */
  private offsetFromOrigin(renderer: MascotRenderer, request: StageRequest): Offset {
    const area = request.area() ?? this.lastArea;
    const origin = request.origin();
    if (!area || !origin) return { x: 0, y: 0 };
    const units = renderer.unitsPerPixel(area.height);
    const dx = origin.left + origin.width / 2 - (area.left + area.width / 2);
    const dy = origin.top + origin.height / 2 - (area.top + area.height / 2);
    return { x: dx * units, y: -dy * units };
  }

  private prefersReducedMotion(): boolean {
    const view = this.document.defaultView;
    return !!view?.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private startLoop(): void {
    const view = this.document.defaultView;
    if (!view || this.frame) return;
    const tick = (): void => {
      this.advance(this.now());
      this.frame = this.motion ? view.requestAnimationFrame(tick) : 0;
    };
    this.frame = view.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.frame) this.document.defaultView?.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
