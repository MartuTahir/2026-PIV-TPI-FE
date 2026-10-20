import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { isActionExecuted } from '../../data-access/models/notification.model';
import {
  getAlertTone,
  isRetentionAlert,
  UserNotificationItem,
} from '../../data-access/notifications.models';
import { NotificationsService } from '../../data-access/services/notifications.service';

/**
 * Accessible notification card component supporting urgent data retention alerts (FE-01, FE-02).
 * Implements WCAG 2.1 keyboard navigation, ARIA semantics, mobile layout warnings,
 * and prominent urgent styling for academic retention events.
 */
@Component({
  selector: 'app-notification-card',
  standalone: true,
  imports: [
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <article
      class="notification-card"
      [class.urgent]="isUrgent()"
      [class.unread]="!item().isRead"
      tabindex="0"
      role="article"
      [attr.aria-label]="ariaLabel()"
      (click)="onClick()"
      (keydown.enter)="onKeyAction($event)"
      (keydown.space)="onKeyAction($event)"
    >
      <header class="card-header">
        <div class="header-main">
          @if (isUrgent()) {
            <span class="urgent-icon-wrapper" aria-hidden="true">
              <generic-icon [name]="isFinalExpiration() ? 'fire' : 'clock'" />
            </span>
          } @else {
            <span class="normal-icon-wrapper" aria-hidden="true">
              <generic-icon name="bell" />
            </span>
          }
          <h3 class="card-title">{{ item().title }}</h3>
        </div>

        <div class="badges-row">
          @if (isUrgent()) {
            <generic-badge [tone]="alertTone()" appearance="solid" size="sm">
              {{ alertLabel() }}
            </generic-badge>
          }

          @if (!item().isRead) {
            <generic-badge tone="primary" appearance="outline" size="sm">
              {{ 'notifications.card.new' | t }}
            </generic-badge>
          }

          @if (category(); as categoryName) {
            <generic-badge class="category-badge" tone="neutral" appearance="outline" size="sm">
              {{ categoryName }}
            </generic-badge>
          }

          <time
            class="timestamp"
            [attr.datetime]="item().createdAt"
            [title]="item().createdAt | date: 'medium'"
          >
            {{ item().createdAt | date: 'short' }}
          </time>
        </div>
      </header>

      <p class="card-body">{{ item().body }}</p>

      @if (isUrgent() && isMobile() && item().targetUrl) {
        <div class="mobile-warning-wrapper">
          <generic-callout tone="gold" [title]="'notifications.card.desktopTitle' | t">
            <p>{{ 'notifications.card.desktopBody' | t }}</p>
          </generic-callout>
        </div>
      }

      @if (item().targetUrl || item().isActionable) {
        <footer class="card-footer">
          @if (item().isActionable) {
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [disabled]="isActionDisabled()"
              (click)="onExecuteAction($event)"
            >
              @if (executingActionId() === item().id) {
                <generic-spinner size="sm" />
              }
              {{ getActionLabel() }}
            </generic-button>
          }
          @if (item().targetUrl) {
            <generic-button
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="false"
              (click)="onActionClick($event)"
            >
              {{ actionButtonLabel() }}
            </generic-button>
          }
        </footer>
      }
    </article>
  `,
  styles: [
    `
      :host {
        display: block;
        margin-bottom: 0.75rem;
      }

      .notification-card {
        padding: 1rem;
        border: 1px solid var(--tpi-border, #374151);
        border-radius: var(--tpi-radius-md, 0.5rem);
        background: var(--tpi-surface, #111827);
        color: var(--tpi-text, #f3f4f6);
        cursor: pointer;
        transition:
          border-color 0.2s ease,
          box-shadow 0.2s ease,
          transform 0.1s ease;
        outline: none;
      }

      .notification-card:hover {
        border-color: var(--tpi-cyan-neon, #06b6d4);
        transform: translateY(-1px);
      }

      .notification-card:focus-visible {
        outline: 2px solid var(--tpi-cyan-neon, #06b6d4);
        outline-offset: 2px;
      }

      .notification-card.urgent {
        border: 2px solid var(--tpi-danger);
        background: linear-gradient(
          180deg,
          color-mix(in srgb, var(--tpi-danger) 8%, transparent) 0%,
          var(--tpi-surface, #111827) 100%
        );
        box-shadow: 0 0 12px color-mix(in srgb, var(--tpi-danger) 15%, transparent);
      }

      .notification-card.urgent:hover {
        border-color: color-mix(in srgb, var(--tpi-danger) 75%, white);
        box-shadow: 0 0 16px color-mix(in srgb, var(--tpi-danger) 25%, transparent);
      }

      .notification-card.urgent:focus-visible {
        outline: 2px solid var(--tpi-danger);
        outline-offset: 2px;
      }

      .notification-card.unread {
        border-left: 4px solid var(--tpi-cyan-neon, #06b6d4);
      }

      .notification-card.urgent.unread {
        border-left: 4px solid var(--tpi-danger);
      }

      .card-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
      }

      .header-main {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .urgent-icon-wrapper {
        color: var(--tpi-danger);
        display: flex;
        align-items: center;
      }

      .normal-icon-wrapper {
        color: var(--tpi-text-secondary, #9ca3af);
        display: flex;
        align-items: center;
      }

      .card-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
        color: var(--tpi-text, #ffffff);
      }

      .badges-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .timestamp {
        font-size: 0.75rem;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .card-body {
        margin: 0 0 0.75rem;
        font-size: 0.875rem;
        line-height: 1.4;
        color: var(--tpi-text-secondary, #d1d5db);
      }

      .mobile-warning-wrapper {
        margin: 0.5rem 0;
      }

      .card-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly notificationsService = inject(NotificationsService);
  private readonly toast = inject(ToastService);

  /** Notification data item to render. */
  readonly item = input.required<UserNotificationItem>();
  /** Category name in the active language, shown as a tag when known. */
  readonly category = input<string | null>(null);

  /** Emits when the user navigates or activates the notification. */
  readonly actionSelected = output<UserNotificationItem>();

  /** ID of the notification currently executing an action, or null if none. */
  readonly executingActionId = signal<string | null>(null);

  /** Detects mobile screen size for WCAG responsive handling. */
  readonly isMobile = signal<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  /** Whether the notification is an urgent data retention alert. */
  readonly isUrgent = computed(() => isRetentionAlert(this.item()));

  /** Visual tone for urgent badge. */
  readonly alertTone = computed(() => getAlertTone(this.item()));

  /** True if the notification is a final 5-year expiration notice. */
  readonly isFinalExpiration = computed(() => {
    const text = (this.item().title + ' ' + this.item().body).toLowerCase();
    // If it's a 90-day preaviso, it is an early warning, not final expiration
    if (text.includes('preaviso') || text.includes('90 d') || text.includes('90d')) {
      return false;
    }
    return text.includes('vencimiento') || text.includes('5 años') || text.includes('5a');
  });

  /** Text label for the urgent badge. */
  readonly alertLabel = computed(() => {
    return this.i18n.t(
      this.isFinalExpiration()
        ? 'notifications.card.finalExpiration'
        : 'notifications.card.retentionAlert',
    );
  });

  /** Accessible label for screen readers. */
  readonly ariaLabel = computed(() => {
    const item = this.item();
    const status = this.i18n.t(item.isRead ? 'notifications.card.read' : 'notifications.unread');
    const label = this.i18n.t('notifications.card.ariaLabel', {
      title: item.title,
      body: item.body,
      status,
    });
    return this.isUrgent() ? `${this.i18n.t('notifications.card.urgentPrefix')} ${label}` : label;
  });

  /** Label for the action button. */
  readonly actionButtonLabel = computed(() => {
    return this.i18n.t(
      this.isUrgent() ? 'notifications.card.manageRetention' : 'notifications.card.viewDetail',
    );
  });

  @HostListener('window:resize')
  onWindowResize(): void {
    if (typeof window !== 'undefined') {
      this.isMobile.set(window.innerWidth < 768);
    }
  }

  /**
   * Click handler on the notification card.
   */
  onClick(): void {
    this.handleAction();
  }

  /**
   * Keyboard accessibility: Enter or Space triggers the action.
   */
  onKeyAction(event: Event): void {
    event.preventDefault();
    this.handleAction();
  }

  /**
   * Action button click inside footer.
   */
  onActionClick(event: MouseEvent): void {
    event.stopPropagation();
    this.handleAction();
  }

  private handleAction(): void {
    this.actionSelected.emit(this.item());
  }

  protected isActionDisabled(): boolean {
    const current = this.item();
    return this.executingActionId() === current.id || isActionExecuted(current);
  }

  protected getActionLabel(): string {
    const current = this.item();
    if (isActionExecuted(current)) {
      return this.i18n.t('notifications.actionExecuted');
    }
    return current.actionLabel ?? this.i18n.t('notifications.executeAction');
  }

  onExecuteAction(event: MouseEvent): void {
    event.stopPropagation();
    const current = this.item();
    if (this.isActionDisabled()) {
      return;
    }

    this.executingActionId.set(current.id);
    this.notificationsService.executeAction(current.id).subscribe({
      next: response => {
        this.executingActionId.set(null);
        this.toast.success(response.message ?? this.i18n.t('notifications.actionSuccess'));
        this.notificationsService.markAsRead(current.id);
      },
      error: (err: HttpErrorResponse) => {
        this.executingActionId.set(null);
        const detail =
          typeof err.error === 'object' && err.error !== null && 'detail' in err.error
            ? String((err.error as { detail?: unknown }).detail)
            : undefined;
        this.toast.error(detail ?? this.i18n.t('notifications.actionError'));
      },
    });
  }
}
