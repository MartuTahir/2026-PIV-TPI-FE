import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import { GenericCheckbox } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { Term } from '../../data-access/privacy.models';

/**
 * Picks which data an erasure, objection or restriction reaches. No selection means "everything":
 * the request then carries no scope. Access never uses it: it always covers the whole record.
 */
@Component({
  selector: 'app-scope-picker',
  standalone: true,
  imports: [GenericCheckbox, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="scope">
      <legend>{{ 'privacy.scope.title' | t }}</legend>
      <p class="hint">{{ 'privacy.scope.hint' | t }}</p>
      @for (option of options(); track option.key) {
        <generic-checkbox
          [label]="option.label"
          [checked]="selected().includes(option.key)"
          (checkedChange)="toggle(option.key, $event)"
        />
      }
    </fieldset>
  `,
  styles: `
    .scope {
      display: grid;
      gap: var(--space-2, 0.5rem);
      border: 0;
      margin: 0;
      padding: 0;
    }
    legend {
      font-weight: 600;
      padding: 0;
    }
    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
  `,
})
export class ScopePickerComponent {
  private readonly i18n = inject(I18nPort);

  readonly terms = input<readonly Term[] | undefined>();
  readonly selected = model<readonly string[]>([]);

  protected readonly options = computed(() => {
    this.i18n.lang();
    return (this.terms() ?? []).map(term => ({
      key: term.dataKey,
      label: this.i18n.t(`privacy.dataKeys.${term.dataKey}`),
    }));
  });

  protected toggle(key: string, checked: boolean): void {
    const current = this.selected();
    this.selected.set(checked ? [...current, key] : current.filter(item => item !== key));
  }
}
