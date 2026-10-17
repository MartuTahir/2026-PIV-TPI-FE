import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDrawer,
  GenericRadioGroup,
  type GenericStep,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';
import type { RuleCandidate } from '../../domain/unlock-rules';

/** What the rule belongs to: a node (requires nodes of its unit) or a unit (requires units). */
export type RulesKind = 'node' | 'unit';

/** The rule as chosen: what has to be completed before, and whether all or any of it. */
export interface RulesChoice {
  mode: PrerequisiteMode;
  prerequisiteIds: string[];
}

export type RulesStepId = 'prerequisites' | 'mode' | 'review';

const STEP_ORDER: RulesStepId[] = ['prerequisites', 'mode', 'review'];

/** «Todos los marcados» / «Cualquiera de los marcados». */
const MODE_OPTIONS: { value: PrerequisiteMode; label: string }[] = [
  { value: 'AND', label: 'rulesWizard.modeAll' },
  { value: 'OR', label: 'rulesWizard.modeAny' },
];

/**
 * Rules editor of a node or a unit, opened from it: what has to be completed before. The caller
 * passes the candidates (for a node, the nodes above it in its unit; for a unit, the units before
 * it — see `nodeRuleCandidates` / `unitRuleCandidates`) and the saved rule. Three steps:
 * prerequisites, «todos / cualquiera» (only with two or more, skipped otherwise) and review.
 * With nothing to require it only says so.
 */
@Component({
  selector: 'app-rules-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDrawer,
    GenericRadioGroup,
    GenericStepper,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      size="md"
      [title]="key('titleFor') | t: { name: subject() }"
      [subtitle]="key('subtitle') | t"
      (closed)="cancelled.emit()"
    >
      @if (candidates().length === 0) {
        <!-- Nothing before it: no steps to go through. -->
        <div class="pane">
          <generic-callout tone="info" [title]="key('firstTitle') | t">
            {{ key('firstBody') | t }}
          </generic-callout>
          <div class="actions">
            <span class="spacer"></span>
            <generic-button variant="ghost" (click)="cancelled.emit()">
              {{ 'rulesWizard.close' | t }}
            </generic-button>
          </div>
        </div>
      } @else {
        <generic-stepper
          [steps]="steps()"
          [currentIndex]="activeIndex()"
          (stepClick)="onStepClick($event.index)"
        />

        <!-- Step 1: what has to be completed before -->
        @if (activeStep() === 'prerequisites') {
          <div class="pane">
            <h3>{{ key('question') | t }}</h3>
            <div class="candidates">
              @for (candidate of candidates(); track candidate.id) {
                <generic-checkbox
                  [label]="candidate.name"
                  [description]="candidate.detail ?? ''"
                  [disabled]="candidate.blocked"
                  [checked]="isSelected(candidate.id)"
                  (checkedChange)="toggle(candidate.id, $event)"
                />
              }
            </div>
            <p class="summary" aria-live="polite">{{ summary() }}</p>
            <div class="actions">
              <generic-button variant="ghost" (click)="cancelled.emit()">
                {{ 'rulesWizard.cancel' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button variant="primary" (click)="next()">
                {{ 'rulesWizard.next' | t }}
              </generic-button>
            </div>
          </div>
        }

        <!-- Step 2: all or any, only with two or more prerequisites -->
        @if (activeStep() === 'mode') {
          <div class="pane">
            <generic-radio-group
              name="rule-mode"
              [label]="'rulesWizard.modeQuestion' | t"
              [options]="modeOptions()"
              [(value)]="modeValue"
            />
            <div class="actions">
              <generic-button variant="ghost" (click)="back()">
                {{ 'rulesWizard.back' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button variant="primary" (click)="next()">
                {{ 'rulesWizard.next' | t }}
              </generic-button>
            </div>
          </div>
        }

        <!-- Step 3: review and save -->
        @if (activeStep() === 'review') {
          <div class="pane">
            <h3>{{ 'rulesWizard.reviewTitle' | t }}</h3>
            <dl class="review">
              <div>
                <dt>{{ key('reviewSubject') | t }}</dt>
                <dd>{{ subject() }}</dd>
              </div>
              <div>
                <dt>{{ 'rulesWizard.reviewRule' | t }}</dt>
                <dd>{{ summary() }}</dd>
              </div>
            </dl>
            <div class="actions">
              <generic-button variant="ghost" (click)="back()">
                {{ 'rulesWizard.back' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button variant="success" (click)="save()">
                {{ 'rulesWizard.save' | t }}
              </generic-button>
            </div>
          </div>
        }
      }
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .pane {
      display: grid;
      gap: var(--space-3);
    }
    .pane h3 {
      margin: 0;
      font-size: 1rem;
    }
    .candidates {
      display: grid;
      gap: var(--space-1);
    }
    .summary {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }
    .review {
      display: grid;
      gap: 0.375rem;
      margin: 0;
    }
    .review div {
      display: flex;
      gap: var(--space-2);
      font-size: 0.875rem;
    }
    .review dt {
      min-width: 5rem;
      color: var(--tpi-text-secondary);
    }
    .review dd {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-1);
    }
    .spacer {
      flex: 1;
    }
  `,
})
export class RulesWizardComponent {
  private readonly i18n = inject(I18nPort);

  /** Whose rule it is: the texts follow it. */
  readonly kind = input<RulesKind>('node');
  /** Name of the node or unit whose rule is edited. */
  readonly subject = input.required<string>();
  /** What the rule can require, in course order. */
  readonly candidates = input.required<readonly RuleCandidate[]>();
  /** Saved prerequisites, the starting point. */
  readonly selected = input<readonly string[]>([]);
  /** Saved mode, the starting point. */
  readonly mode = input<PrerequisiteMode>('AND');

  readonly completed = output<RulesChoice>();
  readonly cancelled = output<void>();

  private readonly picked = signal<string[] | null>(null);
  private readonly pickedMode = signal<PrerequisiteMode | null>(null);

  readonly selectedIds = computed(() => this.picked() ?? [...this.selected()]);
  readonly chosenMode = computed(() => this.pickedMode() ?? this.mode());

  /** String bridge of the radio group with the mode union. */
  get modeValue(): string {
    return this.chosenMode();
  }
  set modeValue(value: string | undefined) {
    if (value === 'AND' || value === 'OR') this.pickedMode.set(value);
  }

  protected readonly modeOptions = computed(() => {
    this.i18n.lang();
    return MODE_OPTIONS.map(option => ({ ...option, label: this.i18n.t(option.label) }));
  });

  /** Step on screen: prerequisites, then all/any (only with two or more), then review. */
  readonly activeStep = signal<RulesStepId>('prerequisites');
  protected readonly activeIndex = computed(() => STEP_ORDER.indexOf(this.activeStep()));

  /** Whether «todos / cualquiera» applies: with fewer than two prerequisites it means nothing. */
  readonly modeApplies = computed(() => this.selectedIds().length >= 2);

  protected readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return [
      { id: 'prerequisites', label: this.i18n.t('rulesWizard.step.prerequisites') },
      {
        id: 'mode',
        label: this.i18n.t(
          this.modeApplies() ? 'rulesWizard.step.mode' : 'rulesWizard.step.modeSkipped',
        ),
        locked: !this.modeApplies(),
      },
      { id: 'review', label: this.i18n.t('rulesWizard.step.review') },
    ];
  });

  /** What the rule will say once saved, in words. */
  protected readonly summary = computed(() => {
    this.i18n.lang();
    const names = this.selectedIds()
      .map(id => this.candidates().find(candidate => candidate.id === id)?.name)
      .filter((name): name is string => !!name);
    const rule = describeRule(names, this.chosenMode(), this.kind());
    return this.i18n.t(rule.key, rule.params);
  });

  /** Dictionary key of a text that depends on whether it is a node or a unit rule. */
  protected key(text: string): string {
    return `rulesWizard.${this.kind()}.${text}`;
  }

  /** Forward: the mode step is skipped when it does not apply. */
  next(): void {
    if (this.activeStep() === 'prerequisites') {
      this.activeStep.set(this.modeApplies() ? 'mode' : 'review');
    } else if (this.activeStep() === 'mode') {
      this.activeStep.set('review');
    }
  }

  /** Backwards: the mode step is skipped when it does not apply. */
  back(): void {
    if (this.activeStep() === 'review') {
      this.activeStep.set(this.modeApplies() ? 'mode' : 'prerequisites');
    } else if (this.activeStep() === 'mode') {
      this.activeStep.set('prerequisites');
    }
  }

  /** A click on the stepper: any step but the mode while it does not apply. */
  onStepClick(index: number): void {
    const step = STEP_ORDER[index];
    if (!step || (step === 'mode' && !this.modeApplies())) return;
    this.activeStep.set(step);
  }

  /** Whether the candidate is ticked. */
  isSelected(id: string): boolean {
    return this.selectedIds().includes(id);
  }

  /** Ticks or unticks a candidate (blocked ones never arrive: their checkbox is disabled). */
  toggle(id: string, checked: boolean): void {
    const current = this.selectedIds();
    this.picked.set(
      checked ? [...new Set([...current, id])] : current.filter(selected => selected !== id),
    );
  }

  /** Emits the rule in course order; with fewer than two prerequisites the mode is «todos». */
  save(): void {
    const order = new Map(this.candidates().map((candidate, index) => [candidate.id, index]));
    const position = (id: string): number => order.get(id) ?? Number.MAX_SAFE_INTEGER;
    const ids = [...this.selectedIds()].sort((a, b) => position(a) - position(b));
    this.completed.emit({
      mode: ids.length >= 2 ? this.chosenMode() : 'AND',
      prerequisiteIds: ids,
    });
  }
}

/**
 * The rule in words, as the editor and the rows show it: nothing required, one, or all / any of
 * several. Node and unit rules read differently («Requiere: …» / «Se abre al completar: …»).
 */
export function describeRule(
  names: readonly string[],
  mode: PrerequisiteMode,
  kind: RulesKind = 'node',
): { key: string; params: Record<string, string> } {
  const prefix = `rulesWizard.${kind}`;
  if (names.length === 0) return { key: `${prefix}.open`, params: {} };
  if (names.length === 1) return { key: `${prefix}.requiresOne`, params: { name: names[0] } };
  return {
    key: mode === 'OR' ? `${prefix}.requiresAny` : `${prefix}.requiresAll`,
    params: { names: names.join(', ') },
  };
}
