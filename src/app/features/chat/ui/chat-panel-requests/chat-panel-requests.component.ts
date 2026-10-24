import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  GenericAvatar,
  GenericButton,
  GenericEmptyState,
  GenericSegmented,
  GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  GroupInvitation,
  MessageRequest,
  MessageRequestFolder,
} from '../../data-access/chat.models';

/**
 * Requests tab of the floating chat panel: what waits for the person's answer. "Recibidas" holds
 * the message requests from people who share a course and the invitations to friend groups; "SPAM"
 * the message requests from everybody else. Each row says who and what, with accept and decline.
 */
@Component({
  selector: 'app-chat-panel-requests',
  standalone: true,
  imports: [GenericAvatar, GenericButton, GenericEmptyState, GenericSegmented, TPipe],
  template: `
    <div class="requests">
      <generic-segmented
        class="requests-folders"
        size="sm"
        [label]="'chat.requests.folders' | t"
        [options]="folderOptions()"
        [value]="folder()"
        (valueChange)="pickFolder($event)"
      />

      <div class="requests-heading">
        <span class="requests-heading-label">{{ 'chat.requests.pending' | t }}</span>
        <span class="requests-heading-new">{{ 'chat.requests.new' | t: { count: count() } }}</span>
      </div>

      @if (count() === 0) {
        <generic-empty-state
          [title]="'chat.requests.empty.title' | t"
          [description]="
            (folder() === 'SPAM' ? 'chat.requests.empty.spam' : 'chat.requests.empty.inbox') | t
          "
        />
      } @else {
        <ul class="requests-list" role="list">
          @if (folder() === 'INBOX') {
            @for (invitation of invitations(); track invitation.invitationId) {
              <li class="request">
                <generic-avatar
                  size="md"
                  [name]="invitation.inviterName || someone()"
                  aria-hidden="true"
                />
                <div class="request-body">
                  <span class="request-name">{{ invitation.inviterName || someone() }}</span>
                  <span class="request-text">
                    {{ 'chat.requests.invitedTo' | t: { group: invitation.groupTitle } }}
                  </span>
                  <div class="request-actions">
                    <generic-button
                      size="sm"
                      type="button"
                      class="request-accept"
                      [disabled]="pendingIds().has(invitation.invitationId)"
                      (click)="acceptInvitation.emit(invitation)"
                    >
                      {{ 'chat.requests.accept' | t }}
                    </generic-button>
                    <generic-button
                      variant="ghost"
                      size="sm"
                      type="button"
                      class="request-decline"
                      [disabled]="pendingIds().has(invitation.invitationId)"
                      (click)="declineInvitation.emit(invitation)"
                    >
                      {{ 'chat.requests.decline' | t }}
                    </generic-button>
                  </div>
                </div>
              </li>
            }
          }
          @for (request of requests(); track request.requestId) {
            <li class="request">
              <generic-avatar
                size="md"
                [name]="request.requesterName || someone()"
                aria-hidden="true"
              />
              <div class="request-body">
                <span class="request-name">{{ request.requesterName || someone() }}</span>
                <span class="request-text">
                  {{ request.preview || ('chat.requests.wantsToWrite' | t) }}
                </span>
                <div class="request-actions">
                  <generic-button
                    size="sm"
                    type="button"
                    class="request-accept"
                    [disabled]="pendingIds().has(request.requestId)"
                    (click)="acceptRequest.emit(request)"
                  >
                    {{ 'chat.requests.accept' | t }}
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    type="button"
                    class="request-decline"
                    [disabled]="pendingIds().has(request.requestId)"
                    (click)="declineRequest.emit(request)"
                  >
                    {{ 'chat.requests.decline' | t }}
                  </generic-button>
                </div>
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .requests {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-2);
    }

    .requests-folders {
      display: block;
    }

    /* "Solicitudes pendientes" on the left, how many are new on the right. */
    .requests-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
      padding: 0 var(--space-1);
      font-family: var(--font-ui);
      font-size: var(--fs-small);
    }

    .requests-heading-label {
      color: var(--text-muted);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .requests-heading-new {
      color: var(--tpi-success);
      font-weight: 600;
    }

    .requests-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .request {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      min-width: 0;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
    }

    .request-body {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .request-name {
      overflow: hidden;
      color: var(--text-primary);
      font-family: var(--font-ui);
      font-size: var(--fs-ui);
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* A long preview or group name wraps instead of widening the narrow panel. */
    .request-text {
      overflow-wrap: anywhere;
      color: var(--text-muted);
      font-size: var(--fs-small);
    }

    .request-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-1);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelRequestsComponent {
  /** Folder on screen. */
  readonly folder = input<MessageRequestFolder>('INBOX');
  /** Message requests of the folder on screen. */
  readonly requests = input<readonly MessageRequest[]>([]);
  /** Invitations to friend groups, listed with the received requests. */
  readonly invitations = input<readonly GroupInvitation[]>([]);
  /** How many requests wait in SPAM, for its chip. */
  readonly spamCount = input(0);
  /** Ids of the requests and invitations whose answer is in flight; their buttons wait. */
  readonly pendingIds = input<ReadonlySet<string>>(new Set());

  readonly folderChange = output<MessageRequestFolder>();
  readonly acceptRequest = output<MessageRequest>();
  readonly declineRequest = output<MessageRequest>();
  readonly acceptInvitation = output<GroupInvitation>();
  readonly declineInvitation = output<GroupInvitation>();

  private readonly i18n = inject(I18nPort);
  /** Stands for a person Users could not name. */
  protected readonly someone = this.i18n.translate('chat.requests.someone');

  /** What the folder on screen holds. */
  readonly count = computed(
    () => this.requests().length + (this.folder() === 'INBOX' ? this.invitations().length : 0),
  );

  readonly folderOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const spam = this.spamCount();
    return [
      { value: 'INBOX', label: this.i18n.t('chat.requests.inbox') },
      {
        value: 'SPAM',
        label: this.i18n.t('chat.requests.spam'),
        count: spam > 0 ? spam : undefined,
      },
    ];
  });

  pickFolder(value: string): void {
    if (value === 'INBOX' || value === 'SPAM') {
      this.folderChange.emit(value);
    }
  }
}
