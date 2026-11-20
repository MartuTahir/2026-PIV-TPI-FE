import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { splitMalasBuenas } from '../../truco-scoreboard.logic';

/**
 * Classic Argentine Truco matchstick scoreboard ("anotador").
 *
 * Displays two columns — "Nosotros" (viewer's team) and "Ellos" (opponents) — with points drawn
 * as 5-matchstick squares (4 sides + diagonal), an optional "Malas / Buenas" divider at 15 for
 * 30-point matches, subtle draw-in animation for new sticks, and numeric totals for screen readers.
 */
@Component({
  selector: 'app-truco-scoreboard',
  imports: [GenericBadge, GenericCard, GenericTitle, TPipe],
  templateUrl: './truco-scoreboard.component.html',
  styleUrl: './truco-scoreboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrucoScoreboardComponent {
  private readonly i18n = inject(I18nPort);

  readonly usScore = input.required<number>();
  readonly themScore = input.required<number>();
  readonly targetPoints = input(30);
  readonly usLabel = input<string | null>(null);
  readonly themLabel = input<string | null>(null);

  protected readonly resolvedUsLabel = computed(() => {
    this.i18n.lang();
    return this.usLabel() ?? this.i18n.t('casino.truco.scoreboard.us');
  });

  protected readonly resolvedThemLabel = computed(() => {
    this.i18n.lang();
    return this.themLabel() ?? this.i18n.t('casino.truco.scoreboard.them');
  });

  protected readonly usSections = computed(() =>
    splitMalasBuenas(this.usScore(), this.targetPoints()),
  );

  protected readonly themSections = computed(() =>
    splitMalasBuenas(this.themScore(), this.targetPoints()),
  );

  protected readonly hasMalasBuenas = computed(() => this.targetPoints() === 30);

  protected readonly srSummary = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.truco.scoreboard.srSummary', {
      usLabel: this.resolvedUsLabel(),
      us: this.usSections().total,
      themLabel: this.resolvedThemLabel(),
      them: this.themSections().total,
      target: this.targetPoints(),
    });
  });
}
