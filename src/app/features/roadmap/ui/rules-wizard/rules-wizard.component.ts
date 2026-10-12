import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericDrawer,
  GenericRadioGroup,
  GenericSelect,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  Connection,
  PrerequisiteMode,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { prerequisiteModeOf } from '../../data-access/roadmap/roadmap.models';
import {
  firstUnitWarnings,
  nodesThatWouldCloseCycle,
  prerequisitesOf,
} from '../../domain/unlock-rules';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

export type RulesWizardStepId = 'node' | 'mode' | 'prerequisites' | 'review';

export interface RulesWizardResult {
  nodeId: string;
  mode: PrerequisiteMode;
  prerequisiteNodeIds: string[];
}

interface WizardStep {
  id: RulesWizardStepId;
  label: string;
  locked?: boolean;
}

const STEPS: WizardStep[] = [
  { id: 'node', label: 'rulesWizard.step.node' },
  { id: 'mode', label: 'rulesWizard.step.mode' },
  { id: 'prerequisites', label: 'rulesWizard.step.prerequisites' },
  { id: 'review', label: 'rulesWizard.step.review' },
];

const MODES: PrerequisiteMode[] = ['AND', 'OR'];

/** Dictionary keys of the mode labels and descriptions. */
const MODE_LABEL: Record<PrerequisiteMode, string> = {
  AND: 'rulesWizard.mode.AND',
  OR: 'rulesWizard.mode.OR',
};

const MODE_DESCRIPTION: Record<PrerequisiteMode, string> = {
  AND: 'rulesWizard.modeDesc.AND',
  OR: 'rulesWizard.modeDesc.OR',
};

/**
 * Four-step unlock-rules assistant (HU-13, T-13.1): node, mode
 * AND/OR, prerequisites and review. Reuses the domain warnings
 * (`unlock-rules`): cycle-closing candidates are disabled and the first
 * unit only warns. Emits the effective rule for `RoadmapStore.updateRules`.
 */
@Component({
  selector: 'app-rules-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericDrawer,
    GenericRadioGroup,
    GenericSelect,
    GenericStepper,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      size="lg"
      [title]="'rulesWizard.title' | t"
      [subtitle]="'rulesWizard.subtitle' | t"
      (closed)="cancelled.emit()"
    >
      <generic-stepper
        [steps]="steps()"
        [currentIndex]="activeIndex()"
        (stepClick)="onStepClick($event.index)"
      />

      <!-- Paso 1: nodo destino -->
      @if (activeStepId() === 'node') {
        <div class="pane">
          <h3>{{ 'rulesWizard.nodeQuestion' | t }}</h3>
          @if (nodeOptions().length === 0) {
            <generic-callout tone="gold" [title]="'rulesWizard.noNodesTitle' | t">
              {{ 'rulesWizard.noNodesBody' | t }}
            </generic-callout>
          } @else {
            <generic-select
              [label]="'rulesWizard.node' | t"
              [placeholder]="'rulesWizard.nodePlaceholder' | t"
              [options]="nodeOptions()"
              [(value)]="nodeIdValue"
            />
          }
          <div class="actions">
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('mode')" [disabled]="!nodeId()">
              {{ 'rulesWizard.nextMode' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 2: modo de combinación -->
      @if (activeStepId() === 'mode') {
        <div class="pane">
          <h3>{{ 'rulesWizard.modeQuestion' | t }}</h3>
          <generic-radio-group
            name="rule-mode"
            [label]="'rulesWizard.modeLabel' | t"
            [options]="modeOptions()"
            [(value)]="modeValue"
          />
          <generic-callout tone="neutral" [title]="MODE_LABEL[mode()] | t">
            {{ MODE_DESCRIPTION[mode()] | t }}
          </generic-callout>
          @if (mode() === 'OR' && selectedIds().length <= 1) {
            <generic-callout tone="gold" [title]="'rulesWizard.warnTitle' | t">
              {{ 'rulesWizard.warnBody' | t }}
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('node')">
              {{ 'rulesWizard.backNode' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('prerequisites')">
              {{ 'rulesWizard.nextPrereq' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 3: prerrequisitos con advertencias -->
      @if (activeStepId() === 'prerequisites') {
        <div class="pane">
          <h3>{{ 'rulesWizard.prereqQuestion' | t }}</h3>
          @for (candidate of candidates(); track candidate.id) {
            <generic-checkbox
              [label]="candidate.name"
              [description]="candidate.unit"
              [disabled]="candidate.blocked"
              [checked]="isSelected(candidate.id)"
              (checkedChange)="toggle(candidate.id, $event)"
            />
            @if (candidate.blocked) {
              <p class="warn">{{ 'rulesWizard.closesCycle' | t: { name: nodeName() } }}</p>
            }
          } @empty {
            <generic-callout tone="gold" [title]="'rulesWizard.noCandidatesTitle' | t">
              {{ 'rulesWizard.noCandidatesBody' | t }}
            </generic-callout>
          }
          @for (warning of warnings(); track warning) {
            @if (warning === 'first-node') {
              <generic-callout tone="gold" [title]="'rulesWizard.firstNodeTitle' | t">
                {{ 'rulesWizard.firstNodeBody' | t }}
              </generic-callout>
            } @else {
              <generic-callout tone="gold" [title]="'rulesWizard.otherUnitTitle' | t">
                {{ 'rulesWizard.otherUnitBody' | t }}
              </generic-callout>
            }
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('mode')">
              {{ 'rulesWizard.backMode' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('review')">
              {{ 'rulesWizard.nextReview' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 4: revisión y guardado -->
      @if (activeStepId() === 'review') {
        <div class="pane">
          <h3>{{ 'rulesWizard.reviewTitle' | t }}</h3>
          <generic-card tone="default" padding="md">
            <dl class="review">
              <div>
                <dt>{{ 'rulesWizard.reviewNode' | t }}</dt>
                <dd>{{ nodeName() }}</dd>
              </div>
              <div>
                <dt>{{ 'rulesWizard.reviewMode' | t }}</dt>
                <dd>{{ MODE_LABEL[mode()] | t }}</dd>
              </div>
              <div>
                <dt>{{ 'rulesWizard.reviewPrereq' | t }}</dt>
                <dd>
                  @if (selectedIds().length === 0) {
                    {{ 'rulesWizard.none' | t }}
                  } @else {
                    {{ selectedNames().join(', ') }}
                  }
                </dd>
              </div>
            </dl>
          </generic-card>
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('prerequisites')">
              {{ 'rulesWizard.backPrereq' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button variant="green" (click)="save()">
              {{ 'rulesWizard.save' | t }}
            </generic-button>
          </div>
        </div>
      }
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .pane {
      display: grid;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .pane h3 {
      margin: 0;
      font-size: 1rem;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }
    .spacer {
      flex: 1;
    }
    .warn {
      margin: -0.25rem 0 0;
      font-size: 0.75rem;
      color: var(--accent-danger, #f87171);
    }
    .review {
      display: grid;
      gap: 0.375rem;
      margin: 0;
    }
    .review div {
      display: flex;
      gap: 0.5rem;
      font-size: 0.875rem;
    }
    .review dt {
      min-width: 7rem;
      opacity: 0.7;
    }
    .review dd {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
  `,
})
export class RulesWizardComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  protected readonly MODE_DESCRIPTION = MODE_DESCRIPTION;
  protected readonly MODE_LABEL = MODE_LABEL;

  /** Units with their nodes, to pick target and candidates. */
  readonly sections = input.required<Section[]>();

  /** Live course edges, for cycle computation. */
  readonly connections = input.required<Connection[]>();

  /** Preselected node (the one that opened the assistant). */
  readonly initialNodeId = input<string>('');

  /** Effective rule ready to save. */
  readonly completed = output<RulesWizardResult>();

  /** The teacher closed without saving. */
  readonly cancelled = output<void>();

  private readonly activeStep = signal<RulesWizardStepId>('node');
  readonly activeStepId = this.activeStep.asReadonly();
  protected readonly activeIndex = computed(() => STEPS.findIndex(s => s.id === this.activeStep()));

  readonly nodeId = signal('');
  readonly mode = signal<PrerequisiteMode>('AND');
  private readonly selected = signal<string[]>([]);

  readonly selectedIds = this.selected.asReadonly();

  /** Bridge for the select: switching node reloads its saved mode and prerequisites. */
  get nodeIdValue(): string {
    return this.nodeId();
  }
  set nodeIdValue(id: string | undefined) {
    if (id !== undefined) this.selectNode(id);
  }

  /** Every course node with its unit. */
  private readonly allNodes = computed(() =>
    this.sections().flatMap(s => s.activities.map(a => ({ ...a, unit: s.name }))),
  );

  protected readonly nodeOptions = computed(() =>
    this.allNodes().map(n => ({ value: n.id, label: `${n.name} (${n.unit})` })),
  );

  protected readonly nodeName = computed(
    () => this.allNodes().find(n => n.id === this.nodeId())?.name ?? '—',
  );

  protected readonly steps = computed<WizardStep[]>(() => {
    this.i18n.lang();
    return STEPS.map(step => ({
      ...step,
      label: this.i18n.t(step.label),
      locked: step.id !== 'node' && step.id !== 'mode' && !this.nodeId(),
    }));
  });

  protected readonly modeOptions = computed(() => {
    this.i18n.lang();
    return MODES.map(m => ({
      value: m,
      label: this.i18n.t(MODE_LABEL[m]),
      description: this.i18n.t(MODE_DESCRIPTION[m]),
    }));
  });

  /** String bridge of the radio with the mode union. */
  get modeValue(): string {
    return this.mode();
  }
  set modeValue(value: string | undefined) {
    if (value === 'AND' || value === 'OR') this.mode.set(value);
  }

  /** Cycle-flagged candidates; the node itself is never a candidate. */
  protected readonly candidates = computed(() => {
    const blocked = nodesThatWouldCloseCycle(this.connections(), this.nodeId());
    const picked = new Set(this.selected());
    return this.allNodes()
      .filter(n => n.id !== this.nodeId())
      .map(n => ({ ...n, blocked: blocked.has(n.id), picked: picked.has(n.id) }));
  });

  protected readonly selectedNames = computed(() =>
    this.selected().map(id => this.allNodes().find(n => n.id === id)?.name ?? id),
  );

  protected readonly warnings = computed(() =>
    firstUnitWarnings(this.sections(), this.nodeId(), this.selected()),
  );

  ngOnInit(): void {
    if (this.initialNodeId()) this.selectNode(this.initialNodeId());
  }

  /**
   * Points the wizard at a node, reloading its saved mode and prerequisites
   * so switching target never drags the previous selection along.
   */
  selectNode(id: string): void {
    this.nodeId.set(id);
    const target = this.allNodes().find(n => n.id === id);
    this.mode.set(target ? prerequisiteModeOf(target) : 'AND');
    this.selected.set(prerequisitesOf(this.connections(), id));
  }

  /** Toggling of a candidate (blocked ones never arrive: the checkbox travels disabled). */
  toggle(id: string, checked: boolean): void {
    this.selected.update(ids =>
      checked ? [...new Set([...ids, id])] : ids.filter(current => current !== id),
    );
  }

  /** Whether the candidate is ticked. */
  isSelected(id: string): boolean {
    return this.selected().includes(id);
  }

  /** Click on a stepper step: only backwards or to unlocked steps. */
  onStepClick(index: number): void {
    const step = STEPS[index];
    if (!step) return;
    if (index <= this.activeIndex()) {
      this.activeStep.set(step.id);
      return;
    }
    if ((step.id === 'mode' || step.id === 'prerequisites') && this.nodeId()) {
      this.activeStep.set(step.id);
    }
    if (step.id === 'review' && this.nodeId()) this.activeStep.set(step.id);
  }

  /** Advance following each step rules. */
  goToStep(step: RulesWizardStepId): void {
    if (step === 'node' || step === 'mode') {
      if (step === 'node' || this.nodeId()) this.activeStep.set(step);
      return;
    }
    if (this.nodeId()) this.activeStep.set(step);
  }

  /** Emits the effective rule in screen order, never the node itself nor a cycle. */
  save(): void {
    if (!this.nodeId()) return;
    const forbidden = nodesThatWouldCloseCycle(this.connections(), this.nodeId());
    const order = new Map(this.allNodes().map((n, index) => [n.id, index] as const));
    const ids = [...this.selected()]
      .filter(id => !forbidden.has(id))
      .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    this.completed.emit({ nodeId: this.nodeId(), mode: this.mode(), prerequisiteNodeIds: ids });
  }
}
