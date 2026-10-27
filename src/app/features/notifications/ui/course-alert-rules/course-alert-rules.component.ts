import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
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

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import { CourseAlertsService } from '../../data-access/services/course-alerts.service';

/** Whether the text is a whole number between min and max. */
function inRange(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
}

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
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly courseId = input.required<string>();
  readonly canConfigure = input(false);

  readonly rulesResource = this.alertsService.createRulesResource(this.courseId);
  readonly inactivityRule = computed(
    () => valueOr(this.rulesResource, undefined)?.find(r => r.rule_type === 'INACTIVITY') ?? null,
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

  /** Set by the first save, so the field errors show from then on and update live. */
  readonly submitAttempted = signal(false);
  /** i18n key of the days error, or `''` while the value is valid (1 to 90). */
  readonly thresholdDaysError = computed(() =>
    this.submitAttempted() && !inRange(this.thresholdDays(), 1, 90)
      ? 'notifications.courseAlerts.thresholdDaysError'
      : '',
  );
  /** i18n key of the percent error, or `''` while the value is valid (1 to 100). */
  readonly thresholdPercentError = computed(() =>
    this.submitAttempted() && !inRange(this.thresholdPercent(), 1, 100)
      ? 'notifications.courseAlerts.thresholdPercentError'
      : '',
  );
  private readonly daysField = viewChild<GenericInput>('daysField');
  private readonly percentField = viewChild<GenericInput>('percentField');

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
    this.submitAttempted.set(true);
    const days = Number(this.thresholdDays());
    const percent = Number(this.thresholdPercent());

    const firstInvalid = this.thresholdDaysError()
      ? this.daysField()
      : this.thresholdPercentError()
        ? this.percentField()
        : null;
    if (firstInvalid) {
      // Each field tells what to fix; focus goes to the first one once its error is rendered.
      afterNextRender(() => this.document.getElementById(firstInvalid.inputId)?.focus(), {
        injector: this.injector,
      });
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
        error: (_err: unknown) => {
          this.isSaving.set(false);
          this.toast.error(this.i18n.t('notifications.courseAlerts.saveError'));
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
      error: (_err: unknown) => {
        this.isTriggering.set(false);
        this.toast.error(this.i18n.t('notifications.courseAlerts.triggerError'));
      },
    });
  }
}
