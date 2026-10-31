import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';

import {
  type GenericAchievementBadge,
  GenericButton,
  GenericIcon,
  GenericInsigniaIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * The game-style «achievement unlocked» panel of the 3D roadmap: one badge on a neon stage, or
 * several in a carousel. It is its own dialog (the kit's modal cannot be framed like this), so it
 * keeps focus inside and closes with Escape and on the backdrop.
 */
@Component({
  selector: 'app-badge-neon-panel',
  imports: [CdkTrapFocus, GenericButton, GenericIcon, GenericInsigniaIcon, TPipe],
  templateUrl: './badge-neon-panel.component.html',
  styleUrl: './badge-neon-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeNeonPanelComponent {
  readonly open = input(false);
  readonly badges = input<GenericAchievementBadge[]>([]);
  readonly closed = output<void>();
  readonly viewBadges = output<void>();

  /** Decorative sparks are hidden from assistive technology and reduced-motion users. */
  protected readonly sparks = Array.from({ length: 14 }, (_, index) => index);

  protected readonly position = signal(0);
  protected readonly hasMany = computed(() => this.badges().length > 1);
  protected readonly current = computed<GenericAchievementBadge | undefined>(() => {
    const list = this.badges();
    return list[Math.min(this.position(), list.length - 1)];
  });

  constructor() {
    // Every time the celebration opens or its badges change, it starts from the first one.
    effect(() => {
      this.open();
      this.badges();
      untracked(() => this.position.set(0));
    });
  }

  protected close(): void {
    this.closed.emit();
  }

  /** A click on the dim area closes it; a click inside the panel does not. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  protected go(step: number): void {
    const total = this.badges().length;
    if (total < 2) return;
    this.position.update(value => (value + step + total) % total);
  }
}
