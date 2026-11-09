import { DatePipe } from '@angular/common';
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
  type GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { Floor, PrivacyScope, Term } from '../../../data-access/privacy.models';
import { validateTerms } from '../../../data-access/retention-floors';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { RetentionEntryEditorComponent } from '../../../ui/retention-entry-editor/retention-entry-editor.component';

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
    DatePipe,
    GenericTextarea,
    RetentionEntryEditorComponent,
    TPipe,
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
        <h3>{{ 'privacy.templates.title' | t }}</h3>
        <generic-badge [tone]="tpl.status === 'PUBLISHED' ? 'success' : 'gold'">
          {{ 'privacy.templates.status.' + tpl.status | t }} · v{{ tpl.version }}
        </generic-badge>
      </header>
      <p class="lead">{{ 'privacy.templates.lead' | t }}</p>

      @if (tpl.needsSecondApproval) {
        <generic-callout tone="warning">
          {{ 'privacy.templates.secondApproval' | t }}
        </generic-callout>
      }

      <app-retention-entry-editor
        [terms]="draft()"
        [floors]="floors()"
        [readonly]="!canWrite()"
        (termsChange)="draft.set($event)"
      />

      @if (dirty()) {
        <h4>{{ 'privacy.templates.changes' | t }}</h4>
        <generic-data-diff
          [before]="before()"
          [after]="after()"
          [caption]="'privacy.templates.changes' | t"
          mode="table"
          [onlyDifferences]="true"
        />
        <generic-textarea
          [label]="'privacy.templates.justification' | t"
          [rows]="2"
          [maxLength]="2000"
          [hint]="'privacy.templates.justificationHint' | t"
          [value]="justification()"
          (valueChange)="justification.set($event)"
        />
      }

      <div class="actions">
        <generic-button
          variant="secondary"
          [disabled]="!canWrite() || !dirty() || blocked()"
          (click)="saveDraft()"
        >
          {{ 'privacy.templates.saveDraft' | t }}
        </generic-button>
        @if (tpl.status === 'DRAFT') {
          <generic-button variant="secondary" [disabled]="!canWrite()" (click)="approve()">
            {{ 'privacy.templates.approve' | t }}
          </generic-button>
        }
        @if (tpl.status !== 'PUBLISHED') {
          <generic-button variant="primary" [disabled]="!canWrite()" (click)="publish()">
            {{ 'privacy.templates.publish' | t }}
          </generic-button>
        }
      </div>
      <!-- TODO(PR 3): the version history is not in the contract yet. -->
    }

    <section class="versions" aria-labelledby="privacy-versions-title">
      <h3 id="privacy-versions-title">{{ 'privacy.templates.versions.title' | t }}</h3>
      @if (versions.error()) {
        <generic-callout tone="danger">{{ 'privacy.templates.loadError' | t }}</generic-callout>
      } @else if ((versions.value() ?? []).length < 2) {
        <p class="lead">{{ 'privacy.templates.versions.single' | t }}</p>
      } @else {
        <ul class="version-list">
          @for (version of versions.value() ?? []; track version.version) {
            <li>
              <generic-badge [tone]="version.status === 'PUBLISHED' ? 'success' : 'neutral'">
                v{{ version.version }} · {{ 'privacy.templates.status.' + version.status | t }}
              </generic-badge>
              @if (version.publishedAt) {
                <span class="lead">{{ version.publishedAt | date: 'short' }}</span>
              }
            </li>
          }
        </ul>
        <div class="compare">
          <generic-select
            [label]="'privacy.templates.versions.from' | t"
            [options]="versionOptions()"
            [value]="fromVersion()"
            (valueChange)="fromVersion.set($event)"
          />
          <generic-select
            [label]="'privacy.templates.versions.to' | t"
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
        <h3 id="privacy-floors-title">{{ 'privacy.templates.floors.title' | t }}</h3>
        <p class="lead">{{ 'privacy.templates.floors.lead' | t }}</p>
        @for (floor of floorDraft(); track floor.category) {
          <div class="floor">
            <strong>{{ 'privacy.categories.' + floor.category + '.name' | t }}</strong>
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
  styles: `
    .head,
    .actions {
      display: flex;
      gap: var(--space-2, 0.5rem);
      align-items: center;
      flex-wrap: wrap;
      margin-block: var(--space-4, 1rem);
    }
    .head h3,
    .floors h3 {
      margin: 0;
    }
    .lead {
      color: var(--tpi-text-secondary);
    }
    .version-list {
      display: grid;
      gap: var(--space-2, 0.5rem);
      list-style: none;
      margin: 0 0 var(--space-3, 0.75rem);
      padding: 0;
    }
    .compare {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--space-3, 0.75rem);
      margin-bottom: var(--space-3, 0.75rem);
    }
    .floor {
      display: grid;
      grid-template-columns: 8rem repeat(2, minmax(0, 1fr));
      gap: var(--space-3, 0.75rem);
      align-items: end;
      margin-bottom: var(--space-3, 0.75rem);
    }
  `,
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
    (this.versions.value() ?? []).map(version => ({
      value: String(version.version),
      label: `v${version.version}`,
    })),
  );
  protected readonly diffBefore = computed(() => this.diffSide('from'));
  protected readonly diffAfter = computed(() => this.diffSide('to'));

  private diffSide(side: 'from' | 'to'): Record<string, unknown> {
    this.i18n.lang();
    return Object.fromEntries(
      Object.entries(this.diff.value()?.changes ?? {}).map(([key, change]) => [
        this.i18n.t(`privacy.dataKeys.${key}`),
        change[side],
      ]),
    );
  }
  private readonly floorsResource = this.api.floorsResource(this.scope);

  protected readonly current = computed(() => this.template.value());
  protected readonly floors = computed<readonly Floor[]>(() => this.floorsResource.value() ?? []);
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
  protected readonly dirty = computed(
    () => JSON.stringify(this.before()) !== JSON.stringify(this.after()),
  );
  protected readonly blocked = computed(() =>
    validateTerms(this.draft(), this.floors()).some(issue => issue.blocking),
  );

  constructor() {
    effect(() => {
      const terms = this.current()?.terms;
      untracked(() => this.draft.set(terms ?? []));
    });
    effect(() => {
      const floors = this.floorsResource.value();
      untracked(() => this.floorDraft.set(floors ?? []));
    });
  }

  private toMap(terms: readonly Term[]): Record<string, number | null> {
    this.i18n.lang();
    return Object.fromEntries(
      terms.map(term => [this.i18n.t(`privacy.dataKeys.${term.dataKey}`), term.termDays ?? null]),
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
          this.draft(),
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
