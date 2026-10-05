import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe, isSupportedLang } from '../../i18n';

/** Language switcher shown in the navbar `[account]` slot. */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [GenericSelect, TPipe],
  template: `
    <div class="language-switcher" role="group" [attr.aria-label]="'navbar.language' | t">
      <generic-select
        [options]="options()"
        [value]="i18n.lang()"
        (valueChange)="onChange($event)"
      />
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
  protected readonly i18n = inject(I18nPort);

  /** One option per available language, labelled with its uppercase code. */
  readonly options = computed<GenericSelectOption[]>(() =>
    this.i18n.availableLangs.map(lang => ({ value: lang, label: lang.toUpperCase() })),
  );

  protected onChange(value: string): void {
    if (isSupportedLang(value)) {
      void this.i18n.setLang(value);
    }
  }
}
