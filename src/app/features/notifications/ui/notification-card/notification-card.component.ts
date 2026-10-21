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
import { chatNotificationTitle, visibleNoticeBody } from '../../data-access/chat-bell-title';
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
          @if (!item().isRead) {
            <span class="unread-dot" aria-hidden="true"></span>
          }
          @if (isUrgent()) {
            <span class="urgent-icon-wrapper" aria-hidden="true">
              <generic-icon [name]="isFinalExpiration() ? 'fire' : 'clock'" />
            </span>
          } @else {
            <span class="normal-icon-wrapper" aria-hidden="true">
              <generic-icon name="bell" />
            </span>
          }
          <h3 class="card-title">{{ visibleTitle() }}</h3>
        </div>

        <div class="card-meta">
          @if (isUrgent()) {
            <generic-badge [tone]="alertTone()" appearance="solid" size="sm">
              {{ alertLabel() }}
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

      <p class="card-body">{{ visibleBody() }}</p>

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
        height: 100%;
        container-type: inline-size;
      }

      .notification-card {
        position: relative;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        box-sizing: border-box;
        height: 100%;
        align-content: start;
        row-gap: var(--space-1);
        padding: var(--space-3) var(--space-4);
        border: 1px solid var(--border-subtle);
        border-radius: var(--tpi-radius-md);
        background: var(--bg-surface);
        color: var(--tpi-text);
        cursor: pointer;
        transition:
          border-color 0.2s ease,
          background-color 0.2s ease;
        outline: none;
      }

      .notification-card:hover {
        border-color: var(--accent-primary);
      }

      .notification-card:focus-visible {
        outline: 2px solid var(--accent-primary);
        outline-offset: 2px;
      }

      .notification-card.unread {
        background: color-mix(in srgb, var(--accent-primary) 8%, var(--bg-surface));
      }

      .notification-card.urgent {
        border: 2px solid var(--tpi-danger);
        background: linear-gradient(
          180deg,
          color-mix(in srgb, var(--tpi-danger) 8%, transparent) 0%,
          var(--bg-surface) 100%
        );
      }

      .notification-card.urgent:hover {
        border-color: color-mix(in srgb, var(--tpi-danger) 75%, white);
      }

      .notification-card.urgent:focus-visible {
        outline: 2px solid var(--tpi-danger);
        outline-offset: 2px;
      }

      .card-header,
      .mobile-warning-wrapper {
        grid-column: 1 / -1;
      }

      .card-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        margin-bottom: var(--space-1);
      }

      .header-main {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
      }

      .unread-dot {
        flex: none;
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        background: var(--accent-primary);
      }

      .urgent-icon-wrapper {
        color: var(--tpi-danger);
        display: flex;
        align-items: center;
      }

      .normal-icon-wrapper {
        color: var(--tpi-text-secondary);
        display: flex;
        align-items: center;
      }

      .card-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 600;
        color: var(--tpi-text);
        overflow-wrap: anywhere;
      }

      .card-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }

      .timestamp {
        font-size: var(--fs-small);
        color: var(--tpi-text-secondary);
      }

      .card-body {
        margin: 0;
        font-size: var(--fs-body);
        line-height: 1.4;
        color: var(--tpi-text);
        overflow-wrap: anywhere;
      }

      .mobile-warning-wrapper {
        margin: var(--space-2) 0;
      }

      .card-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 0.5rem;
      }

      /* A wide card (the list view) puts the action next to the text; a narrow one stacks it. */
      @container (min-width: 32rem) {
        .notification-card {
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          column-gap: var(--space-3);
        }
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

  /** Tracks local execution state after successful action call. */
  readonly isActionLocallyExecuted = signal<boolean>(false);

  /** Detects mobile screen size for WCAG responsive handling. */
  readonly isMobile = signal<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  /** Resolved person name for a chat title, when the page already looked it up. */
  readonly senderName = input<string | null>(null);

  /** The title as a sentence; a title that was only an id still gets a readable label. */
  readonly visibleTitle = computed(
    () =>
      chatNotificationTitle(this.item().title, this.senderName(), this.item().notificationType) ||
      this.i18n.t('notifications.untitled'),
  );

  readonly visibleBody = computed(() => visibleNoticeBody(this.item().body));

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
      title: this.visibleTitle(),
      body: this.visibleBody(),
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

  isActionDisabled(): boolean {
    const current = this.item();
    return (
      this.executingActionId() === current.id ||
      isActionExecuted(current) ||
      this.isActionLocallyExecuted()
    );
  }

  getActionLabel(): string {
    const current = this.item();
    if (isActionExecuted(current) || this.isActionLocallyExecuted()) {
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
        this.isActionLocallyExecuted.set(true);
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
