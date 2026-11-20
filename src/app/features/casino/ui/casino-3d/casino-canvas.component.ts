import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { CasinoStage, isWebGlAvailable } from './casino-stage';
import type { CasinoStageOptions } from './casino-stage';

/**
 * Presentational WebGL host for all 3D casino tables (Roulette, Blackjack, Truco).
 *
 * Keeps the `<canvas>` decorative (`aria-hidden="true"`) while the parent game component
 * exposes full state, controls, and `aria-live` announcements in DOM. Creates a
 * {@link CasinoStage} after the first render, emits `ready(stage)` on success or
 * `unavailable()` when WebGL is missing / lost so the parent can mount its 2D fallback,
 * and frees the renderer cleanly on destroy.
 */
@Component({
  selector: 'app-casino-canvas',
  templateUrl: './casino-canvas.component.html',
  styleUrl: './casino-canvas.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoCanvasComponent {
  /** Optional stage overrides (camera pose, fov, idle motion). */
  readonly stageOptions = input<Omit<CasinoStageOptions, 'host' | 'onContextLost'>>({});

  /** Emits the initialized {@link CasinoStage} once WebGL is ready. */
  readonly ready = output<CasinoStage>();

  /** Emits when WebGL is unavailable or its context is lost (parent shows 2D fallback). */
  readonly unavailable = output<void>();

  /** Tracks whether the canvas has fallen back to unavailable state. */
  protected readonly isUnavailable = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private stage: CasinoStage | null = null;
  private emittedUnavailable = false;

  constructor() {
    afterNextRender(() => this.initializeStage());
  }

  private initializeStage(): void {
    if (this.stage || this.emittedUnavailable) return;

    if (!isWebGlAvailable()) {
      this.reportUnavailable();
      return;
    }

    const canvas = this.canvasRef().nativeElement;
    try {
      const stage = new CasinoStage(canvas, {
        ...this.stageOptions(),
        host: this.host.nativeElement,
        onContextLost: (): void => this.reportUnavailable(),
      });
      this.stage = stage;
      this.destroyRef.onDestroy(() => {
        stage.dispose();
        this.stage = null;
      });
      this.ready.emit(stage);
    } catch {
      this.reportUnavailable();
    }
  }

  private reportUnavailable(): void {
    if (this.emittedUnavailable) return;
    this.emittedUnavailable = true;
    this.isUnavailable.set(true);
    this.unavailable.emit();
  }
}
