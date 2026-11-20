import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { errorCode } from '../../../../../core/http';
import { I18nPort } from '../../../../../core/i18n';
import { ApiError } from '../../../../../core/models/problem-details.model';
import type { ProbeMode } from '../../../../../core/models/llm-retention.model';
import { ToastService } from '../../../../../core/services/toast.service';

import type {
  StudentKeysAcceptance,
  StudentKeysModelMove,
  StudentKeysModelToggle,
  StudentKeysPanelView,
  StudentKeysProbeChange,
  StudentKeysProviderToggle,
} from '../../../../../shared/student-keys/ui/student-keys-panel/student-keys-panel.types';
import {
  StudentKeysAdminModel,
  StudentKeysProviderEntry,
  StudentKeysSettings,
} from './student-keys-admin.models';
import { StudentKeysAdminService } from './student-keys-admin.service';

/** The 409 the backend answers when the organization's code agent is off. */
const LOCKED_CODE = 'STUDENT_KEYS_LOCKED_BY_CODE_AGENT';
const CODEX_PROVIDER = 'chatgpt-codex';
const DEFAULT_PROBE_MODE: ProbeMode = 'MODELS';

/**
 * State of the organization's student keys. It joins the three reads of the Backoffice into the
 * view of the shared panel and sends every change back to llm-service, reloading what the change
 * touched. Failures are shown by the panel, so the requests skip the global toast.
 */
@Injectable()
export class StudentKeysAdminFacade {
  private readonly service = inject(StudentKeysAdminService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  private readonly settings = signal<StudentKeysSettings | null>(null);
  private readonly providers = signal<readonly StudentKeysProviderEntry[]>([]);
  private readonly models = signal<readonly StudentKeysAdminModel[]>([]);
  private readonly selected = signal<string | null>(null);

  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly addError = signal<string | null>(null);

  readonly view = computed<StudentKeysPanelView | null>(() => {
    const settings = this.settings();
    if (!settings) return null;
    const selected = this.selected();
    return {
      role: 'admin',
      main: settings.locked ? 'lockedByAgent' : settings.enabled ? 'on' : 'off',
      notice: settings.locked ? 'agentOff' : settings.enabled ? null : 'off',
      fallback: null,
      providers: this.providerViews(),
      selectedProvider: selected,
      models: this.modelViews(selected),
      busy: this.busy(),
      error: this.error(),
      addError: this.addError(),
    };
  });

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      settings: this.service.settings(),
      providers: this.service.providers(),
      models: this.service.models(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ settings, providers, models }) => {
          this.loading.set(false);
          this.settings.set(settings);
          this.providers.set(providers);
          this.models.set(models);
          this.selectInitialProvider(providers);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(this.messageOf(error));
        },
      });
  }

  retry(): void {
    this.load();
  }

  selectProvider(provider: string): void {
    this.selected.set(provider);
  }

  mainToggled(enabled: boolean): void {
    if (this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    this.service
      .saveSettings(enabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: settings => {
          this.settings.set(settings);
          this.refreshAfterSave(enabled ? 'studentKeys.toast.mainOn' : 'studentKeys.toast.mainOff');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, true);
        },
      });
  }

  providerToggled(toggle: StudentKeysProviderToggle): void {
    if (this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    this.service
      .saveProvider(toggle.provider, toggle.enabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: entry => {
          this.providers.update(list =>
            list.map(provider => (provider.provider === entry.provider ? entry : provider)),
          );
          this.refreshAfterSave('studentKeys.toast.saved');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, true);
        },
      });
  }

  modelToggled(toggle: StudentKeysModelToggle): void {
    this.saveMarks(
      model =>
        model.deploymentId === toggle.deploymentId
          ? { ...model, codeAgentEnabled: toggle.enabled }
          : model,
      'studentKeys.toast.saved',
    );
  }

  acceptanceChanged(change: StudentKeysAcceptance): void {
    this.saveMarks(
      model =>
        model.deploymentId === change.deploymentId
          ? {
              ...model,
              acceptedForAssistedLevels: change.accepted,
              codeAgentEnabled: change.accepted ? model.codeAgentEnabled : false,
            }
          : model,
      'studentKeys.toast.saved',
      change.deploymentId,
    );
  }

  probeChanged(change: StudentKeysProbeChange): void {
    this.saveMarks(
      model =>
        model.deploymentId === change.deploymentId
          ? { ...model, probeMode: change.probeMode }
          : model,
      'studentKeys.toast.saved',
      change.deploymentId,
    );
  }

  /** The admin role never offers the teacher's fallback. */
  fallbackChanged(): void {
    // Only the teacher's course chooses what happens when a student's key fails.
  }

  /** The admin role has no order to change. */
  modelMoved(_move: StudentKeysModelMove): void {
    // Only the teacher's course orders the models of a provider.
  }

  catalogAdd(modelId: string): void {
    if (this.busy()) return;
    this.error.set(null);
    this.addError.set(null);
    this.busy.set(true);
    this.service
      .addCatalogModel(modelId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reloadAfterCatalog('studentKeys.toast.added', modelId),
        error: (error: unknown) => {
          this.busy.set(false);
          this.addError.set(this.messageOf(error));
          this.reloadSettingsWhenLocked(error);
        },
      });
  }

  catalogRemove(deploymentId: string): void {
    if (this.busy()) return;
    const modelId = this.models().find(model => model.deploymentId === deploymentId)?.modelId;
    this.error.set(null);
    this.busy.set(true);
    this.service
      .removeCatalogModel(deploymentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reloadAfterCatalog('studentKeys.toast.removed', modelId),
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, true);
        },
      });
  }

  private saveMarks(
    change: (model: StudentKeysAdminModel) => StudentKeysAdminModel,
    toastKey: string,
    changedDeploymentId?: string,
  ): void {
    if (this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    const models = this.models()
      .map(change)
      // The PUT replaces every mark: a model that is off keeps its acceptance and probe mode.
      .filter(
        model =>
          model.codeAgentEnabled ||
          model.deploymentId === changedDeploymentId ||
          model.acceptedForAssistedLevels ||
          model.probeMode !== DEFAULT_PROBE_MODE,
      )
      .map(model => ({
        deploymentId: model.deploymentId,
        tutorEnabled: false as const,
        codeAgentEnabled: model.codeAgentEnabled,
        acceptedForAssistedLevels: model.acceptedForAssistedLevels,
        probeMode: model.probeMode,
      }));
    this.service
      .saveModels(models)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshAfterSave(toastKey),
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, true);
        },
      });
  }

  private refreshAfterSave(toastKey: string): void {
    forkJoin({ models: this.service.models(), providers: this.service.providers() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ models, providers }) => {
          this.models.set(models);
          this.providers.set(providers);
          this.busy.set(false);
          this.toast.success(this.i18n.t(toastKey));
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, false);
        },
      });
  }

  private reloadAfterCatalog(toastKey: string, model: string | undefined): void {
    forkJoin({ models: this.service.models(), providers: this.service.providers() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ models, providers }) => {
          this.models.set(models);
          this.providers.set(providers);
          this.busy.set(false);
          this.addError.set(null);
          this.toast.success(this.i18n.t(toastKey, { model: model ?? '' }));
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error, false);
        },
      });
  }

  private fail(error: unknown, reloadSettings: boolean): void {
    this.error.set(this.messageOf(error));
    if (reloadSettings) this.reloadSettingsWhenLocked(error);
  }

  private reloadSettingsWhenLocked(error: unknown): void {
    if (errorCode(error) !== LOCKED_CODE) return;
    // error-toast-exempt: the 409 it follows is already on screen; a failed refresh keeps that text.
    this.service
      .settings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: settings => this.settings.set(settings) });
  }

  private messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : this.i18n.t('errors.unexpected');
  }

  private selectInitialProvider(providers: readonly StudentKeysProviderEntry[]): void {
    const current = this.selected();
    if (current && providers.some(provider => provider.provider === current)) return;
    const first = providers.find(provider => provider.enabled) ?? providers[0];
    this.selected.set(first?.provider ?? null);
  }

  private providerViews(): StudentKeysPanelView['providers'] {
    return this.providers().map(provider => ({
      id: provider.provider,
      label: provider.providerLabel || provider.provider,
      auth: provider.provider === CODEX_PROVIDER ? 'chatgptAccount' : 'apiKey',
      enabled: provider.enabled,
      modelsTotal: provider.modelsTotal,
      modelsEnabled: provider.modelsEnabled,
    }));
  }

  private modelViews(provider: string | null): StudentKeysPanelView['models'] {
    if (!provider) return [];
    return this.models()
      .filter(model => model.provider === provider)
      .map(model => {
        const accepted = model.acceptedForAssistedLevels;
        return {
          deploymentId: model.deploymentId,
          modelId: model.modelId,
          enabled: model.codeAgentEnabled,
          retentionClass: model.retentionClass,
          accepted,
          needsAcceptance: model.retentionClass !== 'FORCED_NO_STORE' && !accepted,
          probeMode: provider === CODEX_PROVIDER ? null : model.probeMode,
          position: null,
          lastEnabled: false,
        };
      });
  }
}
