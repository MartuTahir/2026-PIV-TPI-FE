import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import type {
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { ExternalGroupLinksComponent } from '../external-group-links/external-group-links.component';
import { ExternalGroupsFormComponent } from '../external-groups-form/external-groups-form.component';
import { NotificationGuideDrawerComponent } from '../notification-guide-drawer/notification-guide-drawer.component';

/**
 * Course external groups.
 * Students see join links. A docente who can configure also edits URLs, threads, topics,
 * requests a bind code, and closes campaigns.
 */
@Component({
  selector: 'app-external-groups-panel',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericIcon,
    GenericSpinner,
    TPipe,
    ExternalGroupLinksComponent,
    ExternalGroupsFormComponent,
    NotificationGuideDrawerComponent,
  ],
  templateUrl: './external-groups-panel.component.html',
  styleUrl: './external-groups-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsPanelComponent {
  private readonly groupsApi = inject(ExternalGroupsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly courseId = input('');
  readonly canConfigure = input(false);

  readonly groupsResource = this.groupsApi.watch(this.courseId);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly bindResult = signal<TelegramBindCodeResponse | null>(null);
  readonly confirmCloseOpen = signal(false);
  readonly closingCampaign = signal(false);
  readonly guideOpen = signal(false);

  private closeCampaignTriggerEl: HTMLElement | null = null;
  private guideTriggerEl: HTMLElement | null = null;

  readonly groupStatus = computed(() => this.groupsResource.value()?.status ?? 'ACTIVE');
  readonly isCampaignClosed = computed(() => this.groupStatus() === 'CLOSED');
  readonly closedAt = computed(() => this.groupsResource.value()?.closed_at ?? null);
  readonly hasActiveChannels = computed(() => {
    const g = this.groupsResource.value();
    return (g?.telegram_ready ?? false) || (g?.discord_ready ?? false);
  });
  readonly telegramJoinUrl = computed(() => joinUrl(this.groupsResource.value(), 'telegram'));
  readonly discordJoinUrl = computed(() => joinUrl(this.groupsResource.value(), 'discord'));

  openCloseCampaignModal(trigger?: HTMLElement): void {
    this.closeCampaignTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    this.confirmCloseOpen.set(true);
  }

  onCancelCloseCampaign(): void {
    this.confirmCloseOpen.set(false);
    this.closeCampaignTriggerEl?.focus();
  }

  openGuide(trigger?: HTMLElement): void {
    this.guideTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    this.guideOpen.set(true);
  }

  onGuideClosed(): void {
    this.guideOpen.set(false);
    this.guideTriggerEl?.focus();
  }

  save(update: UpdateExternalGroupRequest): void {
    const courseId = this.courseId();
    if (!courseId || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.groupsApi.save(courseId, update).subscribe({
      next: () => {
        this.saving.set(false);
        this.groupsResource.reload();
        this.toast.show('success', this.i18n.t('notifications.externalGroups.savedSuccess'));
      },
      error: () => {
        this.saving.set(false);
        const msg = this.i18n.t('notifications.externalGroups.saveError');
        this.saveError.set(msg);
        this.toast.show('error', msg);
      },
    });
  }

  requestBindCode(): void {
    const courseId = this.courseId();
    if (!courseId || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.groupsApi.createBindCode(courseId).subscribe({
      next: result => {
        this.saving.set(false);
        this.bindResult.set(result);
        this.toast.show('success', this.i18n.t('notifications.externalGroups.bindCodeGenerated'));
      },
      error: () => {
        this.saving.set(false);
        const msg = this.i18n.t('notifications.externalGroups.bindCodeError');
        this.saveError.set(msg);
        this.toast.show('error', msg);
      },
    });
  }

  onConfirmCloseCampaign(): void {
    const courseId = this.courseId();
    if (!courseId || this.closingCampaign()) {
      return;
    }
    this.closingCampaign.set(true);
    this.groupsApi.closeCampaign(courseId).subscribe({
      next: () => {
        this.closingCampaign.set(false);
        this.confirmCloseOpen.set(false);
        this.toast.show('success', this.i18n.t('notifications.externalGroups.closeSuccess'));
        this.groupsResource.reload();
        this.closeCampaignTriggerEl?.focus();
      },
      error: (err: unknown) => {
        this.closingCampaign.set(false);
        this.confirmCloseOpen.set(false);
        const detail = (err as { error?: { detail?: string } })?.error?.detail;
        this.toast.show('error', detail ?? this.i18n.t('notifications.externalGroups.closeError'));
        this.closeCampaignTriggerEl?.focus();
      },
    });
  }
}

function joinUrl(
  view: ExternalGroupView | undefined,
  network: 'telegram' | 'discord',
): string | null {
  if (!view) {
    return null;
  }
  if (network === 'telegram') {
    return view.telegram_ready && view.telegram_join_url ? view.telegram_join_url : null;
  }
  return view.discord_ready && view.discord_join_url ? view.discord_join_url : null;
}
