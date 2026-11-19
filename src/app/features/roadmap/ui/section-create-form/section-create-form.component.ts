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
  GenericCheckbox,
  GenericConfirmModal,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericTextarea,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { Biome } from '../../data-access/roadmap/biomes';
import type {
  NewSection,
  PrerequisiteMode,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import type { RuleCandidate } from '../../domain/unlock-rules';
import { BIOME_LABEL } from '../labels';

export interface SectionCreateResult {
  section: NewSection;
  position: string;
  ruleIds: string[];
  ruleMode: PrerequisiteMode;
}

@Component({
  selector: 'app-section-create-form',
  imports: [
    GenericButton,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-drawer
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      size="lg"
      [title]="'nodeWizard.title' | t"
      [subtitle]="'nodeWizard.subtitle' | t"
      [confirmClose]="true"
      (closeRequested)="requestCancel()"
    >
      <div class="pane">
        <h3>{{ 'nodeWizard.sectionFormTitle' | t }}</h3>
        <generic-input
          [label]="'nodeWizard.sectionName' | t"
          [placeholder]="'nodeWizard.sectionNamePlaceholder' | t"
          [(value)]="newSectionName"
          [error]="sectionNameError()"
        />

        <generic-textarea
          [label]="'nodeWizard.sectionDescription' | t"
          [placeholder]="'nodeWizard.sectionDescriptionPlaceholder' | t"
          [rows]="2"
          [(value)]="newSectionDescription"
        />
        <generic-select
          [label]="'nodeWizard.sectionBiome' | t"
          [options]="biomeOptions()"
          [(value)]="sectionBiomeValue"
        />
        <generic-input
          [label]="'nodeWizard.sectionXp' | t"
          type="number"
          inputmode="numeric"
          [(value)]="sectionXpValue"
        />
        @if (sections().length > 0) {
          <generic-select
            [label]="'nodeWizard.sectionPosition' | t"
            [hint]="'nodeWizard.sectionPositionHint' | t"
            [options]="sectionPositionOptions()"
            [(value)]="sectionPositionValue"
          />
        }
        <fieldset class="rules-field">
          <legend>{{ 'nodeWizard.sectionRules' | t }}</legend>
          <p class="field-hint">{{ 'nodeWizard.sectionRulesHint' | t }}</p>
          @for (candidate of sectionRuleCandidates(); track candidate.id) {
            <generic-checkbox
              [label]="candidate.name"
              [disabled]="candidate.blocked"
              [checked]="ruleSelected(candidate.id)"
              (checkedChange)="toggleRule(candidate.id, $event)"
            />
          }
          @if (ruleModeApplies()) {
            <generic-select
              [label]="'rulesWizard.modeQuestion' | t"
              [options]="ruleModeOptions()"
              [(value)]="ruleModeValue"
            />
          }
        </fieldset>
      </div>
      <div class="actions">
        <generic-button variant="quiet" (click)="requestCancel()">
          {{ 'common.actions.close' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          (click)="createSection()"
          [disabled]="!canCreateSection() || saving()"
        >
          {{ 'nodeWizard.createSection' | t }}
        </generic-button>
      </div>
    </generic-drawer>
    <generic-confirm-modal
      [open]="discardConfirmationOpen()"
      [title]="'nodeWizard.discard.title' | t"
      [message]="'nodeWizard.discard.message' | t"
      [confirmLabel]="'nodeWizard.discard.confirm' | t"
      [cancelLabel]="'nodeWizard.discard.cancel' | t"
      (confirmed)="cancelled.emit()"
      (cancelled)="discardConfirmationOpen.set(false)"
    />
  `,
  styles: `
    .pane {
      display: grid;
      gap: var(--space-3);
      margin-top: var(--space-4);
    }
    .actions {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .rules-field {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
    }
    .field-hint {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
  `,
})
export class SectionCreateFormComponent {
  private readonly i18n = inject(I18nPort);
  readonly discardConfirmationOpen = signal(false);
  requestCancel(): void {
    if (
      this.newSectionName().trim() ||
      this.newSectionDescription().trim() ||
      this.ruleIds().length ||
      this.sectionXp() ||
      this.sectionBiome() !== 'Forest' ||
      this.sectionPosition() !== '__end'
    )
      this.discardConfirmationOpen.set(true);
    else this.cancelled.emit();
  }
  readonly sections = input.required<Section[]>();
  readonly saving = input(false);
  readonly cancelled = output<void>();
  readonly sectionCompleted = output<SectionCreateResult>();
  readonly newSectionName = signal('');
  readonly newSectionDescription = signal('');
  readonly sectionBiome = signal<Biome>('Forest');
  readonly sectionXp = signal(0);
  readonly sectionPosition = signal('__end');
  readonly ruleIds = signal<string[]>([]);
  readonly ruleMode = signal<PrerequisiteMode>('AND');
  /** Biomes the new unit can choose, with their icon. */
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(biome => ({
      value: biome,
      label: this.i18n.t(BIOME_LABEL[biome].label),
    }));
  });

  get sectionBiomeValue(): string {
    return this.sectionBiome();
  }
  set sectionBiomeValue(value: string) {
    if (value in BIOME_LABEL) this.sectionBiome.set(value as Biome);
  }

  get sectionXpValue(): string {
    return String(this.sectionXp());
  }
  set sectionXpValue(value: string) {
    this.sectionXp.set(Math.max(0, Math.floor(Number(value) || 0)));
  }

  /** Where the new unit goes in the course: start, after an existing unit, or the end. */
  readonly sectionPositionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const units = this.sections();
    const last = units.at(-1);
    // "After the last unit" is the end of the course: offered once, as the end
    return [
      { value: '__start', label: this.i18n.t('nodeWizard.sectionPositionStart') },
      ...units.slice(0, -1).map(section => ({
        value: section.id,
        label: this.i18n.t('nodeWizard.sectionPositionAfter', { name: section.name }),
      })),
      ...(last
        ? [
            {
              value: '__end',
              label: this.i18n.t('nodeWizard.sectionPositionEnd', { name: last.name }),
            },
          ]
        : []),
    ];
  });

  /** String bridge of the position selector with the position key. */
  get sectionPositionValue(): string {
    return this.sectionPosition();
  }
  set sectionPositionValue(value: string | undefined) {
    if (value) this.sectionPosition.set(value);
  }

  /** Units the new one can require as prerequisites (all existing units of the course). */
  readonly sectionRuleCandidates = computed<RuleCandidate[]>(() => {
    this.i18n.lang();
    return this.sections().map(section => ({
      id: section.id,
      name: section.name,
      blocked: false,
    }));
  });

  /** All/any only means something with two or more prerequisites. */
  readonly ruleModeApplies = computed(() => this.ruleIds().length >= 2);

  readonly ruleModeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'AND', label: this.i18n.t('rulesWizard.modeAll') },
      { value: 'OR', label: this.i18n.t('rulesWizard.modeAny') },
    ];
  });

  /** String bridge of the mode selector with the union. */
  get ruleModeValue(): string {
    return this.ruleMode();
  }
  set ruleModeValue(value: string | undefined) {
    if (value === 'AND' || value === 'OR') this.ruleMode.set(value);
  }

  /** Whether a candidate is ticked as a prerequisite of the new unit. */
  ruleSelected(id: string): boolean {
    return this.ruleIds().includes(id);
  }

  /** Ticks or unticks a prerequisite candidate. */
  toggleRule(id: string, checked: boolean): void {
    const current = this.ruleIds();
    this.ruleIds.set(checked ? [...new Set([...current, id])] : current.filter(x => x !== id));
  }

  readonly sectionNameError = computed(() => {
    const length = this.newSectionName().trim().length;
    if (length === 0) return '';
    this.i18n.lang();
    return length < 3 || length > 80
      ? this.i18n.t('nodeWizard.nameRange', { min: 3, max: 80 })
      : '';
  });

  readonly canCreateSection = computed(() => {
    const length = this.newSectionName().trim().length;
    return length >= 3 && length <= 80;
  });

  createSection(): void {
    if (!this.canCreateSection() || this.saving()) return;
    this.sectionCompleted.emit({
      section: {
        name: this.newSectionName().trim(),
        xpThreshold: this.sectionXp(),
        biome: this.sectionBiome(),
        description: this.newSectionDescription().trim() || undefined,
      },
      position: this.sectionPosition(),
      ruleIds: this.ruleIds(),
      ruleMode: this.ruleModeApplies() ? this.ruleMode() : 'AND',
    });
  }
}
