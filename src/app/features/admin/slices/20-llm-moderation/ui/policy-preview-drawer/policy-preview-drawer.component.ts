import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericProgress,
  GenericSkeleton,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { percent } from '../../data-access/moderation-labels';
import { PolicyPreview, PolicyVersion, ProviderExam } from '../../data-access/moderation.models';

const L = 'admin.moderation.preview';

/** Share of what must be blocked that a deciding provider has to block (llm-service rule). */
export const EXAM_TARGET_PERCENT = 90;

/**
 * The exam of one policy version against the golden set, beside the versions list: what changes
 * against the ruling policy, how much each provider blocks of what must be blocked, which cases
 * it blocks by mistake and which it lets through (named by reference, never by their text), and
 * whether the version meets the target. Activating or rolling back starts here, so nobody
 * switches the moderator without seeing its exam first.
 */
@Component({
  selector: 'app-policy-preview-drawer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDrawer,
    GenericProgress,
    GenericSkeleton,
    GenericTable,
    OverlayFocusDirective,
    RouterLink,
    TPipe,
  ],
  templateUrl: './policy-preview-drawer.component.html',
  styleUrl: './policy-preview-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PolicyPreviewDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly version = input.required<PolicyVersion>();
  readonly preview = input<PolicyPreview | null>(null);
  readonly loading = input(false);
  /** Why the preview could not be built, in plain language. */
  readonly error = input<string | null>(null);
  /** Providers missing stored answers, when that is why it failed. */
  readonly missing = input<Readonly<Record<string, number>> | null>(null);
  readonly activeVersion = input<number | null>(null);
  readonly canActivate = input(false);

  readonly closed = output<void>();
  readonly retried = output<void>();
  readonly activateRequested = output<void>();

  readonly target = EXAM_TARGET_PERCENT;

  readonly isActive = computed(() => this.activeVersion() === this.version().version);
  readonly isRollback = computed(() => {
    const active = this.activeVersion();
    return active !== null && this.version().version < active;
  });

  readonly title = computed(() => this.i18n.t(`${L}.title`, { version: this.version().version }));

  readonly subtitle = computed(() => {
    const preview = this.preview();
    if (preview) return this.i18n.t(`${L}.subtitle`, { golden: preview.goldenVersion });
    return this.i18n.t(this.error() ? `${L}.subtitleFailed` : `${L}.subtitleLoading`);
  });

  readonly missingList = computed(() =>
    Object.entries(this.missing() ?? {}).map(([provider, count]) => ({ provider, count })),
  );

  readonly diffColumns = computed<GenericTableColumn[]>(() => [
    { key: 'kind', header: this.i18n.t(`${L}.diff.kind`) },
    { key: 'key', header: this.i18n.t(`${L}.diff.key`) },
    { key: 'from', header: this.i18n.t(`${L}.diff.from`) },
    { key: 'to', header: this.i18n.t(`${L}.diff.to`) },
  ]);

  readonly diffRows = computed<GenericTableRow[]>(() =>
    (this.preview()?.diff ?? []).map((change, i) => ({
      id: String(i),
      kind: this.i18n.t(`${L}.diff.kinds.${change.kind}`),
      key: change.key,
      from: change.from ?? '—',
      to: change.to ?? '—',
    })),
  );

  readonly exams = computed(() =>
    (this.preview()?.exams ?? [])
      .slice()
      .sort((a, b) => Number(b.decides) - Number(a.decides))
      .map(exam => ({
        ...exam,
        rate: percent(exam.blocked, exam.blocking),
        passes:
          exam.blocking > 0 &&
          percent(exam.blocked, exam.blocking) >= EXAM_TARGET_PERCENT &&
          exam.falsePositives.length === 0,
      })),
  );

  examTone(exam: ProviderExam & { passes: boolean }): 'success' | 'danger' {
    return exam.passes ? 'success' : 'danger';
  }
}
