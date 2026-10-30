import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ModerationAdminService } from '../../data-access/moderation-admin.service';
import {
  breakerLabel,
  breakerTone,
  categoryLabel,
  routingModeLabel,
  severityLabel,
  severityTone,
} from '../../data-access/moderation-labels';
import { Severity } from '../../data-access/moderation.models';

const L = 'admin.moderation.overview';

/** One step of the moderator's tuning cycle, with the tab where it is done. */
interface WorkflowStep {
  readonly key: string;
  readonly link: string;
}

/**
 * Backoffice → Moderación → Estado (ADMIN): how the chat moderator decides right now. Which
 * policy rules, which providers answer and in which order (and whether one is cut off by its
 * breaker), and the corpus categories with their severity. It is the starting point of the
 * tuning cycle the other tabs carry out.
 */
@Component({
  selector: 'app-moderation-overview-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './moderation-overview-page.component.html',
  styleUrl: './moderation-overview-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationOverviewPageComponent {
  private readonly api = inject(ModerationAdminService);
  private readonly i18n = inject(I18nPort);

  readonly routing = this.api.routingResource();
  readonly categories = this.api.categoriesResource();
  readonly versions = this.api.versionsResource();
  readonly golden = this.api.goldenVersionsResource();
  /** One case is enough: the page also carries the current corpus version. */
  readonly corpus = this.api.casesResource(() => ({
    filter: { dataset: null, category: null, severity: null },
    page: 0,
    size: 1,
  }));

  readonly workflow: readonly WorkflowStep[] = [
    { key: 'curate', link: '/admin/llm/moderation/corpus' },
    { key: 'complete', link: '/admin/llm/moderation/policy' },
    { key: 'calibrate', link: '/admin/llm/moderation/policy' },
    { key: 'save', link: '/admin/llm/moderation/policy' },
    { key: 'exam', link: '/admin/llm/moderation/policy' },
    { key: 'activate', link: '/admin/llm/moderation/policy' },
  ];

  readonly activeVersion = computed(() => this.versions.value()?.activeVersion ?? null);
  readonly savedVersions = computed(() => this.versions.value()?.items.length ?? 0);

  readonly latestGolden = computed(() => {
    const items = this.golden.value();
    return items.length ? items.reduce((a, b) => (b.version > a.version ? b : a)) : null;
  });

  readonly calibrationCases = computed(() =>
    this.categories.value().reduce((sum, item) => sum + item.calibrationCases, 0),
  );

  readonly routingMode = computed(() => {
    const mode = this.routing.value()?.routingMode;
    return mode ? routingModeLabel(this.i18n, mode, true) : '';
  });

  readonly routingDetail = computed(() => {
    const mode = this.routing.value()?.routingMode;
    return mode ? routingModeLabel(this.i18n, mode) : '';
  });

  readonly providerColumns = computed<GenericTableColumn[]>(() => [
    { key: 'position', header: this.i18n.t(`${L}.providers.position`), width: '5rem' },
    { key: 'provider', header: this.i18n.t(`${L}.providers.provider`) },
    { key: 'model', header: this.i18n.t(`${L}.providers.model`), priority: 'secondary' },
    { key: 'role', header: this.i18n.t(`${L}.providers.role`) },
    { key: 'breaker', header: this.i18n.t(`${L}.providers.breaker`) },
    { key: 'timeout', header: this.i18n.t(`${L}.providers.timeout`), priority: 'secondary' },
  ]);

  readonly providerRows = computed<GenericTableRow[]>(() =>
    (this.routing.value()?.providers ?? [])
      .slice()
      .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
      .map(provider => ({
        id: provider.provider,
        position: provider.position ?? '—',
        provider: provider.provider,
        model: provider.model ?? '—',
        role: provider.deciding,
        registered: provider.registered,
        breaker: provider.breaker,
        timeout:
          provider.timeoutMs !== null
            ? this.i18n.t(`${L}.providers.timeoutMs`, { ms: provider.timeoutMs })
            : this.i18n.t(`${L}.providers.timeoutDefault`),
      })),
  );

  readonly categoryColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t(`${L}.categories.name`) },
    { key: 'severity', header: this.i18n.t(`${L}.categories.severity`) },
    { key: 'blocks', header: this.i18n.t(`${L}.categories.blocks`) },
    { key: 'calibration', header: this.i18n.t(`${L}.categories.calibration`), align: 'right' },
    { key: 'golden', header: this.i18n.t(`${L}.categories.golden`), align: 'right' },
  ]);

  readonly categoryRows = computed<GenericTableRow[]>(() =>
    this.categories
      .value()
      .slice()
      .sort((a, b) => rank(b.severity) - rank(a.severity) || a.category.localeCompare(b.category))
      .map(item => ({
        id: item.category,
        name: categoryLabel(this.i18n, item.category),
        code: item.category,
        severity: item.severity,
        isProtected: item.isProtected,
        blocks: item.severity !== 'LOW',
        calibration: item.calibrationCases,
        golden: item.goldenCases,
      })),
  );

  severityText(value: unknown): string {
    return severityLabel(this.i18n, value as Severity);
  }

  severityToneOf(value: unknown): Tone {
    return severityTone(value as Severity);
  }

  breakerText(value: unknown): string {
    return breakerLabel(this.i18n, (value as string | null) ?? null);
  }

  breakerToneOf(value: unknown): Tone {
    return breakerTone((value as string | null) ?? null);
  }

  reloadAll(): void {
    this.routing.reload();
    this.categories.reload();
    this.versions.reload();
    this.golden.reload();
    this.corpus.reload();
  }
}

function rank(severity: Severity): number {
  return severity === 'HIGH' ? 2 : severity === 'MEDIUM' ? 1 : 0;
}
