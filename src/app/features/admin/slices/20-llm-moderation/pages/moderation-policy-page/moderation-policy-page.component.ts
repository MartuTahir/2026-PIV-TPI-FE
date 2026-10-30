import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { AppDateTimePipe } from '../../../../../../core/format';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ModerationAdminService } from '../../data-access/moderation-admin.service';
import { errorCode, errorText } from '../../data-access/moderation-errors';
import { percent, shortActor, stoppedReasonLabel } from '../../data-access/moderation-labels';
import {
  PolicyPreview,
  PolicyVersion,
  ProviderCalibration,
  ProviderResponses,
} from '../../data-access/moderation.models';
import {
  buildPolicyDraft,
  initialCategoryMap,
  initialThresholds,
  targetOptions,
} from '../../data-access/policy-draft';
import { PolicyPreviewDrawerComponent } from '../../ui/policy-preview-drawer/policy-preview-drawer.component';
import {
  PolicyVersionDrawerComponent,
  VersionFormValue,
} from '../../ui/policy-version-drawer/policy-version-drawer.component';
import {
  ReasonAnswer,
  ReasonDialogComponent,
} from '../../ui/reason-dialog/reason-dialog.component';

const L = 'admin.moderation.policy';
/** How often the answers status is read while a provider is being completed. */
const POLL_MS = 5000;

interface PreviewState {
  readonly version: PolicyVersion;
  readonly preview: PolicyPreview | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly missing: Readonly<Record<string, number>> | null;
}

interface ActivationState {
  readonly version: PolicyVersion;
  /** Fixed for the life of the dialog: a retry after a lost answer is the same activation. */
  readonly idempotencyKey: string;
  readonly askException: boolean;
  readonly error: string | null;
}

/**
 * Backoffice → Moderación → Política (ADMIN): the cycle that changes how the chat moderator
 * decides, without restarting anything.
 *
 * 1. Stored answers: calibrating and examining only use answers already stored, so they never
 *    call a provider. Completing what is missing does, and spends its quota: the page asks for
 *    the exact number of calls first and the service refuses if that number changed.
 * 2. Calibrate: recommended thresholds per provider over the calibration set.
 * 3. Save a version (never activates it): thresholds plus the category map.
 * 4. Examine it against the golden set (diff with the ruling policy and exam per provider).
 * 5. Activate it, or go back to an older one. A version that misses the exam target only rules
 *    with an exception reason; both reasons stay in the activation log.
 */
@Component({
  selector: 'app-moderation-policy-page',
  imports: [
    AppDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    PolicyPreviewDrawerComponent,
    PolicyVersionDrawerComponent,
    ReasonDialogComponent,
    TPipe,
  ],
  templateUrl: './moderation-policy-page.component.html',
  styleUrl: './moderation-policy-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationPolicyPageComponent {
  private readonly api = inject(ModerationAdminService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);

  readonly canEdit = computed(() => this.permissions.can('manageAiModeration'));

  readonly responses = this.api.responsesResource();
  readonly versions = this.api.versionsResource();
  readonly activations = this.api.activationsResource();
  readonly categories = this.api.categoriesResource();
  readonly routing = this.api.routingResource();

  /** Provider waiting for the admin to confirm the calls a completion will make. */
  readonly confirmCompletion = signal<ProviderResponses | null>(null);
  readonly completing = signal<string | null>(null);
  readonly completionError = signal<string | null>(null);

  readonly calibration = signal<ProviderCalibration[] | null>(null);
  readonly calibrating = signal(false);
  readonly calibrationError = signal<string | null>(null);

  readonly versionDrawer = signal(false);
  readonly savingVersion = signal(false);
  readonly versionError = signal<string | null>(null);

  readonly previewState = signal<PreviewState | null>(null);
  readonly activation = signal<ActivationState | null>(null);
  readonly activating = signal(false);

  readonly activeVersion = computed(() => this.versions.value()?.activeVersion ?? null);
  readonly versionItems = computed(() => this.versions.value()?.items ?? []);
  readonly latestVersion = computed<PolicyVersion | null>(() =>
    this.versionItems().reduce<PolicyVersion | null>(
      (latest, item) => (!latest || item.version > latest.version ? item : latest),
      null,
    ),
  );

  readonly anyRunning = computed(() => this.responses.value().some(item => item.running));
  readonly missingForCalibration = computed(() =>
    this.responses.value().filter(item => item.missingCalibration > 0),
  );

  readonly responseColumns = computed<GenericTableColumn[]>(() => [
    { key: 'provider', header: this.i18n.t(`${L}.responses.provider`), minWidth: '13rem' },
    { key: 'stored', header: this.i18n.t(`${L}.responses.stored`), align: 'right' },
    { key: 'missing', header: this.i18n.t(`${L}.responses.missing`) },
    { key: 'state', header: this.i18n.t(`${L}.responses.state`) },
  ]);

  readonly responseRows = computed<GenericTableRow[]>(() =>
    this.responses.value().map(item => ({
      id: item.provider,
      provider: item.provider,
      model: item.model,
      stored: item.stored,
      missing: item.missingCalls,
      missingCalibration: item.missingCalibration,
      missingGolden: item.missingGolden,
      running: item.running,
      stopped: item.stoppedReason ? stoppedReasonLabel(this.i18n, item.stoppedReason) : null,
      eta:
        item.missingCalls > 0 && item.estimatedMinutes !== null
          ? this.i18n.t(`${L}.responses.eta`, { minutes: Math.ceil(item.estimatedMinutes) })
          : null,
      pace:
        item.callsPerMinute !== null
          ? this.i18n.t(`${L}.responses.pace`, { calls: item.callsPerMinute })
          : this.i18n.t(`${L}.responses.noPace`),
    })),
  );

  readonly calibrationColumns = computed<GenericTableColumn[]>(() => [
    { key: 'provider', header: this.i18n.t(`${L}.calibrate.provider`), minWidth: '10rem' },
    { key: 'decidesBy', header: this.i18n.t(`${L}.calibrate.decidesBy`) },
    { key: 'thresholds', header: this.i18n.t(`${L}.calibrate.thresholds`) },
    { key: 'blocked', header: this.i18n.t(`${L}.calibrate.blocked`) },
    { key: 'falsePositives', header: this.i18n.t(`${L}.calibrate.falsePositives`), align: 'right' },
    { key: 'matchesActive', header: this.i18n.t(`${L}.calibrate.matchesActive`) },
  ]);

  readonly calibrationRows = computed<GenericTableRow[]>(() =>
    (this.calibration() ?? []).map(item => ({
      id: item.provider,
      provider: item.provider,
      decidesBy: this.i18n.t(`${L}.calibrate.by.${item.decidesBy}`),
      thresholds: this.i18n.t(`${L}.calibrate.thresholdsValue`, {
        media: item.thresholds.media,
        alta: item.thresholds.alta,
      }),
      blocked: this.i18n.t(`${L}.calibrate.blockedValue`, {
        blocked: item.tally.blocked,
        blocking: item.tally.blocking,
        rate: percent(item.tally.blocked, item.tally.blocking),
      }),
      falsePositives: item.tally.falsePositives,
      matchesActive: item.matchesActive,
    })),
  );

  readonly versionColumns = computed<GenericTableColumn[]>(() => [
    { key: 'version', header: this.i18n.t(`${L}.versions.version`), width: '7rem' },
    { key: 'reason', header: this.i18n.t(`${L}.versions.reason`), minWidth: '14rem' },
    { key: 'golden', header: this.i18n.t(`${L}.versions.golden`), priority: 'secondary' },
    { key: 'createdAt', header: this.i18n.t(`${L}.versions.createdAt`), priority: 'secondary' },
  ]);

  readonly versionRows = computed<GenericTableRow[]>(() =>
    this.versionItems()
      .slice()
      .sort((a, b) => b.version - a.version)
      .map(item => ({
        id: String(item.version),
        version: item.version,
        active: item.version === this.activeVersion(),
        reason: item.reason,
        actor: shortActor(item.actor),
        golden: this.i18n.t('admin.moderation.common.versionN', { version: item.goldenVersion }),
        createdAt: item.createdAt,
      })),
  );

  readonly versionActions = computed<GenericTableAction[]>(() => [
    { id: 'preview', label: this.i18n.t(`${L}.versions.examine`), icon: 'eye' },
  ]);

  readonly activationColumns = computed<GenericTableColumn[]>(() => [
    { key: 'createdAt', header: this.i18n.t(`${L}.log.when`) },
    { key: 'action', header: this.i18n.t(`${L}.log.action`) },
    { key: 'reason', header: this.i18n.t(`${L}.log.reason`), minWidth: '14rem' },
    { key: 'actor', header: this.i18n.t(`${L}.log.actor`), priority: 'secondary' },
  ]);

  readonly activationRows = computed<GenericTableRow[]>(() =>
    this.activations.value().map(item => ({
      id: String(item.id),
      createdAt: item.createdAt,
      action: item.action,
      version: item.policyVersion,
      previous: item.previousVersion,
      reason: item.reason ?? '—',
      exception: item.exceptionReason,
      actor: shortActor(item.actor),
    })),
  );

  /**
   * The calibration says which providers decide by category; without it and without a saved
   * version to copy from, a first version would leave their category maps out.
   */
  readonly canStartVersion = computed(() => !!this.latestVersion() || !!this.calibration());

  /** Values the new-version form starts from. */
  readonly draftStart = computed(() => {
    const latest = this.latestVersion();
    const calibration = this.calibration();
    const providers = (this.routing.value()?.providers ?? []).map(item => item.provider);
    return {
      map: initialCategoryMap(this.categories.value(), latest),
      thresholds: initialThresholds(providers, latest, calibration),
      targets: targetOptions(latest, calibration),
      calibrated: (calibration ?? []).map(item => item.provider),
      basedOn: latest?.version ?? null,
    };
  });

  constructor() {
    // While a provider is being completed, its progress is read every few seconds.
    effect(onCleanup => {
      if (!this.anyRunning()) return;
      const timer = setInterval(() => this.responses.reload(), POLL_MS);
      onCleanup(() => clearInterval(timer));
    });
    inject(DestroyRef).onDestroy(() => this.confirmCompletion.set(null));
  }

  // --- 1. Stored answers -----------------------------------------------------------------------

  askCompletion(provider: ProviderResponses): void {
    this.completionError.set(null);
    this.confirmCompletion.set(provider);
  }

  completionMessage(provider: ProviderResponses): string {
    return this.i18n.t(`${L}.responses.confirmMessage`, {
      calls: provider.missingCalls,
      provider: provider.provider,
      eta:
        provider.estimatedMinutes !== null
          ? this.i18n.t(`${L}.responses.etaSuffix`, {
              minutes: Math.ceil(provider.estimatedMinutes),
            })
          : '',
    });
  }

  complete(provider: ProviderResponses): void {
    this.confirmCompletion.set(null);
    this.completing.set(provider.provider);
    this.api.completeResponses(provider.provider, provider.missingCalls).subscribe({
      next: () => {
        this.completing.set(null);
        this.toast.info(this.i18n.t(`${L}.responses.started`, { provider: provider.provider }));
        this.responses.reload();
      },
      error: (error: unknown) => {
        this.completing.set(null);
        this.completionError.set(errorText(this.i18n, error));
        // A changed count or a run already going: the fresh status shows what to do next.
        this.responses.reload();
      },
    });
  }

  providerOf(id: unknown): ProviderResponses | null {
    return this.responses.value().find(item => item.provider === id) ?? null;
  }

  // --- 2. Calibrate ----------------------------------------------------------------------------

  calibrate(): void {
    if (this.calibrating()) return;
    this.calibrating.set(true);
    this.calibrationError.set(null);
    this.api.calibrate().subscribe({
      next: result => {
        this.calibrating.set(false);
        this.calibration.set(result);
      },
      error: (error: unknown) => {
        this.calibrating.set(false);
        this.calibrationError.set(withMissing(this.i18n, error));
      },
    });
  }

  // --- 3. Save a version -----------------------------------------------------------------------

  openVersionDrawer(): void {
    this.versionError.set(null);
    this.versionDrawer.set(true);
  }

  closeVersionDrawer(): void {
    if (!this.savingVersion()) this.versionDrawer.set(false);
  }

  saveVersion(value: VersionFormValue): void {
    if (this.savingVersion()) return;
    const draft = buildPolicyDraft(
      value.categoryMap,
      value.thresholds,
      this.categories.value(),
      this.latestVersion(),
      this.calibration(),
      value.reason,
    );
    this.savingVersion.set(true);
    this.versionError.set(null);
    this.api.createVersion(draft).subscribe({
      next: saved => {
        this.savingVersion.set(false);
        this.versionDrawer.set(false);
        this.toast.success(this.i18n.t(`${L}.toast.versionSaved`, { version: saved.version }));
        this.versions.reload();
        // As in the demo script: the exam of the new version opens by itself.
        this.openPreview(saved);
      },
      error: (error: unknown) => {
        this.savingVersion.set(false);
        this.versionError.set(errorText(this.i18n, error));
      },
    });
  }

  // --- 4. Examine ------------------------------------------------------------------------------

  onVersionAction(event: { action: GenericTableAction; row: GenericTableRow }): void {
    if (event.action.id === 'preview') this.openPreviewOf(event.row);
  }

  openPreviewOf(row: GenericTableRow): void {
    const version = this.versionItems().find(item => item.version === Number(row['version']));
    if (version) this.openPreview(version);
  }

  openPreview(version: PolicyVersion): void {
    this.previewState.set({ version, preview: null, loading: true, error: null, missing: null });
    this.api.preview(version.version).subscribe({
      next: preview =>
        this.previewState.update(state =>
          state?.version.version === version.version
            ? { ...state, preview, loading: false }
            : state,
        ),
      error: (error: unknown) =>
        this.previewState.update(state =>
          state?.version.version === version.version
            ? {
                ...state,
                loading: false,
                error: errorText(this.i18n, error),
                missing: missingOf(error),
              }
            : state,
        ),
    });
  }

  closePreview(): void {
    this.previewState.set(null);
  }

  // --- 5. Activate or roll back ----------------------------------------------------------------

  askActivation(): void {
    const state = this.previewState();
    if (!state?.preview) return;
    this.activation.set({
      version: state.version,
      idempotencyKey: crypto.randomUUID(),
      askException: !state.preview.meetsTarget,
      error: null,
    });
  }

  activationTitle(state: ActivationState): string {
    return this.i18n.t(
      this.isRollback(state.version) ? `${L}.activate.rollbackTitle` : `${L}.activate.title`,
      {
        version: state.version.version,
      },
    );
  }

  activationMessage(state: ActivationState): string {
    const active = this.activeVersion();
    const key = this.isRollback(state.version)
      ? `${L}.activate.rollbackMessage`
      : active === null
        ? `${L}.activate.messageFromBase`
        : `${L}.activate.message`;
    return this.i18n.t(key, { version: state.version.version, active: active ?? '' });
  }

  isRollback(version: PolicyVersion): boolean {
    const active = this.activeVersion();
    return active !== null && version.version < active;
  }

  cancelActivation(): void {
    if (!this.activating()) this.activation.set(null);
  }

  activate(answer: ReasonAnswer): void {
    const state = this.activation();
    if (!state || this.activating()) return;
    this.activating.set(true);
    this.api
      .activate(
        {
          version: state.version.version,
          expectedActiveVersion: this.activeVersion(),
          reason: answer.reason,
          exceptionReason: answer.exceptionReason,
        },
        state.idempotencyKey,
      )
      .subscribe({
        next: done => {
          this.activating.set(false);
          this.activation.set(null);
          this.previewState.set(null);
          this.toast.success(
            this.i18n.t(
              done.action === 'ROLLBACK' ? `${L}.toast.rolledBack` : `${L}.toast.activated`,
              {
                version: done.policyVersion,
              },
            ),
            this.i18n.t(`${L}.toast.activatedDetail`),
          );
          this.versions.reload();
          this.activations.reload();
        },
        error: (error: unknown) => {
          this.activating.set(false);
          const code = errorCode(error);
          if (code === 'LLM_MODERATION_ACTIVE_VERSION_CHANGED') {
            // Someone else switched the policy meanwhile: show the new state before deciding.
            this.activation.set(null);
            this.versions.reload();
            this.activations.reload();
            this.toast.warning(errorText(this.i18n, error));
            return;
          }
          this.activation.update(current =>
            current
              ? {
                  ...current,
                  askException: current.askException || code === 'LLM_MODERATION_EXAM_NOT_MET',
                  error: errorText(this.i18n, error),
                }
              : current,
          );
        },
      });
  }

  actionText(value: unknown): string {
    return this.i18n.t(`${L}.log.actions.${value === 'ROLLBACK' ? 'ROLLBACK' : 'ACTIVATE'}`);
  }

  reloadAll(): void {
    this.responses.reload();
    this.versions.reload();
    this.activations.reload();
    this.categories.reload();
    this.routing.reload();
  }
}

/**
 * @param error a failed calibration or preview
 * @returns stored answers still missing by provider, when that is why it failed
 */
function missingOf(error: unknown): Record<string, number> | null {
  if (!(error instanceof ApiError)) return null;
  const missing = error.params['missing'] ?? (error.problem as { missing?: unknown }).missing;
  if (!missing || typeof missing !== 'object') return null;
  const out: Record<string, number> = {};
  for (const [provider, count] of Object.entries(missing as Record<string, unknown>)) {
    if (typeof count === 'number') out[provider] = count;
  }
  return Object.keys(out).length ? out : null;
}

function withMissing(i18n: I18nPort, error: unknown): string {
  const missing = missingOf(error);
  const text = errorText(i18n, error);
  if (!missing) return text;
  const list = Object.entries(missing)
    .map(([provider, count]) => i18n.t(`${L}.calibrate.missingItem`, { provider, count }))
    .join(' · ');
  return `${text} ${list}`;
}
