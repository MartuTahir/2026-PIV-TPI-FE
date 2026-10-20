import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import {
  isPlaceholderPersonName,
  joinedPersonName,
  unresolvedPersonLabel,
} from '../../data-access/person-name';

/**
 * Shows a person's name. When the text handed in is missing or built from an id,
 * it reads the public profile. While that loads, and if it fails, the text already
 * there stays on screen, so a failed lookup never leaves the name empty.
 */
@Component({
  selector: 'app-resolved-person-name',
  standalone: true,
  template: `
    <span>{{ label() }}</span>
  `,
  styles: `
    :host {
      display: inline;
      min-width: 0;
      font-weight: 700;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResolvedPersonNameComponent {
  private readonly profiles = inject(MiniProfileService);
  private readonly neutral = inject(I18nPort).translate('chat.panel.unknownPerson');

  readonly userId = input.required<string>();
  readonly fallback = input('');

  protected readonly label = signal('');

  constructor() {
    effect(onCleanup => {
      const given = this.fallback().trim();
      if (!isPlaceholderPersonName(given)) {
        this.label.set(given);
        return;
      }
      this.label.set(unresolvedPersonLabel(given, this.neutral()));
      const request = this.profiles.get(this.userId()).subscribe({
        next: card => {
          const name = joinedPersonName(card.firstNames, card.lastNames);
          if (name) this.label.set(name);
        },
        error: () => undefined,
      });
      onCleanup(() => request.unsubscribe());
    });
  }
}
