import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { LoggerService } from '../../logger/logger.service';

/**
 * Language switcher shown in the navbar `[account]` slot.
 *
 * Placeholder: it only tracks the selection locally. It is wired to the i18n
 * layer once the translation port exists.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [GenericSelect],
  template: `
    <div class="language-switcher" role="group" aria-label="Idioma">
      <generic-select [options]="options" [value]="selected()" (valueChange)="onChange($event)" />
    </div>
  `,
  styles: [
    `
      .language-switcher {
        width: 5.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcherComponent {
  private readonly logger = inject(LoggerService);

  /** Languages offered by the switcher. */
  readonly options: GenericSelectOption[] = [
    { value: 'es', label: 'ES' },
    { value: 'en', label: 'EN' },
  ];

  /** Currently selected language code (placeholder state). */
  readonly selected = signal<string>('es');

  protected onChange(value: string): void {
    this.selected.set(value);
    this.logger.debug('Language selected (placeholder, not applied yet)', { value });
  }
}
