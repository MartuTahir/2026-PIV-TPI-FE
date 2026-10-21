import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericInput,
  GenericSpinner,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import { CourseAlertsService } from '../../data-access/services/course-alerts.service';

/**
 * Professor early inactivity alert rules configuration card.
 */
@Component({
  selector: 'app-course-alert-rules',
  standalone: true,
  imports: [
    GenericCard,
    GenericBadge,
    GenericButton,
    GenericInput,
    GenericSwitch,
    GenericCallout,
    GenericSpinner,
    GenericIcon,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './course-alert-rules.component.html',
  styleUrl: './course-alert-rules.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAlertRulesComponent {
  private readonly alertsService = inject(CourseAlertsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  readonly canConfigure = input(false);

  readonly rulesResource = this.alertsService.createRulesResource(this.courseId);
  readonly inactivityRule = computed(
    () => this.rulesResource.value()?.find(r => r.rule_type === 'INACTIVITY') ?? null,
  );

  readonly enabled = linkedSignal(() => this.inactivityRule()?.enabled ?? true);
  readonly thresholdDays = linkedSignal(
    () => this.inactivityRule()?.threshold_days?.toString() ?? '7',
  );
  readonly thresholdPercent = linkedSignal(
    () => this.inactivityRule()?.threshold_percent?.toString() ?? '10',
  );
  readonly notifyChannels = linkedSignal(
    () => this.inactivityRule()?.notify_channels ?? 'IN_APP,TELEGRAM',
  );
  readonly isSaving = signal(false);
  readonly isTriggering = signal(false);

  readonly inactivityDaysTopic: HelpTopic = {
    id: 'alertDays',
    titleKey: 'notifications.courseAlerts.helpDaysTitle',
    stepKeys: [
      'notifications.courseAlerts.helpDaysStep1',
      'notifications.courseAlerts.helpDaysStep2',
    ],
  };

  readonly inactivityPercentTopic: HelpTopic = {
    id: 'alertPercent',
    titleKey: 'notifications.courseAlerts.helpPercentTitle',
    stepKeys: ['notifications.courseAlerts.helpPercentStep1'],
  };

  onSaveRule(): void {
    const days = Number(this.thresholdDays());
    const percent = Number(this.thresholdPercent());

    if (isNaN(days) || days < 1 || days > 90 || isNaN(percent) || percent < 1 || percent > 100) {
      this.toast.error(this.i18n.t('notifications.courseAlerts.validationError'));
      return;
    }

    this.isSaving.set(true);
    this.alertsService
      .upsertRule(this.courseId(), {
        rule_type: 'INACTIVITY',
        threshold_days: days,
        threshold_percent: percent,
        enabled: this.enabled(),
        notify_channels: this.notifyChannels(),
      })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.toast.success(this.i18n.t('notifications.courseAlerts.saveSuccess'));
          this.rulesResource.reload();
        },
        error: (err: unknown) => {
          this.isSaving.set(false);
          const detail = (err as { error?: { detail?: string } })?.error?.detail;
          this.toast.error(this.i18n.t('notifications.courseAlerts.saveError'), detail);
        },
      });
  }

  onTriggerAlert(): void {
    this.isTriggering.set(true);
    this.alertsService.triggerInactivityAlert(this.courseId()).subscribe({
      next: () => {
        this.isTriggering.set(false);
        this.toast.success(this.i18n.t('notifications.courseAlerts.triggerSuccess'));
      },
      error: (err: unknown) => {
        this.isTriggering.set(false);
        const detail = (err as { error?: { detail?: string } })?.error?.detail;
        this.toast.error(this.i18n.t('notifications.courseAlerts.triggerError'), detail);
      },
    });
  }
}
