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
  GenericInput,
  GenericDrawer,
  GenericRadioGroup,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericStepper,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';
import type {
  Difficulty,
  NewActivity,
  NodeType,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { XP_BY_DIFFICULTY } from '../../data-access/roadmap/roadmap.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

export type NodeWizardStepId = 'section' | 'type' | 'detail' | 'review';

export interface NodeWizardResult {
  sectionId: string;
  node: NewActivity;
}

interface WizardStep {
  id: NodeWizardStepId;
  label: string;
  locked?: boolean;
}

const STEPS: WizardStep[] = [
  { id: 'section', label: '1. Unidad' },
  { id: 'type', label: '2. Tipo' },
  { id: 'detail', label: '3. Detalle' },
  { id: 'review', label: '4. Revisión' },
];

const SELECTABLE_TYPES: NodeType[] = ['theory', 'theoretical-challenge', 'practical-challenge'];

const TYPE_LABEL: Record<NodeType, string> = {
  theory: '📄 Lectura',
  'theoretical-challenge': '✏️ Desafío teórico',
  'practical-challenge': '🧪 Desafío práctico',
  boss: '👹 Jefe',
  milestone: '🏁 Hito',
};

const TYPE_DESCRIPTION: Record<NodeType, string> = {
  theory: 'Material de lectura con enlace externo, sin evaluación ni XP.',
  'theoretical-challenge': 'Preguntas teóricas; requiere un desafío del catálogo del Motor.',
  'practical-challenge': 'Ejercicio práctico; requiere un desafío del catálogo del Motor.',
  boss: 'Desafío de cierre (no seleccionable en el asistente).',
  milestone: 'Marca de avance (no seleccionable en el asistente).',
};

const DIFFICULTIES: Difficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  BASIC: 'Básico',
  MEDIUM: 'Intermedio',
  ADVANCED: 'Avanzado',
};

const NAME_MIN = 3;
const NAME_MAX = 80;

/**
 * Four-step node creation assistant (HU-01, T-01.5): unit, type, detail and
 * review. Only uses UI kit components and emits the `NewActivity` ready for
 * `RoadmapStore.addActivity`; the parent saves and closes on the store `onOk`,
 * like the edit dialog (05 S6: never lose typed data on error).
 */
@Component({
  selector: 'app-node-creation-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericInput,
    GenericDrawer,
    GenericRadioGroup,
    GenericSelect,
    GenericSpinner,
    GenericStepper,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      size="lg"
      title="🧩 Asistente de nodo"
      subtitle="Unidad, tipo, detalle y revisión antes de guardar"
      (closed)="cancelled.emit()"
    >
      <generic-stepper
        [steps]="steps()"
        [currentIndex]="activeIndex()"
        (stepClick)="onStepClick($event.index)"
      />

      <!-- Paso 1: unidad destino -->
      @if (activeStepId() === 'section') {
        <div class="pane">
          <h3>¿En qué unidad vive el nodo?</h3>
          @if (sections().length === 0) {
            <generic-callout tone="gold" title="Sin unidades">
              Creá primero una unidad en el constructor; el asistente la va a listar acá.
            </generic-callout>
          } @else {
            <generic-select
              label="Unidad"
              placeholder="Elegí la unidad…"
              [options]="sectionOptions()"
              [(value)]="sectionId"
              [error]="sectionError()"
            />
          }
          <div class="actions">
            <span class="spacer"></span>
            <generic-button
              variant="cyan"
              (click)="goToStep('type')"
              [disabled]="!canLeaveSection()"
            >
              Siguiente: tipo →
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 2: tipo de nodo -->
      @if (activeStepId() === 'type') {
        <div class="pane">
          <h3>¿Qué tipo de nodo es?</h3>
          <generic-radio-group
            name="node-type"
            label="Tipo"
            [options]="typeOptions()"
            [(value)]="nodeTypeValue"
          />
          <generic-callout tone="neutral" [title]="TYPE_LABEL[nodeType()]">
            {{ TYPE_DESCRIPTION[nodeType()] }}
          </generic-callout>
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('section')">← Unidad</generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('detail')">
              Siguiente: detalle →
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 3: detalle según el tipo -->
      @if (activeStepId() === 'detail') {
        <div class="pane">
          <h3>Contanos del nodo</h3>
          <generic-input
            label="Nombre"
            placeholder="Nombre visible (3 a 80 caracteres)…"
            [(value)]="name"
            [error]="nameError()"
          />
          <generic-textarea
            label="Descripción"
            placeholder="Descripción u objetivos…"
            [rows]="2"
            [(value)]="description"
          />
          @if (isTheory()) {
            <generic-input
              label="Enlace del material"
              placeholder="https://… (YouTube, Drive, PDF)…"
              [(value)]="url"
            />
            <generic-checkbox
              label="Lectura obligatoria"
              description="El alumno tiene que leerlo antes de avanzar."
              [(checked)]="isMandatory"
            />
          } @else {
            @switch (challengePoolChoices().status) {
              @case ('loading') {
                <div aria-live="polite" role="status">
                  <generic-spinner size="sm" [label]="'challengePool.loading' | t" />
                </div>
              }
              @case ('error') {
                <div aria-live="polite" role="status">
                  <generic-callout tone="danger" [title]="'challengePool.errorTitle' | t">
                    {{ 'challengePool.errorRetry' | t }}
                    <generic-button
                      action
                      variant="ghost"
                      size="sm"
                      (click)="retryChallengePool.emit()"
                    >
                      {{ 'challengePool.retry' | t }}
                    </generic-button>
                  </generic-callout>
                </div>
              }
              @case ('empty') {
                <div aria-live="polite" role="status">
                  <generic-callout tone="warning" [title]="'challengePool.emptyTitle' | t">
                    {{ 'challengePool.emptyBody' | t }}
                    <generic-button
                      action
                      variant="ghost"
                      size="sm"
                      (click)="retryChallengePool.emit()"
                    >
                      {{ 'challengePool.reload' | t }}
                    </generic-button>
                  </generic-callout>
                </div>
              }
              @default {
                <generic-select
                  [label]="'challengePool.label' | t"
                  [placeholder]="'challengePool.placeholder' | t"
                  [options]="challengeOptions()"
                  [(value)]="challengeId"
                  [error]="challengeError()"
                />
              }
            }
            <generic-select
              label="Dificultad"
              [options]="difficultyOptions()"
              [(value)]="difficultyValue"
            />
            <generic-callout tone="cyan" title="Recompensa">
              Este desafío otorga {{ xpPreview() }} XP al superarlo.
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('type')">← Tipo</generic-button>
            <span class="spacer"></span>
            <generic-button
              variant="cyan"
              (click)="goToStep('review')"
              [disabled]="!canLeaveDetail()"
            >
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
                <dt>Unidad</dt>
                <dd>{{ sectionName() }}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>{{ TYPE_LABEL[nodeType()] }}</dd>
              </div>
              <div>
                <dt>Nombre</dt>
                <dd>{{ name().trim() }}</dd>
              </div>
              @if (description().trim()) {
                <div>
                  <dt>Descripción</dt>
                  <dd>{{ description().trim() }}</dd>
                </div>
              }
              @if (isTheory()) {
                @if (url().trim()) {
                  <div>
                    <dt>Enlace</dt>
                    <dd>{{ url().trim() }}</dd>
                  </div>
                }
                <div>
                  <dt>Obligatoria</dt>
                  <dd>{{ isMandatory() ? 'Sí' : 'No' }}</dd>
                </div>
              } @else {
                <div>
                  <dt>Desafío</dt>
                  <dd>{{ challengeTitle() }}</dd>
                </div>
                <div>
                  <dt>Dificultad</dt>
                  <dd>{{ DIFFICULTY_LABEL[difficulty()] }} ({{ xpPreview() }} XP)</dd>
                </div>
              }
            </dl>
          </generic-card>
          @if (!canCreate()) {
            <generic-callout tone="red" title="Falta algo">
              Volvé al detalle: el nombre (3 a 80) y el desafío son obligatorios.
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('detail')">← Detalle</generic-button>
            <span class="spacer"></span>
            <generic-button variant="green" (click)="create()" [disabled]="!canCreate()">
              ✓ Crear nodo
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
export class NodeCreationWizardComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  protected readonly TYPE_LABEL = TYPE_LABEL;
  protected readonly DIFFICULTY_LABEL = DIFFICULTY_LABEL;
  protected readonly TYPE_DESCRIPTION = TYPE_DESCRIPTION;

  /** Units to choose the destination from. */
  readonly sections = input.required<Section[]>();

  /** Preselected unit (the one that opened the assistant). */
  readonly initialSectionId = input<string>('');

  /** Motor challenges of both modalities a challenge node can link to (HU-47). */
  readonly challengePool = input<ChallengePoolCatalog>(emptyChallengePoolCatalog());

  /** Node ready to save, with its unit. */
  readonly completed = output<NodeWizardResult>();

  /** The teacher closed without saving. */
  readonly cancelled = output<void>();

  /** The teacher asks to read the Motor challenge pool again after it failed (HU-47). */
  readonly retryChallengePool = output<void>();

  private readonly activeStep = signal<NodeWizardStepId>('section');
  readonly activeStepId = this.activeStep.asReadonly();
  protected readonly activeIndex = computed(() => STEPS.findIndex(s => s.id === this.activeStep()));

  readonly sectionId = signal('');
  readonly nodeType = signal<NodeType>('theory');
  readonly name = signal('');
  readonly description = signal('');
  readonly url = signal('');
  readonly challengeId = signal('');
  readonly difficulty = signal<Difficulty>('MEDIUM');
  readonly isMandatory = signal(true);

  /** Locked steps: no skipping to detail without a valid unit. */
  readonly steps = computed<WizardStep[]>(() =>
    STEPS.map(step => ({
      ...step,
      locked: step.id !== 'section' && step.id !== 'type' && !this.canLeaveSection(),
    })),
  );

  readonly sectionOptions = computed(() =>
    this.sections().map(s => ({ value: s.id, label: s.name })),
  );

  readonly sectionName = computed(
    () => this.sections().find(s => s.id === this.sectionId())?.name ?? '—',
  );

  readonly sectionError = computed(() =>
    this.sections().length > 0 && !this.sectionId() ? 'Elegí la unidad destino.' : '',
  );

  readonly typeOptions = computed(() =>
    SELECTABLE_TYPES.map(t => ({
      value: t,
      label: TYPE_LABEL[t],
      description: TYPE_DESCRIPTION[t],
    })),
  );

  /** String bridge of the radio with the type union. */
  get nodeTypeValue(): string {
    return this.nodeType();
  }
  set nodeTypeValue(value: string | undefined) {
    if (
      value === 'theory' ||
      value === 'theoretical-challenge' ||
      value === 'practical-challenge'
    ) {
      // A challenge belongs to one modality: changing the type drops the chosen one (HU-47).
      if (value !== this.nodeType()) this.challengeId.set('');
      this.nodeType.set(value);
    }
  }

  readonly isTheory = computed(() => this.nodeType() === 'theory');
  readonly isChallenge = computed(() => !this.isTheory());

  readonly nameError = computed(() => {
    const length = this.name().trim().length;
    if (length === 0) return '';
    if (length < NAME_MIN || length > NAME_MAX)
      return `Entre ${NAME_MIN} y ${NAME_MAX} caracteres.`;
    return '';
  });

  readonly challengeError = computed(() => {
    this.i18n.lang();
    return this.isChallenge() && !this.challengeId().trim()
      ? this.i18n.t('challengePool.required')
      : '';
  });

  /** Modality of the Motor catalog the current node type reads (HU-47). */
  readonly challengePoolType = computed<ChallengePoolType | undefined>(() =>
    challengePoolTypeOf(this.nodeType()),
  );

  /** Loading/empty/error/ready state of the pool for the current node type (HU-47). */
  readonly challengePoolChoices = computed<ChallengePoolChoices>(() => {
    const type = this.challengePoolType();
    return type ? this.challengePool()[type] : { status: 'empty', challenges: [] };
  });

  /** Options of the challenge selector: the challenges of the current modality (HU-47). */
  readonly challengeOptions = computed<GenericSelectOption[]>(() =>
    this.challengePoolChoices().challenges.map(challenge => ({
      value: challenge.challengeId,
      label: challenge.title || challenge.challengeId,
    })),
  );

  /** Title of the chosen challenge, for the review step. */
  readonly challengeTitle = computed(
    () =>
      this.challengeOptions().find(option => option.value === this.challengeId())?.label ??
      this.challengeId(),
  );

  readonly difficultyOptions = computed(() =>
    DIFFICULTIES.map(d => ({
      value: d,
      label: `${DIFFICULTY_LABEL[d]} · ${XP_BY_DIFFICULTY[d]} XP`,
    })),
  );

  get difficultyValue(): string {
    return this.difficulty();
  }
  set difficultyValue(value: string | undefined) {
    if (value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') this.difficulty.set(value);
  }

  readonly xpPreview = computed(() => XP_BY_DIFFICULTY[this.difficulty()]);

  readonly canLeaveSection = computed(
    () => this.sections().length === 0 || this.sectionId() !== '',
  );

  readonly canLeaveDetail = computed(
    () =>
      this.name().trim().length >= NAME_MIN &&
      this.name().trim().length <= NAME_MAX &&
      (!this.isChallenge() || this.challengeId().trim() !== ''),
  );

  readonly canCreate = computed(() => this.canLeaveSection() && this.canLeaveDetail());

  ngOnInit(): void {
    if (this.initialSectionId()) this.sectionId.set(this.initialSectionId());
  }

  /** Click on a stepper step: only backwards or to unlocked steps. */
  onStepClick(index: number): void {
    const step = STEPS[index];
    if (!step) return;
    if (index <= this.activeIndex()) {
      this.activeStep.set(step.id);
      return;
    }
    if (step.id === 'type' || (step.id === 'detail' && this.canLeaveSection())) {
      this.activeStep.set(step.id);
    }
    if (step.id === 'review' && this.canCreate()) this.activeStep.set(step.id);
  }

  /** Advance following each step rules. */
  goToStep(step: NodeWizardStepId): void {
    if (step === 'type' || step === 'section') {
      this.activeStep.set(step);
      return;
    }
    if (step === 'detail' && this.canLeaveSection()) this.activeStep.set(step);
    if (step === 'review' && this.canCreate()) this.activeStep.set(step);
  }

  /** Emits the node with the same editor mapping (D10: one retry). */
  create(): void {
    if (!this.canCreate()) return;
    const type = this.nodeType();
    const theory = type === 'theory';
    const name = this.name().trim();
    const description = this.description().trim() || undefined;
    const node: NewActivity = {
      name,
      type,
      isMandatory: theory ? this.isMandatory() : true,
      allowedRetries: 1,
      description,
      difficulty: theory ? undefined : this.difficulty(),
      resourceUrl: theory ? this.url().trim() || undefined : undefined,
      challengeId: theory ? undefined : this.challengeId().trim() || undefined,
    };
    this.completed.emit({ sectionId: this.sectionId(), node });
  }
}
