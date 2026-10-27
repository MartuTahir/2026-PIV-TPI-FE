import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericBadge, GenericCheckbox } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { TechnologyKind, TechnologyOption } from '../../data-access/technology-selection.models';

/** One tick or untick of a technology. */
export interface TechnologyToggle {
  readonly id: string;
  readonly checked: boolean;
}

/** Kit tone that paints each capability: frontend blue, backend red, dual violet, query neutral. */
const KIND_TONE = {
  frontend: 'primary',
  backend: 'danger',
  dual: 'secondary',
  neutral: 'neutral',
  persistence: 'neutral',
} as const satisfies Record<TechnologyKind, string>;

/**
 * Multiselect of the catalog technologies: a labelled group of checkboxes. The colour of each entry
 * is only a reinforcement, since its capability is always written next to it; an entry that cannot be
 * ticked stays visible, disabled, with the reason the catalog published. It owns no state: the
 * container holds the pick and the backend's answer.
 */
@Component({
  selector: 'app-technology-selector',
  imports: [GenericBadge, GenericCheckbox, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="selector" [disabled]="disabled()" [attr.aria-describedby]="hintId">
      <legend class="legend">{{ 'technologySelector.legend' | t }}</legend>
      <p class="hint" [id]="hintId">{{ 'technologySelector.hint' | t }}</p>
      <ul class="options">
        @for (option of options(); track option.id) {
          <li class="option" [attr.data-kind]="option.kind">
            <generic-checkbox
              [label]="option.name"
              [description]="reasonText(option)"
              [checked]="selection().includes(option.id)"
              [disabled]="isBlocked(option)"
              (checkedChange)="toggled.emit({ id: option.id, checked: $event })"
            />
            <generic-badge [tone]="tone(option.kind)" appearance="soft" size="sm">
              {{ 'technologySelector.kind.' + option.kind | t }}
            </generic-badge>
          </li>
        }
      </ul>
    </fieldset>
  `,
  styles: `
    .selector {
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }
    .legend {
      padding: 0;
      font-weight: 600;
      color: var(--tpi-text);
    }
    .hint {
      margin: 0.25rem 0 0.5rem;
      color: var(--tpi-text-secondary);
    }
    .options {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .option {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-inline-start-width: 0.375rem;
      border-radius: 0.5rem;
      background: var(--tpi-surface);
      overflow-wrap: anywhere;
    }
    .option[data-kind='frontend'] {
      border-inline-start-color: var(--accent-primary);
    }
    .option[data-kind='backend'] {
      border-inline-start-color: var(--accent-danger);
    }
    .option[data-kind='dual'] {
      border-inline-start-color: var(--accent-secondary);
    }
  `,
})
export class TechnologySelectorComponent {
  readonly options = input.required<readonly TechnologyOption[]>();
  /** Ids ticked right now. */
  readonly selection = input<readonly string[]>([]);
  /**
   * Why an entry cannot be ticked, by id: absent or null when it can, an empty string when the
   * catalog gave no reason.
   */
  readonly reasons = input<Readonly<Record<string, string | null>>>({});
  readonly disabled = input(false);
  readonly toggled = output<TechnologyToggle>();

  private readonly i18n = inject(I18nPort);
  protected readonly hintId = 'technology-selector-hint';

  protected tone(kind: TechnologyKind): (typeof KIND_TONE)[TechnologyKind] {
    return KIND_TONE[kind];
  }

  /** A ticked entry can always be unticked, so an answer that turns it unavailable never traps the pick. */
  protected isBlocked(option: TechnologyOption): boolean {
    return this.reasons()[option.id] != null && !this.selection().includes(option.id);
  }

  protected reasonText(option: TechnologyOption): string {
    const reason = this.reasons()[option.id];
    if (reason == null) return '';
    this.i18n.lang();
    return reason
      ? this.i18n.t('technologySelector.unavailableWithReason', { reason })
      : this.i18n.t('technologySelector.notOffered');
  }
}
