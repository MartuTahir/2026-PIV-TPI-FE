import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericDrawer, GenericOptionCard, GenericOptionCards } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

/** What the admin can create from the alerts page. */
export type NewAlertItemKind = 'alert' | 'threshold';

/** Prefix of the texts of this drawer. */
const KEYS = 'admin.alerts.newItem';

/**
 * First step of every "New" flow of the alerts page: a drawer to pick what to create, a manual
 * alert or a threshold. Picking a card opens its form at once: this drawer only asks, and the page
 * opens the matching form drawer on `chosen`.
 */
@Component({
  selector: 'app-new-alert-item-drawer',
  standalone: true,
  imports: [OverlayFocusDirective, GenericDrawer, GenericOptionCards, TPipe],
  templateUrl: './new-item-drawer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewAlertItemDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the drawer is on screen. */
  readonly open = input(false);

  /** The admin picked what to create. */
  readonly chosen = output<NewAlertItemKind>();

  /** The admin dismissed the drawer without choosing. */
  readonly closed = output<void>();

  protected readonly options = computed<GenericOptionCard[]>(() => {
    // t() does not read the language signal: reading it here re-labels the cards on a switch.
    this.i18n.lang();
    return [
      {
        value: 'alert',
        icon: 'bell',
        title: this.i18n.t(`${KEYS}.alert.title`),
        description: this.i18n.t(`${KEYS}.alert.description`),
      },
      {
        value: 'threshold',
        icon: 'sliders',
        title: this.i18n.t(`${KEYS}.threshold.title`),
        description: this.i18n.t(`${KEYS}.threshold.description`),
      },
    ];
  });

  /** Picking a card is the whole decision: it opens the form right away, with no extra step. */
  choose(value: string | undefined): void {
    if (value === 'alert' || value === 'threshold') {
      this.chosen.emit(value);
    }
  }

  close(): void {
    this.closed.emit();
  }
}
