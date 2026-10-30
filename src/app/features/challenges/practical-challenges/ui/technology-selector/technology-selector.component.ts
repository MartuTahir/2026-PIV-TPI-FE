import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericCheckbox,
  GenericRadioGroup,
  GenericRadioOption,
} from '@2026-p4-fe/ui';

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
  imports: [GenericBadge, GenericCheckbox, GenericRadioGroup, NgTemplateOutlet, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (single()) {
      <div class="selector">
        <p class="hint" [id]="hintId">{{ 'technologySelector.singleHint' | t }}</p>
        <generic-radio-group
          name="technology"
          [label]="'technologySelector.legend' | t"
          [options]="radioOptions()"
          [value]="selection()[0]"
          (valueChange)="pick($event)"
        />
      </div>
    } @else {
      <ng-container [ngTemplateOutlet]="multiple" />
    }
    <ng-template #multiple>
      <fieldset class="selector" [disabled]="disabled()" [attr.aria-describedby]="hintId">
        <legend class="legend">{{ 'technologySelector.legend' | t }}</legend>
        <p class="hint" [id]="hintId">{{ 'technologySelector.hint' | t }}</p>
        <ul class="options" [attr.aria-label]="'technologySelector.group.languages' | t">
          @for (option of languageOptions(); track option.id) {
            <ng-container
              [ngTemplateOutlet]="entry"
              [ngTemplateOutletContext]="{ $implicit: option }"
            />
          }
        </ul>
        @if (queryOptions().length) {
          <section class="query-group" [attr.aria-labelledby]="queryTitleId">
            <h3 class="group-title" [id]="queryTitleId">
              {{ 'technologySelector.group.query' | t }}
            </h3>
            <p class="group-hint">{{ 'technologySelector.group.queryHint' | t }}</p>
            <ul class="options" [attr.aria-labelledby]="queryTitleId">
              @for (option of queryOptions(); track option.id) {
                <ng-container
                  [ngTemplateOutlet]="entry"
                  [ngTemplateOutletContext]="{ $implicit: option }"
                />
              }
            </ul>
          </section>
        }
      </fieldset>
    </ng-template>
    <ng-template #entry let-option>
      <li
        class="option"
        [class.with-reason]="reasonText(option) !== ''"
        [attr.data-kind]="option.kind"
      >
        <generic-checkbox
          class="box"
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
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .selector {
      display: grid;
      gap: var(--space-2);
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
    .hint,
    .group-hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .options {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .query-group {
      display: grid;
      gap: var(--space-2);
      padding-block-start: var(--space-2);
      border-block-start: 1px solid var(--tpi-border);
    }
    .group-title {
      margin: 0;
      font-size: inherit;
      font-weight: 600;
      color: var(--tpi-text);
    }
    .option {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-1) var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--tpi-border);
      border-inline-start-width: 0.375rem;
      border-radius: 0.5rem;
      background: var(--tpi-surface);
      overflow-wrap: anywhere;
    }
    .box {
      flex: 1 1 auto;
      min-width: 0;
    }
    /* An entry with the catalog's reason takes two columns when there is room, so the sentence stays short. */
    @container (min-width: 26rem) {
      .with-reason {
        grid-column: span 2;
      }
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
  /** One technology at most: the entries become a radio group and picking one replaces the pick. */
  readonly single = input(false);
  readonly toggled = output<TechnologyToggle>();

  private readonly i18n = inject(I18nPort);
  protected readonly hintId = 'technology-selector-hint';
  protected readonly queryTitleId = 'technology-selector-query';

  /** Languages and frameworks: what the challenge is written in. */
  protected readonly languageOptions = computed(() =>
    this.options().filter(option => !isQueryKind(option.kind)),
  );
  /** SQL (a standalone query challenge) and application persistence, kept apart from the languages. */
  protected readonly queryOptions = computed(() =>
    this.options().filter(option => isQueryKind(option.kind)),
  );

  /** The entries as radios, languages first; the capability and any reason go in the description. */
  protected readonly radioOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return [...this.languageOptions(), ...this.queryOptions()].map(option => ({
      value: option.id,
      label: option.name,
      description: [this.i18n.t('technologySelector.kind.' + option.kind), this.reasonText(option)]
        .filter(text => text !== '')
        .join(' · '),
      disabled: this.disabled() || this.isBlocked(option),
    }));
  });

  protected pick(id: string | undefined): void {
    if (id) this.toggled.emit({ id, checked: true });
  }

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

function isQueryKind(kind: TechnologyKind): boolean {
  return kind === 'neutral' || kind === 'persistence';
}
