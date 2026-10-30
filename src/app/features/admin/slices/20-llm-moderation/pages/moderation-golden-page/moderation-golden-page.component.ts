import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ExportService } from '../../../../../../core/services/export.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ModerationAdminService } from '../../data-access/moderation-admin.service';
import { errorText } from '../../data-access/moderation-errors';
import { severityLabel, shortActor } from '../../data-access/moderation-labels';
import { CaseDraft } from '../../data-access/moderation.models';
import { CorpusCaseDrawerComponent } from '../../ui/corpus-case-drawer/corpus-case-drawer.component';

const L = 'admin.moderation.golden';

/** llm-service stores severities in Spanish (`ModerationSeverity`); the wire uses English. */
const STORED_SEVERITY: Readonly<Record<string, string>> = {
  BAJA: 'LOW',
  MEDIA: 'MEDIUM',
  ALTA: 'HIGH',
};

/**
 * Backoffice → Moderación → Golden (ADMIN): the exam every policy version is measured with. It is
 * append-only: a case can be added (with a reason), never edited or deleted, and each addition
 * makes a new golden version. A policy version keeps the golden version it was saved with, so a
 * new exam case does not silently change old results. Messages already in the calibration set
 * are rejected, so nobody can tune the policy to pass the exam.
 */
@Component({
  selector: 'app-moderation-golden-page',
  imports: [
    AppDateTimePipe,
    CorpusCaseDrawerComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './moderation-golden-page.component.html',
  styleUrl: './moderation-golden-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationGoldenPageComponent {
  private readonly api = inject(ModerationAdminService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly exporter = inject(ExportService);
  private readonly permissions = inject(PermissionsService);

  readonly canEdit = computed(() => this.permissions.can('manageAiModeration'));

  readonly versions = this.api.goldenVersionsResource();
  readonly categories = this.api.categoriesResource();

  readonly adding = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly exporting = signal(false);

  /** Newest first, with the actor shortened. */
  readonly items = computed(() =>
    this.versions
      .value()
      .slice()
      .sort((a, b) => b.version - a.version)
      .map(item => ({ ...item, actorShort: shortActor(item.actor) })),
  );

  readonly latest = computed(() => this.items()[0] ?? null);

  /**
   * @param value severity of a golden change, in the stored (`BAJA`) or wire (`LOW`) spelling
   * @returns the severity for people, or a dash when the case entered or left
   */
  changeValue(value: string | null): string {
    if (!value) return '—';
    const wire = STORED_SEVERITY[value] ?? value;
    return wire === 'LOW' || wire === 'MEDIUM' || wire === 'HIGH'
      ? severityLabel(this.i18n, wire)
      : value;
  }

  changeKind(kind: string): string {
    const key = `${L}.changeKinds.${kind}`;
    return this.i18n.has(key) ? this.i18n.t(key) : kind;
  }

  openAdd(): void {
    this.error.set(null);
    this.adding.set(true);
  }

  closeAdd(): void {
    if (!this.busy()) this.adding.set(false);
  }

  add(draft: CaseDraft): void {
    const category = this.categories.value().find(item => item.category === draft.category);
    if (!category || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.addGoldenCase(draft, category.severity).subscribe({
      next: written => {
        this.busy.set(false);
        this.adding.set(false);
        this.toast.success(
          this.i18n.t(`${L}.toast.added`, {
            ref: written.corpusCase.caseRef,
            version: written.goldenVersion,
          }),
          this.i18n.t(`${L}.toast.addedDetail`),
        );
        this.versions.reload();
        this.categories.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(this.i18n, error));
      },
    });
  }

  export(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.api.exportCorpus('GOLDEN').subscribe({
      next: blob => {
        this.exporting.set(false);
        this.exporter.saveBlob(blob, 'golden.jsonl');
      },
      error: (error: unknown) => {
        this.exporting.set(false);
        this.toast.error(
          this.i18n.t('admin.moderation.corpus.toast.exportFailed'),
          errorText(this.i18n, error),
        );
      },
    });
  }
}
