import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ArcadeActorComponent } from './arcade-actor.component';

const ART = 'assets/theoretical-challenges/arcade/pirate-island/event';
const DURATION = 3900;
const progress = (time: number, start: number, end: number): number => {
  const value = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return value * value * (3 - 2 * value);
};

@Component({
  selector: 'app-arcade-pirate-finale',
  imports: [ArcadeActorComponent],
  templateUrl: './arcade-pirate-finale.component.html',
  styleUrl: './arcade-pirate-finale.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class ArcadePirateFinaleComponent {
  readonly active = input(false);
  readonly submitted = input(false);
  readonly sceneWidth = input(640);
  readonly sceneHeight = input(360);
  readonly anchorScreenX = input(220);
  readonly petOffset = input(0);
  readonly petSize = input(80);
  readonly ground = input(0);
  readonly sprite = input.required<Record<string, string>>();
  readonly finished = output<void>();
  readonly art = ART;
  readonly elapsed = signal(0);
  readonly chestSize = computed(() => this.sceneHeight() * 0.2);
  readonly boatWidth = computed(() =>
    Math.min(this.sceneHeight() * 0.43, this.sceneWidth() * 0.55),
  );
  readonly boatHeight = computed(() => (this.boatWidth() * 120) / 196);
  readonly boarding = computed(() => progress(this.elapsed(), 1600, 2350));
  readonly boatX = computed(() => {
    const start = this.sceneWidth() - this.anchorScreenX() + this.boatWidth();
    const stop = this.boatWidth() * 0.15;
    const end = -this.anchorScreenX() - this.boatWidth() * 1.2;
    return (
      start +
      (stop - start) * progress(this.elapsed(), 700, 1550) +
      (end - stop) * progress(this.elapsed(), 2450, 3750)
    );
  });
  readonly boatY = computed(() => -this.boatHeight() * 0.22 + Math.sin(this.elapsed() / 190) * 2);
  readonly petX = computed(
    () =>
      this.petOffset() +
      (this.boatX() + this.boatWidth() * 0.45 - this.petOffset()) * this.boarding(),
  );
  readonly petY = computed(() => (this.boatY() + this.boatHeight() * 0.32) * this.boarding());
  readonly boatFrame = computed(() => (Math.floor(this.elapsed() / 180) % 4) + 1);
  private animation: number | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
    effect(() => {
      const active = this.active();
      untracked(() => {
        this.stop();
        if (!active) return;
        this.elapsed.set(0);
        let last = performance.now();
        const step = (now: number): void => {
          this.elapsed.update(time =>
            Math.min(DURATION, time + Math.min(50, Math.max(0, now - last))),
          );
          last = now;
          if (this.elapsed() >= DURATION) {
            this.animation = null;
            this.finished.emit();
          } else this.animation = requestAnimationFrame(step);
        };
        this.animation = requestAnimationFrame(step);
      });
    });
  }
  private stop(): void {
    if (this.animation !== null) cancelAnimationFrame(this.animation);
    this.animation = null;
  }
}
