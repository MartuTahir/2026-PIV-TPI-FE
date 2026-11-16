import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDataDiff,
  GenericInput,
  GenericSelect,
  GenericTextarea,
  GenericTitle,
  type GenericSelectOption,
  type Tone,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { Floor, PrivacyScope, Term } from '../../../data-access/privacy.models';
import { draftRequirements } from '../../../data-access/retention-floors';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { RetentionEntryEditorComponent } from '../../../ui/retention-entry-editor/retention-entry-editor.component';
import { dataKeyCategory, dataKeyName, formatDays } from '../../../data-access/data-keys';
import { TermCategoriesLegendComponent } from '../../../ui/term-categories-legend/term-categories-legend.component';
import { safeValue } from '../../../data-access/safe-value';

/**
 * Retention template of the institution (or of the platform): the published one, a draft with the
 * differences, floors checked here too, and the second approval a C term below the recommended value
 * needs. The platform console also edits the floors. Publishing asks the double confirmation.
 */
@Component({
  selector: 'app-privacy-templates-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDataDiff,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericTitle,
    RetentionEntryEditorComponent,
    TPipe,
    TermCategoriesLegendComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (template.error()) {
      <app-error-state
        [description]="'privacy.templates.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="template.reload()"
      />
    } @else if (current(); as tpl) {
      <header class="head">
        <generic-title [level]="3">{{ 'privacy.templates.current' | t }}</generic-title>
        <generic-badge [tone]="statusTone(tpl.status)">
          {{ 'privacy.templates.status.' + tpl.status | t }}
          @if (tpl.version !== null) {
            · v{{ tpl.version }}
          }
        </generic-badge>
      </header>
      @if (tpl.status === 'DEFAULTS') {
        <generic-callout tone="info">{{ 'privacy.templates.defaultsNote' | t }}</generic-callout>
      }

      @if (tpl.needsSecondApproval) {
        <generic-callout tone="warning">
          {{ 'privacy.templates.secondApproval' | t }}
        </generic-callout>
      }

      <app-term-categories-legend />

      <app-retention-entry-editor
        [terms]="draft()"
        [floors]="floors()"
        [readonly]="!canWrite()"
        (termsChange)="draft.set($event)"
      />

      @if (dirty()) {
        <generic-title [level]="3">{{ 'privacy.templates.changes' | t }}</generic-title>
        <generic-data-diff
          [before]="before()"
          [after]="after()"
          [caption]="'privacy.templates.changes' | t"
          mode="table"
          [onlyDifferences]="true"
        />
        <generic-textarea
          [label]="'privacy.templates.justification' | t"
          [required]="needsJustification()"
          [rows]="2"
          [maxLength]="2000"
          [hint]="'privacy.templates.justificationHint' | t"
          [value]="justification()"
          (valueChange)="justification.set($event)"
        />
      }

      <div class="actions">
        @if (saveReason()) {
          <p class="save-hint">{{ saveReason() }}</p>
        }
        <generic-button variant="secondary" [disabled]="!canSave()" (click)="saveDraft()">
          {{ 'privacy.templates.saveDraft' | t }}
        </generic-button>
        @if (tpl.status === 'PENDING_APPROVAL') {
          <generic-button variant="secondary" [disabled]="!canWrite()" (click)="approve()">
            {{ 'privacy.templates.approve' | t }}
          </generic-button>
        }
        @if (tpl.status === 'DRAFT' || tpl.status === 'APPROVED') {
          <generic-button variant="primary" [disabled]="!canWrite()" (click)="publish()">
            {{ 'privacy.templates.publish' | t }}
          </generic-button>
        }
      </div>
      <!-- TODO(PR 3): the version history is not in the contract yet. -->
    }

    <section class="versions" aria-labelledby="privacy-versions-title">
      <generic-title id="privacy-versions-title" [level]="3">
        {{ 'privacy.templates.versions.title' | t }}
      </generic-title>
      @if (versions.error()) {
        <generic-callout tone="danger">{{ 'privacy.templates.loadError' | t }}</generic-callout>
      } @else if ((versions.value() ?? []).length < 2) {
        <p class="lead">{{ 'privacy.templates.versions.single' | t }}</p>
      } @else {
        <p class="lead">{{ 'privacy.templates.versions.lead' | t }}</p>
        <ul class="version-list">
          @for (version of versionRows(); track version.number) {
            <li>
              <generic-badge [tone]="version.current ? 'success' : 'neutral'">
                v{{ version.number }} · {{ 'privacy.templates.status.' + version.status | t }}
              </generic-badge>
              @if (version.when) {
                <span class="when">{{ version.when }}</span>
              }
            </li>
          }
        </ul>
        <div class="compare">
          <generic-select
            [label]="'privacy.templates.versions.from' | t"
            [placeholder]="'privacy.choose' | t"
            [options]="versionOptions()"
            [value]="fromVersion()"
            (valueChange)="fromVersion.set($event)"
          />
          <generic-select
            [label]="'privacy.templates.versions.to' | t"
            [placeholder]="'privacy.choose' | t"
            [options]="versionOptions()"
            [value]="toVersion()"
            (valueChange)="toVersion.set($event)"
          />
        </div>
        @if (diff.error()) {
          <generic-callout tone="danger">
            {{ 'privacy.templates.versions.diffFailed' | t }}
          </generic-callout>
        } @else if (diff.value()) {
          <generic-data-diff
            [before]="diffBefore()"
            [after]="diffAfter()"
            [caption]="'privacy.templates.versions.diffCaption' | t"
            mode="table"
            [onlyDifferences]="true"
          />
        }
      }
    </section>

    @if (scope() === 'platform') {
      <section class="floors" aria-labelledby="privacy-floors-title">
        <generic-title id="privacy-floors-title" [level]="3">
          {{ 'privacy.templates.floors.title' | t }}
        </generic-title>
        <p class="lead">{{ 'privacy.templates.floors.lead' | t }}</p>
        @for (floor of floorDraft(); track floor.category) {
          <div class="floor">
            <strong>
              {{ 'privacy.categories.' + floor.category + '.name' | t }} · {{ floor.category }}
            </strong>
            @if (floor.category === 'A') {
              <span class="locked floor-locked">
                {{ 'privacy.templates.immediateLocked' | t }}
              </span>
            } @else {
              <generic-input
                type="number"
                [label]="'privacy.templates.floors.min' | t"
                [value]="text(floor.minDays)"
                (valueChange)="setFloor(floor.category, 'minDays', $event)"
              />
              <generic-input
                type="number"
                [label]="'privacy.templates.floors.recommended' | t"
                [value]="text(floor.recommendedDays)"
                (valueChange)="setFloor(floor.category, 'recommendedDays', $event)"
              />
            }
          </div>
        }
        <div class="actions">
          <generic-button variant="primary" [disabled]="!canWriteFloors()" (click)="saveFloors()">
            {{ 'privacy.templates.floors.save' | t }}
          </generic-button>
        </div>
      </section>
    }

    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './templates-tab.component.css',
})
export class TemplatesTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();

  protected readonly template = this.api.templateResource(this.scope);
  protected readonly versions = this.api.templateVersionsResource(this.scope);
  protected readonly fromVersion = signal('');
  protected readonly toVersion = signal('');
  protected readonly diff = this.api.templateDiffResource(this.scope, () => {
    const from = Number(this.fromVersion());
    const to = Number(this.toVersion());
    return from > 0 && to > 0 && from !== to ? { from, to } : null;
  });
  protected readonly versionOptions = computed<GenericSelectOption[]>(() =>
    (safeValue(this.versions) ?? []).map(version => ({
      value: String(version.version),
      label: `v${version.version}`,
    })),
  );
  protected readonly versionRows = computed(() => {
    this.i18n.lang();
    return (safeValue(this.versions) ?? []).map(version => ({
      number: version.version,
      status: version.status,
      current: version.status === 'PUBLISHED',
      when: version.publishedAt
        ? new Date(version.publishedAt).toLocaleString(this.i18n.locale(), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })
        : '',
    }));
  });
  protected readonly diffBefore = computed(() => this.diffSide('from'));
  protected readonly diffAfter = computed(() => this.diffSide('to'));

  private diffSide(side: 'from' | 'to'): Record<string, unknown> {
    this.i18n.lang();
    return Object.fromEntries(
      Object.entries(safeValue(this.diff)?.changes ?? {}).map(([key, change]) => [
        dataKeyName(this.i18n, key),
        change[side],
      ]),
    );
  }
  private readonly floorsResource = this.api.floorsResource(this.scope);

  protected readonly current = computed(() =>
    this.template.hasValue() ? this.template.value() : undefined,
  );
  /** A resource that failed has no value to read: no floors known is the same as none published. */
  protected readonly floors = computed<readonly Floor[]>(() =>
    this.floorsResource.hasValue() ? (this.floorsResource.value() ?? []) : [],
  );
  protected readonly draft = signal<readonly Term[]>([]);
  protected readonly justification = signal('');
  protected readonly floorDraft = signal<readonly Floor[]>([]);

  protected readonly canWrite = computed(() =>
    this.permissions.can(this.scope() === 'platform' ? 'writePlatformRetention' : 'writeRetention'),
  );
  protected readonly canWriteFloors = computed(() =>
    this.permissions.can('writePlatformRetention'),
  );
  protected readonly before = computed(() => this.toMap(this.current()?.terms ?? []));
  protected readonly after = computed(() => this.toMap(this.draft()));
  protected readonly requirements = computed(() =>
    draftRequirements(this.draft(), this.current()?.terms ?? [], this.floors()),
  );
  protected readonly dirty = computed(() => this.requirements().changed.length > 0);
  protected readonly needsJustification = computed(
    () => this.requirements().justification !== null,
  );
  protected readonly canSave = computed(
    () => this.saveReason() === '' && this.canWrite() && this.dirty(),
  );
  /** Why "Guardar borrador" is grey, in the words of the rule, or nothing when it can save. */
  protected readonly saveReason = computed(() => {
    this.i18n.lang();
    if (!this.canWrite()) return this.i18n.t('privacy.templates.reasons.noPermission');
    if (!this.dirty()) return this.i18n.t('privacy.templates.reasons.noChanges');
    const { blocking, justification } = this.requirements();
    const first = blocking[0];
    if (first) {
      const name = dataKeyName(this.i18n, first.dataKey);
      if (first.issue === 'BELOW_FLOOR') {
        const term = this.draft().find(item => item.dataKey === first.dataKey);
        const floor = this.floors().find(
          item => String(item.category) === dataKeyCategory(term ?? first),
        );
        return this.i18n.t('privacy.templates.reasons.belowFloor', {
          name,
          min: formatDays(this.i18n, floor?.minDays ?? 1),
        });
      }
      return this.i18n.t('privacy.templates.reasons.zero', { name });
    }
    if (justification && this.justification().trim().length === 0) {
      return this.i18n.t(`privacy.templates.reasons.justify.${justification}`);
    }
    return '';
  });

  protected statusTone(status: string): Tone {
    return status === 'PUBLISHED' ? 'success' : status === 'DEFAULTS' ? 'neutral' : 'gold';
  }

  constructor() {
    effect(() => {
      const terms = this.current()?.terms;
      untracked(() => this.draft.set(terms ?? []));
    });
    effect(() => {
      const floors = this.floorsResource.hasValue() ? this.floorsResource.value() : undefined;
      untracked(() => this.floorDraft.set(floors ?? []));
    });
  }

  private toMap(terms: readonly Term[]): Record<string, number | null> {
    this.i18n.lang();
    return Object.fromEntries(
      terms.map(term => [dataKeyName(this.i18n, term.dataKey), term.termDays ?? null]),
    );
  }

  protected text(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : String(value);
  }

  protected setFloor(
    category: string | number,
    field: 'minDays' | 'recommendedDays',
    raw: string,
  ): void {
    const value = raw.trim() === '' ? null : Math.max(0, Math.trunc(Number(raw)));
    this.floorDraft.update(list =>
      list.map(floor => (floor.category === category ? { ...floor, [field]: value } : floor)),
    );
  }

  protected saveDraft(): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t('privacy.templates.saveDraft'),
      message: this.i18n.t('privacy.templates.saveMessage'),
      successKey: 'privacy.templates.saved',
      run: confirmation =>
        this.api.saveDraft(
          scope,
          this.requirements().changed,
          this.justification().trim() || undefined,
          confirmation,
        ),
      done: () => {
        this.justification.set('');
        this.template.reload();
      },
    });
  }

  protected approve(): void {
    this.templateAction('approve');
  }

  protected publish(): void {
    this.templateAction('publish');
  }

  private templateAction(action: 'approve' | 'publish'): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t(`privacy.templates.${action}`),
      message: this.i18n.t(`privacy.templates.${action}Message`),
      confirmLabelKey: `privacy.templates.${action}`,
      successKey: `privacy.templates.${action}d`,
      run: confirmation => this.api.templateAction(scope, action, confirmation),
      done: () => this.template.reload(),
    });
  }

  protected saveFloors(): void {
    this.flow.ask({
      title: this.i18n.t('privacy.templates.floors.save'),
      message: this.i18n.t('privacy.templates.floors.message'),
      successKey: 'privacy.templates.floors.saved',
      run: confirmation => this.api.saveFloors(this.floorDraft(), confirmation),
      done: () => this.floorsResource.reload(),
    });
  }
}
