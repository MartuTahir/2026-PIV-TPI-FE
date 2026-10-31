import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  type GenericAchievementBadge,
  GenericBadgeShowcase,
  GenericButton,
  GenericModal,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** Accessible badge-award celebration shared by the live event and the badges page fallback. */
@Component({
  selector: 'app-badge-celebration',
  imports: [GenericBadgeShowcase, GenericButton, GenericModal, TPipe],
  templateUrl: './badge-celebration.component.html',
  styleUrl: './badge-celebration.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeCelebrationComponent {
  readonly open = input(false);
  readonly badges = input<GenericAchievementBadge[]>([]);
  readonly openChange = output<boolean>();
  readonly viewBadges = output<void>();

  /** Decorative pieces are hidden from assistive technology and reduced-motion users. */
  protected readonly confetti = Array.from({ length: 18 }, (_, index) => index);
}
