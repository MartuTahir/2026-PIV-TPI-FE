import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  isRequirementSelectable,
  requirementBlockReason,
  type RequirementBlockReason,
  type RequirementItem,
  type RequirementTarget,
  type RequirementUnit,
} from '../../domain/requirement-picker';

/** What a click on a target asks the page to do. */
export interface RequirementPick {
  readonly id: string;
  readonly name: string;
  /** State the target should have after the pick. */
  readonly selected: boolean;
  /** Ctrl/Cmd+click: it only adds, never removes what was already marked. */
  readonly additive?: boolean;
}

/**
 * Simplified canvas of the requirements picker: the units as big coloured shapes with their nodes
 * inside, and the elements the rule may require as one large button each. It draws and reports
 * clicks only; the rule belongs to the page.
 *
 * Keyboard: with the focus on a target, the arrow keys move to the previous or next one, `Home` and
 * `End` jump to the first and the last. `Enter` and `Space` pick, because every target is a real
 * button. A target that cannot be picked (the owner itself, its own unit, or an optional node)
 * stays focusable and says why in words, but it is not a pick: `aria-disabled`, a refused click and
 * the note are the same rule, and a blocked target never shows as picked. Everything is announced
 * in a live region, and no state relies on colour alone: the button says whether it is picked and a
 * check mark marks it.
 */
@Component({
  selector: 'app-requirements-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButtonStyle, TPipe],
  template: `
    <div
      class="canvas"
      role="group"
      [attr.aria-label]="'requirementsPicker.canvas.label' | t"
      (keydown)="onKeydown($event)"
    >
      @for (unit of units(); track unit.id) {
        <section
          class="unit"
          [attr.data-tone]="unit.order % 4"
          [attr.aria-labelledby]="'req-unit-' + unit.id"
        >
          <h3 class="unit-name" [id]="'req-unit-' + unit.id">{{ unit.name }}</h3>

          <button
            #target
            type="button"
            genericButton
            size="sm"
            block
            class="pick unit-pick"
            [variant]="isPicked(unit) ? 'primary' : 'secondary'"
            [attr.aria-pressed]="isBlocked(unit) ? null : isPicked(unit)"
            [attr.aria-disabled]="isBlocked(unit) ? 'true' : null"
            (click)="pickUnit(unit, $event)"
          >
            @if (isPicked(unit)) {
              <span class="pick-check" aria-hidden="true">✓</span>
            }
            <span class="pick-name">{{ unit.name }}</span>
            @if (unitNote(unit); as note) {
              <span class="pick-note">{{ note }}</span>
            }
          </button>

          <div class="nodes">
            @for (item of unit.items; track item.id) {
              <button
                #target
                type="button"
                genericButton
                size="sm"
                class="pick"
                [variant]="isPicked(item) ? 'primary' : 'secondary'"
                [attr.aria-pressed]="isBlocked(item) ? null : isPicked(item)"
                [attr.aria-disabled]="isBlocked(item) ? 'true' : null"
                (click)="pickItem(item, $event)"
              >
                @if (isPicked(item)) {
                  <span class="pick-check" aria-hidden="true">✓</span>
                }
                <span class="pick-name">{{ item.name }}</span>
                @if (itemNote(item); as note) {
                  <span class="pick-note">{{ note }}</span>
                }
              </button>
            }
          </div>
        </section>
      }
    </div>

    <p class="visually-hidden" aria-live="polite">{{ announcement() }}</p>
  `,
  styles: `
    :host {
      display: block;

      /* How far the name of a target that cannot be marked fades, next to the ones that can. The
         kit has no disabled-opacity token yet, so the canvas declares the one it uses. */
      --pick-blocked-opacity: 0.5;
    }
    .canvas {
      display: grid;
      gap: var(--space-4);
      min-width: 0;
    }
    .unit {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
      padding: var(--space-4);
      border: 2px solid var(--tpi-border);
      border-radius: 3rem;
      background: var(--tpi-surface);
    }
    .unit[data-tone='0'] {
      border-color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 8%, var(--tpi-surface));
    }
    .unit[data-tone='1'] {
      border-color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 8%, var(--tpi-surface));
    }
    .unit[data-tone='2'] {
      border-color: var(--tpi-warning);
      background: color-mix(in srgb, var(--tpi-warning) 8%, var(--tpi-surface));
    }
    .unit[data-tone='3'] {
      border-color: var(--tpi-danger);
      background: color-mix(in srgb, var(--tpi-danger) 8%, var(--tpi-surface));
    }
    .unit-name {
      margin: 0;
      font-size: var(--fs-title-3);
      overflow-wrap: anywhere;
    }
    .unit-nodes {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
      overflow-wrap: anywhere;
    }
    .nodes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .pick {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.125rem;
      min-height: 2.75rem;
      max-width: 100%;
      border-radius: var(--radius-pill);
      text-align: start;
      white-space: normal;
    }
    .unit-pick {
      justify-self: start;
    }
    .pick:focus-visible {
      outline: 3px solid var(--tpi-text);
      outline-offset: 2px;
    }
    .pick[aria-pressed='true'] {
      outline: 3px solid var(--tpi-text);
      outline-offset: 2px;
    }
    :host .pick[aria-disabled='true'] {
      /* The kit fades a disabled button as a whole; here the note has to stay readable, because it
         is the explanation of why the target cannot be marked. The name fades, the note does not. */
      opacity: 1;
      border-style: dashed;
      border-color: var(--tpi-border);
      background: color-mix(in srgb, var(--tpi-surface) 55%, var(--tpi-bg));
      color: var(--tpi-text-secondary);
      cursor: not-allowed;
    }
    :host .pick[aria-disabled='true'] .pick-name {
      opacity: var(--pick-blocked-opacity);
    }
    .pick-name {
      overflow-wrap: anywhere;
    }
    .pick-note,
    .pick-check {
      font-size: var(--fs-micro);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class RequirementsCanvasComponent {
  private readonly i18n = inject(I18nPort);

  /** Units to draw, in course order, each with the nodes the rule may name. */
  readonly units = input.required<readonly RequirementUnit[]>();
  /** Ids picked as prerequisites. */
  readonly selected = input<readonly string[]>([]);

  /** A target was picked: pick it or take it out of the rule. */
  readonly toggled = output<RequirementPick>();

  private readonly targets = viewChildren('target', { read: ElementRef });

  /** Last thing to read out: a moved focus. */
  protected readonly announcement = signal('');

  protected readonly pickedIds = computed(() => new Set(this.selected()));

  /** Whether the target cannot be marked: the owner itself, or anything that comes after it. */
  protected isBlocked(target: RequirementTarget): boolean {
    return !isRequirementSelectable(target);
  }

  /** Whether the target shows as picked. A blocked target never does, even if the rule names it. */
  protected isPicked(target: RequirementTarget & { readonly id: string }): boolean {
    return isRequirementSelectable(target) && this.pickedIds().has(target.id);
  }

  /** Why the node cannot be marked, in words; empty when it can. */
  protected itemNote(item: RequirementItem): string {
    return this.note(
      requirementBlockReason(item),
      'requirementsPicker.canvas.self',
      'requirementsPicker.canvas.optional',
      'requirementsPicker.canvas.ownUnit',
      'requirementsPicker.canvas.cycle',
    );
  }

  /** Why the unit cannot be marked, in words; empty when it can. */
  protected unitNote(unit: RequirementUnit): string {
    return this.note(
      requirementBlockReason(unit),
      'requirementsPicker.canvas.selfUnit',
      'requirementsPicker.canvas.optionalUnit',
      'requirementsPicker.canvas.ownUnit',
      'requirementsPicker.canvas.cycleUnit',
    );
  }

  protected pickItem(item: RequirementItem, event: Event): void {
    this.pick(item, event);
  }

  protected pickUnit(unit: RequirementUnit, event: Event): void {
    this.pick(unit, event);
  }

  private note(
    reason: RequirementBlockReason | undefined,
    selfKey: string,
    optionalKey: string,
    ownUnitKey: string,
    cycleKey: string,
  ): string {
    if (reason === 'self') return this.i18n.t(selfKey);
    if (reason === 'ownUnit') return this.i18n.t(ownUnitKey);
    if (reason === 'ancestor') return this.i18n.t('requirementsPicker.canvas.ancestor');
    if (reason === 'descendant') return this.i18n.t('requirementsPicker.canvas.descendant');
    if (reason === 'optional') return this.i18n.t(optionalKey);
    if (reason === 'cycle') return this.i18n.t(cycleKey);
    return '';
  }

  /**
   * A blocked target does nothing at all: clicking it or pressing `Enter` / `Space` on it changes
   * no rule and is not announced, because the note next to its name already says why.
   *
   * A plain click marks or unmarks the target. Ctrl/Cmd+click is the multi-select gesture: it only
   * adds, so a teacher can mark several elements without unmarking the ones already chosen.
   */
  private pick(
    target: RequirementTarget & { readonly id: string; readonly name: string },
    event: Event,
  ): void {
    if (!isRequirementSelectable(target)) return;
    const picked = this.pickedIds().has(target.id);
    const additive = event instanceof MouseEvent && (event.ctrlKey || event.metaKey);
    if (additive && picked) return;
    this.toggled.emit({
      id: target.id,
      name: target.name,
      selected: !picked,
      ...(additive ? { additive: true } : {}),
    });
  }

  /**
   * Arrow keys move along the targets in reading order. The focus itself is moved; the target it
   * lands on is announced, since moving focus silently is not enough for a screen reader.
   */
  protected onKeydown(event: KeyboardEvent): void {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons: HTMLButtonElement[] = this.targets().map(
      target => target.nativeElement as HTMLButtonElement,
    );
    if (buttons.length === 0) return;
    const target = event.target instanceof Node ? event.target : null;
    const active = buttons.findIndex(
      button => target !== null && (button === target || button.contains(target)),
    );
    const from = active >= 0 ? active : 0;
    let next = from;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (from + 1) % buttons.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (from - 1 + buttons.length) % buttons.length;
    }
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = buttons.length - 1;
    event.preventDefault();
    const button = buttons[next];
    button.focus();
    this.announcement.set(
      this.i18n.t('requirementsPicker.canvas.focus', {
        name: button.textContent?.trim() ?? '',
      }),
    );
  }
}
