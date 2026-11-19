import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChildren,
} from '@angular/core';

import {
  GenericIcon,
  GenericSelect,
  type GenericIconName,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { StackBlockCode } from '../../data-access/selection-compatibility';
import { WebStackOption } from '../../data-access/technology-selection.models';

/**
 * Value of the card that clears the choice. The backend never publishes a stack id shaped like
 * this, so it cannot collide with one; {@link WebStackSelectorComponent.pick} turns it back into
 * null.
 */
export const NO_STACK_VALUE = '__no_stack__';

/** Glyph of the card that clears the choice: it names no stack of its own. */
const NO_STACK_GLYPH: GenericIconName = 'minus';

/** Glyph of a stack whose framework is missing or one the screen draws no brand mark for. */
const DEFAULT_STACK_GLYPH: GenericIconName = 'terminal';

/**
 * Brand mark of each framework family, so the two stacks the platform offers are told apart at a
 * glance. The kit card only takes a `GenericIconName`, and its glyph set carries no brand marks, so
 * the marks are drawn as images next to the card title.
 */
const FRAMEWORK_BRANDS: Readonly<Record<string, string>> = {
  spring_boot: 'assets/icons/spring.svg',
  aspnet_core: 'assets/icons/dotnet.svg',
};

/** Copy of each framework the screen names, by its wire code. */
const FRAMEWORK_KEYS: Readonly<Record<string, string>> = {
  spring_boot: 'webStackSelector.framework.springBoot',
  aspnet_core: 'webStackSelector.framework.aspNetCore',
};

/** Copy of a persistence the platform publishes no database for. */
const NO_PERSISTENCE_KEY = 'webStackSelector.persistence.none';

/** Copy of each persistence the screen names; `none` is a value the backend publishes, not a gap. */
const PERSISTENCE_KEYS: Readonly<Record<string, string>> = {
  none: NO_PERSISTENCE_KEY,
  jpa_h2: 'webStackSelector.persistence.jpaH2',
  efcore_sqlite: 'webStackSelector.persistence.efcoreSqlite',
};

/** Copy of a persistence the screen does not name yet: it never falls back to the wire code. */
const UNKNOWN_PERSISTENCE_KEY = 'webStackSelector.persistence.unspecified';

/** Keys that move the choice, and the option they move it to. */
const ARROW_STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/** One card of the group: a stack, or the card that clears the choice. */
interface WebStackCard {
  /** Value the radio carries; {@link NO_STACK_VALUE} for the card that clears the choice. */
  readonly value: string;
  readonly title: string;
  readonly description: string;
  /** Brand mark of the framework, or null when no mark names the stack. */
  readonly brand: string | null;
  /** Glyph drawn when there is no brand mark; both fill the same art slot, so rows line up. */
  readonly glyph: GenericIconName | null;
  readonly disabled: boolean;
  /** Why the platform does not offer the card; read under the description, never guessed. */
  readonly disabledReason: string | null;
}

/**
 * Wire code of a framework or a persistence, as the backend spells it: `spring-boot` and
 * `spring_boot` name the same stack, so the separators do not matter here.
 * @param value the value the stack publishes, or null when it publishes none
 * @returns the code to look up; empty when there is no value
 */
function codeOf(value: string | null): string {
  return (value ?? '').trim().toLowerCase().replaceAll('-', '_');
}

/** Distinguishes the ids of the selectors on one page; two of them would share ids and radios. */
let nextInstance = 0;

/**
 * Web stacks the platform offers for the backend of a practical challenge: one radio card per
 * stack, named after its framework, drawn with the brand mark of that framework, and with its
 * language and persistence in words, plus one card that clears the choice because the stack is
 * optional. The backend decides which ones are available; an unavailable stack keeps its place,
 * disabled, with the reason it gave.
 *
 * The radio group is rendered here instead of with the kit's `GenericOptionCards` because that
 * card only accepts a `GenericIconName`, so it cannot draw a framework's brand mark. The group
 * keeps the semantics of the kit card: a labelled `fieldset`, one native radio per card, the
 * same roving tab stop, arrow keys that skip the cards that cannot be picked, and the reason of a
 * disabled card read with `aria-describedby`.
 * Presentational: the host reads the catalog and keeps the choice.
 */
@Component({
  selector: 'app-web-stack-selector',
  imports: [GenericIcon, GenericSelect, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (layout() === 'select') {
      <!-- The wizard's one-line field: the kit select, with the brand mark of the chosen stack
           beside it at the control's height (the kit option takes no icon). -->
      <div class="pick">
        <span class="pick-title" aria-hidden="true">
          {{ 'webStackSelector.legend' | t }}
          <span class="pick-optional">{{ 'webStackSelector.optional' | t }}</span>
        </span>
        <div class="pick-row">
          <span class="pick-art" aria-hidden="true">
            @if (chosenCard(); as card) {
              @if (card.brand) {
                <img [src]="card.brand" alt="" width="20" height="20" />
              } @else if (card.glyph) {
                <generic-icon [name]="card.glyph" [size]="16" />
              }
            }
          </span>
          <generic-select
            class="pick-select"
            [label]="
              ('webStackSelector.legend' | t) + ' (' + ('webStackSelector.optional' | t) + ')'
            "
            [labelHidden]="true"
            [hint]="'webStackSelector.selectHint' | t"
            [options]="selectOptions()"
            [value]="selectedValue()"
            [disabled]="disabled()"
            (valueChange)="pickValue($event)"
          />
        </div>
      </div>
    } @else {
      <section class="stack" [class.sm]="compact()" [attr.aria-labelledby]="titleId">
        <h3 class="title" [id]="titleId">{{ 'webStackSelector.legend' | t }}</h3>
        <p class="hint">{{ 'webStackSelector.hint' | t }}</p>
        <fieldset class="cards">
          <legend class="tpi-sr-only">{{ 'webStackSelector.legend' | t }}</legend>
          @for (card of cards(); track card.value; let i = $index) {
            <label class="tpi-tpl-card card">
              <!-- ui-kit#355: GenericRadioOption has no brand icon nor per-option disabled reason yet. -->
              <input
                #radio
                type="radio"
                [name]="groupName"
                [value]="card.value"
                [checked]="card.value === selectedValue()"
                [attr.aria-disabled]="card.disabled ? 'true' : null"
                [attr.aria-describedby]="describedBy(card, i)"
                [tabindex]="card.value === tabStop() ? 0 : -1"
                (click)="guardClick($event, card)"
                (keydown)="onKeydown($event, card)"
                (change)="pick(card)"
              />
              <span class="art">
                @if (card.brand) {
                  <img
                    [src]="card.brand"
                    alt=""
                    aria-hidden="true"
                    [attr.width]="artSize()"
                    [attr.height]="artSize()"
                  />
                } @else if (card.glyph) {
                  <generic-icon [name]="card.glyph" [size]="glyphSize()" />
                }
              </span>
              <span class="name">{{ card.title }}</span>
              @if (card.description) {
                <span class="blurb" [id]="descriptionId(i)">{{ card.description }}</span>
              }
              @if (card.disabled && card.disabledReason) {
                <span class="reason" [id]="reasonId(i)">{{ card.disabledReason }}</span>
              }
            </label>
          }
        </fieldset>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-3);
    }
    .stack {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .title,
    .hint {
      margin: 0;
    }
    .title {
      color: var(--tpi-text);
      font-size: var(--fs-body);
      font-weight: 600;
    }
    .hint {
      color: var(--tpi-text-secondary);
    }
    .cards {
      display: grid;
      grid-auto-flow: column;
      grid-template-rows: repeat(3, auto);
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-2) var(--space-3);
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }
    /* One column of five becomes two columns — three on the left, two on the right — so the whole
       choice fits without scrolling. Below the breakpoint it falls back to a single column. */
    @media (max-width: 900px) {
      .cards {
        grid-auto-flow: row;
        grid-template-rows: none;
        grid-template-columns: minmax(0, 1fr);
      }
    }
    /* The kit card, laid out as one compact row: art, title and detail side by side. */
    .card {
      --offer: var(--tpi-primary);
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      column-gap: var(--space-3);
      min-height: 44px;
      padding: var(--space-2) var(--space-3);
      text-align: start;
    }
    .art {
      grid-column: 1;
      grid-row: 1 / span 3;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      color: var(--tpi-primary);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
    }
    /* Sized by the slot, so the row already has its height before the file is decoded. */
    .art img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .name {
      grid-column: 2;
      font-weight: 700;
    }
    .blurb,
    .reason {
      grid-column: 2;
      color: var(--tpi-text-secondary);
    }
    .reason {
      font-style: italic;
    }
    /* The compact rows the add-component dialog asks for: a 24px art slot, tight padding and a
       grid of two columns of rows whatever the viewport, so the whole block fits in the modal
       without an inner scrollbar. The dialog needs the small size even on a wide screen, which a
       viewport breakpoint cannot express. */
    .sm .cards {
      grid-auto-flow: row;
      grid-template-rows: none;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .sm .card {
      min-height: 40px;
      padding: var(--space-1) var(--space-2);
      column-gap: var(--space-2);
    }
    .sm .art {
      width: 24px;
      height: 24px;
    }
    /* The select layout: title with «opcional», then the mark and the control on one line. */
    .pick {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
    }
    .pick-title {
      color: var(--tpi-text);
      font-size: var(--fs-small);
      font-weight: 600;
    }
    .pick-optional {
      color: var(--tpi-text-secondary);
      font-weight: 400;
    }
    .pick-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: start;
      gap: var(--space-2);
    }
    /* As tall as the control, so the mark sits centred on it and the hint flows below. */
    .pick-art {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2.5rem;
      color: var(--tpi-primary);
    }
    .pick-art img {
      display: block;
      width: 20px;
      height: 20px;
      object-fit: contain;
    }
  `,
})
export class WebStackSelectorComponent {
  readonly stacks = input.required<readonly WebStackOption[]>();
  /** Id of the stack currently chosen, or null when none is. */
  readonly value = input<string | null>(null);
  readonly disabled = input(false);
  /** Card size: `md` is the wizard's card, `sm` the one-row card a narrow dialog needs. */
  readonly size = input<'md' | 'sm'>('md');
  /** `cards` is the radio group every screen uses; `select` the one-line field of the new challenge wizard. */
  readonly layout = input<'cards' | 'select'>('cards');
  /**
   * Why each stack contradicts the current pick (its technology is not picked, it carries no
   * database the project already chose). The card stays visible, disabled, with that reason: the
   * pick made first wins instead of being replaced silently.
   */
  readonly reasons = input<Readonly<Record<string, StackBlockCode | null>>>({});
  /** The chosen stack, or null when the author cleared it with the "no specific stack" card. */
  readonly chosen = output<string | null>();
  private readonly i18n = inject(I18nPort);
  private readonly radios = viewChildren('radio', { read: ElementRef });
  private readonly instance = nextInstance++;
  protected readonly titleId = `web-stack-title-${this.instance}`;
  protected readonly groupName = `web-stack-${this.instance}`;
  private readonly idBase = `web-stack-${this.instance}`;
  /** Whether the cards are drawn as compact rows. */
  protected readonly compact = computed(() => this.size() === 'sm');
  /** Art slot of the card: it shrinks with the card, so a compact row keeps its height. */
  protected readonly artSize = computed(() => (this.compact() ? 24 : 32));
  /** Glyph drawn inside the art slot, sized to that slot. */
  protected readonly glyphSize = computed(() => (this.compact() ? 16 : 20));
  /** Value the group renders as checked; the card that clears the choice stands for "none". */
  protected readonly selectedValue = computed(() => this.value() ?? NO_STACK_VALUE);

  protected readonly cards = computed((): WebStackCard[] => {
    this.i18n.lang();
    const compact = this.compact();
    return [
      {
        value: NO_STACK_VALUE,
        title: this.i18n.t('webStackSelector.noStack'),
        description: this.i18n.t('webStackSelector.noStackDescription'),
        brand: null,
        glyph: NO_STACK_GLYPH,
        disabled: this.disabled(),
        disabledReason: null,
      },
      ...this.stacks().map(stack => {
        const blocked = this.reasons()[stack.id] ?? null;
        return {
          value: stack.id,
          title: this.titleOf(stack),
          description: compact ? this.compactSummaryOf(stack) : this.summaryOf(stack),
          brand: this.brandOf(stack),
          glyph: this.brandOf(stack) ? null : DEFAULT_STACK_GLYPH,
          disabled: !stack.available || blocked != null || this.disabled(),
          disabledReason: !stack.available
            ? this.reasonOf(stack)
            : blocked != null
              ? this.compatibilityReasonOf(stack, blocked)
              : null,
        };
      }),
    ];
  });

  /** Value that owns the tab stop: the checked card, else the first one that can be picked. */
  protected readonly tabStop = computed(() => {
    const pickable = this.cards().filter(card => !card.disabled);
    const checked = pickable.find(card => card.value === this.selectedValue());
    return (checked ?? pickable[0])?.value;
  });

  /** The card of the chosen value, whose mark the select layout draws beside the control. */
  protected readonly chosenCard = computed(() =>
    this.cards().find(card => card.value === this.selectedValue()),
  );

  /** The cards as options: «framework · language · persistence», and the reason of a disabled one. */
  protected readonly selectOptions = computed<GenericSelectOption[]>(() =>
    this.cards().map(card => {
      const label =
        card.value === NO_STACK_VALUE ? card.title : `${card.title} · ${card.description}`;
      return {
        value: card.value,
        label: card.disabled && card.disabledReason ? `${label} (${card.disabledReason})` : label,
        disabled: card.disabled,
      };
    }),
  );

  /** The select's choice, read as the card it names. */
  protected pickValue(value: string): void {
    const card = this.cards().find(entry => entry.value === value);
    if (card) this.pick(card);
  }

  protected pick(card: WebStackCard): void {
    if (card.disabled) return;
    this.chosen.emit(card.value === NO_STACK_VALUE ? null : card.value);
  }

  /** Keeps an unavailable card from being checked by a click on it or on its radio. */
  protected guardClick(event: Event, card: WebStackCard): void {
    if (card.disabled) event.preventDefault();
  }

  /** Arrow keys move to the next card the author can pick, wrapping and skipping the others. */
  protected onKeydown(event: KeyboardEvent, card: WebStackCard): void {
    const step = ARROW_STEPS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const cards = this.cards();
    const total = cards.length;
    let index = cards.indexOf(card);
    if (index < 0 || total === 0) return;
    event.preventDefault();
    for (let visited = 0; visited < total; visited++) {
      index = (index + step + total) % total;
      const candidate = cards[index];
      if (!candidate || candidate.disabled) continue;
      this.pick(candidate);
      (this.radios()[index]?.nativeElement as HTMLInputElement | undefined)?.focus();
      return;
    }
  }

  protected descriptionId(index: number): string {
    return `${this.idBase}-${index}-description`;
  }

  protected reasonId(index: number): string {
    return `${this.idBase}-${index}-reason`;
  }

  /** Ids the card is read with: its detail, plus the reason when the platform refused it. */
  protected describedBy(card: WebStackCard, index: number): string | null {
    const ids: string[] = [];
    if (card.description) ids.push(this.descriptionId(index));
    if (card.disabled && card.disabledReason) ids.push(this.reasonId(index));
    return ids.length > 0 ? ids.join(' ') : null;
  }

  /**
   * The framework names the card, because it is what tells the stacks of the platform apart; a
   * stack that publishes none reads as its language.
   */
  private titleOf(stack: WebStackOption): string {
    return this.frameworkName(stack.framework) ?? stack.technology;
  }

  /** Language and persistence in words, so the author compares stacks without reading codes. */
  private summaryOf(stack: WebStackOption): string {
    return this.i18n.t('webStackSelector.summary', {
      language: stack.technology,
      persistence: this.persistenceName(stack.persistence),
    });
  }

  /**
   * Detail of a compact row: the persistence in words, because the card already names the
   * framework and with it the language. A stack with no database needs no second line.
   */
  private compactSummaryOf(stack: WebStackOption): string {
    const code = codeOf(stack.persistence);
    return code && code !== 'none' ? this.persistenceName(stack.persistence) : '';
  }

  /**
   * Name of the framework, or null when the stack has none or the screen does not know its code
   * yet: the title then falls back to the language, and the wire code is never shown.
   */
  private frameworkName(framework: string | null): string | null {
    const key = FRAMEWORK_KEYS[codeOf(framework)];
    return key ? this.i18n.t(key) : null;
  }

  /** Name of the persistence, in words; an absent value is no database, never an empty label. */
  private persistenceName(persistence: string | null): string {
    const code = codeOf(persistence);
    if (!code) return this.i18n.t(NO_PERSISTENCE_KEY);
    return this.i18n.t(PERSISTENCE_KEYS[code] ?? UNKNOWN_PERSISTENCE_KEY);
  }

  /** Brand mark of the stack, by the framework family that identifies it; null when none does. */
  private brandOf(stack: WebStackOption): string | null {
    return FRAMEWORK_BRANDS[codeOf(stack.framework)] ?? null;
  }

  /**
   * Why the platform does not offer the stack. The backend sends a code, so it is translated here;
   * a code this screen does not know yet reads as a generic "not available now".
   */
  private reasonOf(stack: WebStackOption): string {
    const code = stack.reasonCode;
    if (!code) return this.i18n.t('webStackSelector.notOffered');
    const key = `webStackSelector.reasons.${code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : this.i18n.t('webStackSelector.unavailable');
  }

  /**
   * Why the stack contradicts the current pick, in words: the language it runs is not the one the
   * author chose, or the project already uses a database this stack does not carry.
   * @param stack the stack the card draws
   * @param code the reason derived from the current selection
   * @returns the translated reason
   */
  private compatibilityReasonOf(stack: WebStackOption, code: StackBlockCode): string {
    const key = `webStackSelector.compatibility.${code}`;
    return this.i18n.has(key)
      ? this.i18n.t(key, { technology: stack.technology })
      : this.i18n.t('webStackSelector.unavailable');
  }
}
