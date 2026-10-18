import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import {
  Alert,
  AlertNotificationRequest,
  AlertStatus,
  AlertThreshold,
  AlertThresholdRequest,
} from '../../data-access/alerts.models';
import { AlertsService } from '../../data-access/alerts.service';
import { ActiveAlertsListComponent } from '../../ui/active-alerts-list/active-alerts-list.component';
import { AlertNotifyModalComponent } from '../../ui/alert-notify-modal/alert-notify-modal.component';
import { AlertThresholdModalComponent } from '../../ui/alert-threshold-modal/alert-threshold-modal.component';
import { AlertThresholdTableComponent } from '../../ui/alert-threshold-table/alert-threshold-table.component';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/**
 * Smart Container page component for managing alert thresholds and monitoring
 * active alerts in the Backoffice (HU14, Task 14-T3). Restricted to ADMIN.
 */
@Component({
  selector: 'app-alerts-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericSpinner,
    GenericTabs,
    GenericTitle,
    ActiveAlertsListComponent,
    AlertNotifyModalComponent,
    AlertThresholdModalComponent,
    AlertThresholdTableComponent,
  ],
  templateUrl: './alerts-page.component.html',
  styleUrl: './alerts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CourseLookupService],
})
export class AlertsPageComponent {
  private readonly alertsService = inject(AlertsService);

  /** Names the courses of the thresholds and the alerts, which come with ids only. */
  protected readonly courses = inject(CourseLookupService);

  /** Active tab: thresholds or alerts. */
  readonly activeTab = signal<'thresholds' | 'alerts'>('thresholds');

  /**
   * Tabs of the page. The alerts tab lists every alert, the resolved ones too, so it is not called
   * "active alerts"; its count is the alerts that are still active.
   */
  readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'thresholds', label: 'Umbrales configurados', count: this.thresholds().length },
    { id: 'alerts', label: 'Alertas', count: this.activeAlertsCount() },
  ]);

  /** Filter by course identifier. */
  readonly courseFilter = signal<string | null>(null);

  /** Filter by alert status (null = all). */
  readonly statusFilter = signal<AlertStatus | null>(null);

  /** Reactive resources */
  readonly thresholdsResource = this.alertsService.thresholdsResource(this.courseFilter);
  readonly alertsResource = this.alertsService.alertsResource(this.statusFilter, this.courseFilter);

  /** Thresholds list */
  readonly thresholds = computed<AlertThreshold[]>(() => this.thresholdsResource.value() ?? []);

  /** Alerts list */
  readonly alerts = computed<Alert[]>(() => this.alertsResource.value() ?? []);

  /** Loading signals */
  readonly isLoading = computed(
    () => this.thresholdsResource.isLoading() || this.alertsResource.isLoading(),
  );

  /** Mutation in progress */
  readonly isMutating = signal<boolean>(false);

  /** Evaluation in progress */
  readonly isEvaluating = signal<boolean>(false);

  /** Whether at least one threshold is currently enabled for evaluation. */
  readonly hasEnabledThresholds = computed<boolean>(() => this.thresholds().some(t => t.enabled));

  /** Whether the evaluation action is disabled. */
  readonly isEvaluationDisabled = computed<boolean>(
    () => this.isEvaluating() || this.isLoading() || !this.hasEnabledThresholds(),
  );

  /** Descriptive tooltip / accessible title explaining why evaluation is disabled. */
  readonly evaluationButtonTitle = computed<string | undefined>(() => {
    if (this.isEvaluating() || this.isLoading()) {
      return undefined;
    }
    if (!this.hasEnabledThresholds()) {
      return 'No hay umbrales habilitados para evaluar.';
    }
    return undefined;
  });

  /** Modal control */
  readonly isModalOpen = signal<boolean>(false);
  readonly selectedThreshold = signal<AlertThreshold | null>(null);

  /** Delete confirmation modal control */
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly thresholdToDelete = signal<AlertThreshold | null>(null);

  /** Student notification modal control (HU23 / S3-30) */
  readonly isNotifyModalOpen = signal<boolean>(false);
  readonly alertToNotify = signal<Alert | null>(null);
  readonly isNotifying = signal<boolean>(false);

  /** Error feedback */
  readonly feedbackError = signal<string | null>(null);

  /** Success feedback */
  readonly feedbackSuccess = signal<string | null>(null);

  /** Total active alerts count */
  readonly activeAlertsCount = computed(
    () => this.alerts().filter(a => a.status === 'ACTIVE').length,
  );

  constructor() {
    // A course is shown by its name: ask for the name of each one the page lists.
    effect(() => {
      const ids = [
        ...this.thresholds().map(threshold => threshold.courseId),
        ...this.alerts().map(alert => alert.courseId),
      ].filter((id): id is string => !!id);
      this.courses.request(ids);
    });
  }

  /**
   * Switches the visible tab.
   *
   * @param id id of the tab picked in the tab list.
   */
  selectTab(id: string): void {
    if (id === 'thresholds' || id === 'alerts') {
      this.activeTab.set(id);
    }
  }

  openCreateModal(): void {
    // The form opens beside the thresholds table, so that tab must be the visible one.
    this.activeTab.set('thresholds');
    this.selectedThreshold.set(null);
    this.feedbackError.set(null);
    this.isModalOpen.set(true);
  }

  openEditModal(threshold: AlertThreshold): void {
    this.selectedThreshold.set(threshold);
    this.feedbackError.set(null);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedThreshold.set(null);
  }

  saveThreshold(request: AlertThresholdRequest): void {
    this.isMutating.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    const threshold = this.selectedThreshold();
    const action$ = threshold
      ? this.alertsService.updateThreshold(threshold.id, request)
      : this.alertsService.createThreshold(request);

    action$.subscribe({
      next: () => {
        this.isMutating.set(false);
        this.closeModal();
        this.feedbackSuccess.set(
          threshold ? 'Umbral actualizado correctamente.' : 'Umbral creado correctamente.',
        );
        this.thresholdsResource.reload();
      },
      error: (err: unknown) => {
        this.isMutating.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.feedbackError.set('Ya existe un umbral configurado para ese indicador y curso.');
        } else {
          this.feedbackError.set('Ocurrió un error al guardar el umbral de alerta.');
        }
      },
    });
  }

  requestDeleteThreshold(threshold: AlertThreshold): void {
    this.thresholdToDelete.set(threshold);
    this.isDeleteModalOpen.set(true);
  }

  cancelDeleteThreshold(): void {
    this.isDeleteModalOpen.set(false);
    this.thresholdToDelete.set(null);
  }

  confirmDeleteThreshold(): void {
    const threshold = this.thresholdToDelete();
    if (!threshold) {
      return;
    }

    this.isMutating.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    this.alertsService.deleteThreshold(threshold.id).subscribe({
      next: () => {
        this.isMutating.set(false);
        this.cancelDeleteThreshold();
        this.feedbackSuccess.set('Umbral eliminado correctamente.');
        this.thresholdsResource.reload();
      },
      error: () => {
        this.isMutating.set(false);
        this.feedbackError.set('Ocurrió un error al intentar eliminar el umbral.');
      },
    });
  }

  triggerEvaluation(): void {
    this.isEvaluating.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    this.alertsService.evaluateThresholds().subscribe({
      next: () => {
        this.isEvaluating.set(false);
        this.feedbackSuccess.set('Evaluación de umbrales ejecutada con éxito.');
        this.alertsResource.reload();
      },
      error: () => {
        this.isEvaluating.set(false);
        this.feedbackError.set('Error al solicitar la evaluación manual de umbrales.');
      },
    });
  }

  resolveAlert(alert: Alert): void {
    this.isMutating.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    this.alertsService.resolveAlert(alert.id).subscribe({
      next: () => {
        this.isMutating.set(false);
        this.feedbackSuccess.set('La alerta ha sido marcada como resuelta.');
        this.alertsResource.reload();
      },
      error: () => {
        this.isMutating.set(false);
        this.feedbackError.set('No se pudo resolver la alerta.');
      },
    });
  }

  openNotifyModal(alert: Alert): void {
    this.alertToNotify.set(alert);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);
    this.isNotifyModalOpen.set(true);
  }

  closeNotifyModal(): void {
    this.isNotifyModalOpen.set(false);
    this.alertToNotify.set(null);
  }

  confirmNotification(request: AlertNotificationRequest): void {
    const alert = this.alertToNotify();
    if (!alert) {
      return;
    }

    this.isNotifying.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    this.alertsService.notifyAlert(alert.id, request).subscribe({
      next: () => {
        this.isNotifying.set(false);
        this.closeNotifyModal();
        this.feedbackSuccess.set('Notificación enviada a los alumnos afectados.');
        this.alertsResource.reload();
      },
      error: () => {
        this.isNotifying.set(false);
        this.feedbackError.set('Error al enviar la notificación a los alumnos afectados.');
      },
    });
  }

  reloadAll(): void {
    this.thresholdsResource.reload();
    this.alertsResource.reload();
  }
}
