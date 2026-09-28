import { Component, computed, input, OnInit, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericModal,
  GenericRadioGroup,
  GenericSelect,
  GenericStepper,
} from '@2026-p4-fe/ui';

import type {
  Connection,
  PrerequisiteMode,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  firstUnitWarnings,
  nodesThatWouldCloseCycle,
  prerequisitesOf,
} from '../../domain/unlock-rules';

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
  { id: 'node', label: '1. Nodo' },
  { id: 'mode', label: '2. Modo' },
  { id: 'prerequisites', label: '3. Prerrequisitos' },
  { id: 'review', label: '4. Revisión' },
];

const MODES: PrerequisiteMode[] = ['AND', 'OR'];

const MODE_DESCRIPTION: Record<PrerequisiteMode, string> = {
  AND: 'El alumno debe superar todos los prerrequisitos.',
  OR: 'Alcanza con superar alguno de los prerrequisitos.',
};

/**
 * Asistente de reglas de desbloqueo en 4 pasos (HU-13, T-13.1): nodo, modo
 * AND/OR, prerrequisitos y revisión. Reutiliza las advertencias del dominio
 * (`unlock-rules`): lo que cerraría un ciclo se deshabilita y la primera
 * unidad solo advierte. Emite la regla efectiva para `RoadmapStore.updateRules`.
 */
@Component({
  selector: 'app-rules-wizard',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericModal,
    GenericRadioGroup,
    GenericSelect,
    GenericStepper,
  ],
  template: `
    <generic-modal
      [open]="true"
      size="lg"
      tone="cyan"
      title="🔗 Asistente de reglas"
      subtitle="Modo y prerrequisitos del nodo antes de guardar"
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
          <h3>¿Qué nodo exige los prerrequisitos?</h3>
          @if (nodeOptions().length === 0) {
            <generic-callout tone="gold" title="Sin nodos">
              Creá primero un nodo en el constructor; el asistente lo va a listar acá.
            </generic-callout>
          } @else {
            <generic-select
              label="Nodo"
              placeholder="Elegí el nodo…"
              [options]="nodeOptions()"
              [(value)]="nodeId"
            />
          }
          <div class="actions">
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('mode')" [disabled]="!nodeId()">
              Siguiente: modo →
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 2: modo de combinación -->
      @if (activeStepId() === 'mode') {
        <div class="pane">
          <h3>¿Cómo se combinan?</h3>
          <generic-radio-group
            name="rule-mode"
            label="Modo"
            [options]="modeOptions()"
            [(value)]="modeValue"
          />
          <generic-callout tone="neutral" [title]="mode()">
            {{ MODE_DESCRIPTION[mode()] }}
          </generic-callout>
          @if (mode() === 'OR' && selectedIds().length <= 1) {
            <generic-callout tone="gold" title="Ojo">
              OR con un solo prerrequisito funciona como AND.
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('node')">← Nodo</generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('prerequisites')">
              Siguiente: prerrequisitos →
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 3: prerrequisitos con advertencias -->
      @if (activeStepId() === 'prerequisites') {
        <div class="pane">
          <h3>¿Qué hay que superar antes?</h3>
          @for (candidate of candidates(); track candidate.id) {
            <generic-checkbox
              [label]="candidate.name"
              [description]="candidate.unit"
              [disabled]="candidate.blocked"
              [checked]="isSelected(candidate.id)"
              (checkedChange)="toggle(candidate.id, $event)"
            />
            @if (candidate.blocked) {
              <p class="warn">⛔ Cierra un ciclo con «{{ nodeName() }}».</p>
            }
          } @empty {
            <generic-callout tone="gold" title="Sin candidatos">
              No hay otros nodos en el curso para pedir como prerrequisito.
            </generic-callout>
          }
          @for (warning of warnings(); track warning) {
            @if (warning === 'first-node') {
              <generic-callout tone="gold" title="Primera vía de entrada">
                Es el primer nodo del roadmap: pedirle prerrequisitos deja al alumno sin entrada.
              </generic-callout>
            } @else {
              <generic-callout tone="gold" title="Depende de otra unidad">
                Un nodo de la primera unidad que depende de otra unidad complica el arranque.
              </generic-callout>
            }
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('mode')">← Modo</generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('review')">
              Siguiente: revisión →
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 4: revisión y guardado -->
      @if (activeStepId() === 'review') {
        <div class="pane">
          <h3>Revisá antes de guardar</h3>
          <generic-card tone="default" padding="md">
            <dl class="review">
              <div>
                <dt>Nodo</dt>
                <dd>{{ nodeName() }}</dd>
              </div>
              <div>
                <dt>Modo</dt>
                <dd>{{ mode() }}</dd>
              </div>
              <div>
                <dt>Prerrequisitos</dt>
                <dd>
                  @if (selectedIds().length === 0) {
                    Ninguno: queda abierto a todos.
                  } @else {
                    {{ selectedNames().join(', ') }}
                  }
                </dd>
              </div>
            </dl>
          </generic-card>
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('prerequisites')">
              ← Prerrequisitos
            </generic-button>
            <span class="spacer"></span>
            <generic-button variant="green" (click)="save()">✓ Guardar reglas</generic-button>
          </div>
        </div>
      }
    </generic-modal>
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
  protected readonly MODE_DESCRIPTION = MODE_DESCRIPTION;

  /** Unidades con sus nodos, para elegir destino y candidatos. */
  readonly sections = input.required<Section[]>();

  /** Aristas vigentes del curso, para el cálculo de ciclos. */
  readonly connections = input.required<Connection[]>();

  /** Nodo preseleccionado (el que abrió el asistente). */
  readonly initialNodeId = input<string>('');

  /** Regla efectiva lista para guardar. */
  readonly completed = output<RulesWizardResult>();

  /** El docente cerró sin guardar. */
  readonly cancelled = output<void>();

  private readonly activeStep = signal<RulesWizardStepId>('node');
  readonly activeStepId = this.activeStep.asReadonly();
  protected readonly activeIndex = computed(() => STEPS.findIndex(s => s.id === this.activeStep()));

  readonly nodeId = signal('');
  readonly mode = signal<PrerequisiteMode>('AND');
  private readonly selected = signal<string[]>([]);

  readonly selectedIds = this.selected.asReadonly();

  /** Todos los nodos del curso con su unidad. */
  private readonly allNodes = computed(() =>
    this.sections().flatMap(s => s.activities.map(a => ({ ...a, unit: s.name }))),
  );

  protected readonly nodeOptions = computed(() =>
    this.allNodes().map(n => ({ value: n.id, label: `${n.name} (${n.unit})` })),
  );

  protected readonly nodeName = computed(
    () => this.allNodes().find(n => n.id === this.nodeId())?.name ?? '—',
  );

  protected readonly steps = computed<WizardStep[]>(() =>
    STEPS.map(step => ({
      ...step,
      locked: step.id !== 'node' && step.id !== 'mode' && !this.nodeId(),
    })),
  );

  protected readonly modeOptions = computed(() =>
    MODES.map(m => ({ value: m, label: m, description: MODE_DESCRIPTION[m] })),
  );

  /** Puente string del radio con el union de modos. */
  get modeValue(): string {
    return this.mode();
  }
  set modeValue(value: string | undefined) {
    if (value === 'AND' || value === 'OR') this.mode.set(value);
  }

  /** Candidatos con marca de ciclo; el propio nodo nunca es candidato. */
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
    if (this.initialNodeId()) {
      this.nodeId.set(this.initialNodeId());
      this.selected.set(prerequisitesOf(this.connections(), this.initialNodeId()));
    }
  }

  /** Tildado de un candidato (los bloqueados no llegan: el checkbox viaja disabled). */
  toggle(id: string, checked: boolean): void {
    this.selected.update(ids =>
      checked ? [...new Set([...ids, id])] : ids.filter(current => current !== id),
    );
  }

  /** Si el candidato está tildado. */
  isSelected(id: string): boolean {
    return this.selected().includes(id);
  }

  /** Click en un paso del stepper: solo hacia atrás o a pasos desbloqueados. */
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

  /** Avance con las reglas de cada paso. */
  goToStep(step: RulesWizardStepId): void {
    if (step === 'node' || step === 'mode') {
      if (step === 'node' || this.nodeId()) this.activeStep.set(step);
      return;
    }
    if (this.nodeId()) this.activeStep.set(step);
  }

  /** Emite la regla efectiva en el orden de pantalla. */
  save(): void {
    if (!this.nodeId()) return;
    const order = new Map(this.allNodes().map((n, index) => [n.id, index] as const));
    const ids = [...this.selected()].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    this.completed.emit({ nodeId: this.nodeId(), mode: this.mode(), prerequisiteNodeIds: ids });
  }
}
