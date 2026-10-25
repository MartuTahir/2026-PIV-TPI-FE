import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

const LEVELS: readonly DifficultyValue[] = ['BASIC', 'MEDIUM', 'ADVANCED'];
const LABEL_KEYS: Record<DifficultyValue, string> = {
  BASIC: 'challengeCreate.ui.difficultyCarousel.basic',
  MEDIUM: 'challengeCreate.ui.difficultyCarousel.medium',
  ADVANCED: 'challengeCreate.ui.difficultyCarousel.advanced',
};

@Component({
  selector: 'app-difficulty-carousel',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './difficulty-carousel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DifficultyCarouselComponent {
  private pointerX: number | null = null;
  private dragged = false;
  private lastWheel = 0;
  readonly options = input<readonly DifficultyOption[]>([]);
  readonly value = model<DifficultyValue>('MEDIUM');
  readonly disabled = input(false);
  readonly id = input('challenge-difficulty');
  readonly positions = computed(() => {
    const index = LEVELS.indexOf(this.value());
    return LEVELS.map((value, i) => {
      let offset = (((i - index) % LEVELS.length) + LEVELS.length) % LEVELS.length;
      if (offset > LEVELS.length / 2) offset -= LEVELS.length;
      return { value, offset, labelKey: LABEL_KEYS[value] };
    });
  });

  protected move(direction: -1 | 1): void {
    if (this.disabled()) return;
    const current = LEVELS.indexOf(this.value());
    this.value.set(LEVELS[(current + direction + LEVELS.length) % LEVELS.length]);
  }

  protected select(value: DifficultyValue): void {
    if (!this.disabled() && !this.dragged) this.value.set(value);
  }

  protected pointerDown(event: PointerEvent): void {
    if (this.disabled() || (event.target as HTMLElement).closest('.dc-arrow')) return;
    this.pointerX = event.clientX;
    this.dragged = false;
  }

  protected pointerMove(event: PointerEvent): void {
    if (this.pointerX === null || this.disabled()) return;
    const distance = event.clientX - this.pointerX;
    if (Math.abs(distance) > 46) {
      this.move(distance < 0 ? 1 : -1);
      this.pointerX = event.clientX;
      this.dragged = true;
    }
  }

  protected pointerUp(): void {
    this.pointerX = null;
    setTimeout(() => {
      this.dragged = false;
    });
  }

  protected keydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.move(-1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.move(1);
    }
    if (event.key === 'Home') {
      event.preventDefault();
      this.value.set(LEVELS[0]);
    }
    if (event.key === 'End') {
      event.preventDefault();
      this.value.set(LEVELS[LEVELS.length - 1]);
    }
  }

  protected abs(value: number): number {
    return Math.abs(value);
  }
  protected max(a: number, b: number): number {
    return Math.max(a, b);
  }
  protected transform(offset: number): string {
    return `translate(calc(-50% + ${offset * 96}px),-50%) scale(${offset === 0 ? 1 : this.max(0.75, 1 - this.abs(offset) * 0.1)})`;
  }

  protected wheel(event: WheelEvent): void {
    if (this.disabled()) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    event.preventDefault();
    const now = Date.now();
    if (Math.abs(delta) >= 4 && now - this.lastWheel >= 180) {
      this.lastWheel = now;
      this.move(delta > 0 ? 1 : -1);
    }
  }
}

export type DifficultyValue = 'BASIC' | 'MEDIUM' | 'ADVANCED';
export interface DifficultyOption {
  readonly value: DifficultyValue;
  readonly label: string;
}
