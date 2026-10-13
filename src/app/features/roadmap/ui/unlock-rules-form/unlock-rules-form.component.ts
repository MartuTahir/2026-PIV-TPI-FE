import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  prerequisiteModeOf,
  type Activity,
  type Connection,
  type PrerequisiteMode,
  type Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  firstUnitWarnings,
  nodesThatWouldCloseCycle,
  prerequisitesOf,
  type FirstUnitWarning,
} from '../../domain/unlock-rules';

/** What the teacher chose: the same shape PATCH /nodes/{nodeId}/rules expects. */
export interface UnlockRulesChange {
  mode: PrerequisiteMode;
  prerequisiteNodeIds: string[];
}

interface Candidate {
  id: string;
  name: string;
  closesCycle: boolean;
}

interface CandidateGroup {
  id: string;
  name: string;
  nodes: Candidate[];
}

/** Dictionary keys of the first unit warnings. */
const FIRST_UNIT_WARNING: Record<FirstUnitWarning, string> = {
  'first-node': 'unlockRules.firstNode',
  'first-unit-depends-on-other-unit': 'unlockRules.firstUnit',
};

/**
 * Unlock rules of one node (HU-13, T-13.4): AND/OR selector plus the list of prerequisites,
 * with contextual help and text warnings. Presentational: it only emits what the teacher chose;
 * the page saves it (`RoadmapStore.updateRules`) and passes back the server error, if any.
 * Its draft resets to the saved rules whenever the node or the graph changes.
 */
@Component({
  selector: 'app-unlock-rules-form',
  standalone: true,
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rules" [attr.aria-labelledby]="'rules-title-' + node().id">
      <h3 class="rules-title" [id]="'rules-title-' + node().id">{{ 'unlockRules.title' | t }}</h3>
      <p class="hint">{{ 'unlockRules.hint' | t }}</p>

      <fieldset class="box">
        <legend>{{ 'unlockRules.howMany' | t }}</legend>
        <label class="option">
          <input
            type="radio"
            [name]="'rules-mode-' + node().id"
            value="AND"
            [checked]="mode() === 'AND'"
            (change)="mode.set('AND')"
          />
          <span>
            <strong>{{ 'unlockRules.allName' | t }}</strong>
            {{ 'unlockRules.allDesc' | t }}
          </span>
        </label>
        <label class="option">
          <input
            type="radio"
            [name]="'rules-mode-' + node().id"
            value="OR"
            [checked]="mode() === 'OR'"
            (change)="mode.set('OR')"
          />
          <span>
            <strong>{{ 'unlockRules.anyName' | t }}</strong>
            {{ 'unlockRules.anyDesc' | t }}
          </span>
        </label>
      </fieldset>

      <fieldset class="box">
        <legend>{{ 'unlockRules.prerequisites' | t }}</legend>
        @for (group of groups(); track group.id) {
          <p class="group">{{ group.name }}</p>
          @for (candidate of group.nodes; track candidate.id) {
            <label class="option" [class.off]="candidate.closesCycle">
              <input
                type="checkbox"
                [checked]="isSelected(candidate.id)"
                [disabled]="candidate.closesCycle"
                (change)="toggle(candidate.id, $event)"
              />
              <span>
                {{ candidate.name }}
                @if (candidate.closesCycle) {
                  <em>{{ 'unlockRules.closesCycle' | t }}</em>
                }
              </span>
            </label>
          }
        } @empty {
          <p class="hint">{{ 'unlockRules.noOthers' | t }}</p>
        }
      </fieldset>

      <div class="notes" role="status" aria-live="polite">
        @if (selectedIds().length === 0) {
          <p class="note">{{ 'unlockRules.none' | t }}</p>
        }
        @for (warning of warnings(); track warning) {
          <p class="note warn">⚠️ {{ warning }}</p>
        }
      </div>
      @if (error(); as message) {
        <p class="note error" role="alert">❌ {{ message }}</p>
      }

      <div class="actions">
        <generic-button variant="green" size="sm" [disabled]="!canSave()" (click)="save()">
          {{ (saving() ? 'unlockRules.saving' : 'unlockRules.save') | t }}
        </generic-button>
        <generic-button variant="ghost" size="sm" [disabled]="!canSave()" (click)="discard()">
          {{ 'unlockRules.discard' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styles: [
    `
      .rules {
        display: grid;
        gap: 0.5rem;
        margin-top: 1rem;
        padding-top: 0.75rem;
        border-top: 1px solid var(--border-subtle);
      }
      .rules-title {
        margin: 0;
        font-size: 1rem;
      }
      .hint,
      .group {
        margin: 0;
        font-size: 0.8rem;
        opacity: 0.8;
      }
      .group {
        margin-top: 0.4rem;
        font-weight: 600;
      }
      .box {
        display: grid;
        gap: 0.35rem;
        margin: 0;
        padding: 0.5rem 0.6rem;
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
      }
      legend {
        padding: 0 0.25rem;
        font-size: 0.85rem;
        font-weight: 600;
      }
      .option {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .option.off {
        cursor: not-allowed;
        opacity: 0.6;
      }
      .notes {
        display: grid;
        gap: 0.25rem;
      }
      .note {
        margin: 0;
        font-size: 0.8rem;
      }
      .warn,
      .error {
        font-weight: 600;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
    `,
  ],
})
export class UnlockRulesFormComponent {
  private readonly i18n = inject(I18nPort);

  /** Node whose rules are edited. */
  readonly node = input.required<Activity>();
  /** Sections of the course, in order: candidates are grouped by them. */
  readonly sections = input.required<Section[]>();
  /** Current prerequisite edges of the whole course. */
  readonly connections = input.required<Connection[]>();
  /** Message of the last rejected save (e.g. a cycle), shown as an alert. */
  readonly error = input<string | null>(null);
  /** True while the page is saving: blocks the buttons. */
  readonly saving = input(false);
  /** Emitted with the full rule when the teacher saves. */
  readonly saved = output<UnlockRulesChange>();

  private readonly savedMode = computed(() => prerequisiteModeOf(this.node()));
  private readonly savedIds = computed(() => prerequisitesOf(this.connections(), this.node().id));

  /** Draft mode; resets to the saved one when the node or the graph changes. */
  readonly mode = linkedSignal(() => this.savedMode());
  /** Draft prerequisites; resets to the saved ones when the node or the graph changes. */
  readonly selectedIds = linkedSignal(() => this.savedIds());

  readonly groups = computed<CandidateGroup[]>(() => {
    const nodeId = this.node().id;
    const closesCycle = nodesThatWouldCloseCycle(this.connections(), nodeId);
    return this.sections()
      .map(section => ({
        id: section.id,
        name: section.name,
        nodes: section.activities
          .filter(activity => activity.id !== nodeId)
          .map(activity => ({
            id: activity.id,
            name: activity.name,
            closesCycle: closesCycle.has(activity.id),
          })),
      }))
      .filter(group => group.nodes.length > 0);
  });

  readonly warnings = computed<string[]>(() => {
    const selected = this.selectedIds();
    this.i18n.lang();
    const warnings = firstUnitWarnings(this.sections(), this.node().id, selected).map(warning =>
      this.i18n.t(FIRST_UNIT_WARNING[warning]),
    );
    if (this.mode() === 'OR' && selected.length === 1) {
      warnings.push(this.i18n.t('unlockRules.single'));
    }
    return warnings;
  });

  readonly isDirty = computed(() => {
    const saved = new Set(this.savedIds());
    const selected = this.selectedIds();
    return (
      this.mode() !== this.savedMode() ||
      selected.length !== saved.size ||
      selected.some(id => !saved.has(id))
    );
  });

  readonly canSave = computed(() => this.isDirty() && !this.saving());

  isSelected(nodeId: string): boolean {
    return this.selectedIds().includes(nodeId);
  }

  toggle(nodeId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedIds.update(ids =>
      checked ? [...ids.filter(id => id !== nodeId), nodeId] : ids.filter(id => id !== nodeId),
    );
  }

  save(): void {
    if (!this.canSave()) return;
    // Same order as on screen (sections, then nodes), not the order they were ticked.
    const selected = new Set(this.selectedIds());
    const prerequisiteNodeIds = this.groups()
      .flatMap(group => group.nodes)
      .map(candidate => candidate.id)
      .filter(id => selected.has(id));
    this.saved.emit({ mode: this.mode(), prerequisiteNodeIds });
  }

  discard(): void {
    this.mode.set(this.savedMode());
    this.selectedIds.set(this.savedIds());
  }
}
