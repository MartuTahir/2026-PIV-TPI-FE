import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { GroupInvitation } from '../../data-access/chat.models';

/**
 * Invitations to friend groups waiting for the signed-in person (HU-06 T03), at the top of the
 * panel list. Each one says who invited them to which group and lets them accept or decline it.
 */
@Component({
  selector: 'app-chat-group-invitations',
  standalone: true,
  imports: [GenericButton, GenericIcon, TPipe],
  template: `
    <section class="invitations" [attr.aria-label]="'chat.invitations.title' | t">
      <h3 class="invitations__title">
        <generic-icon name="users" [size]="16" aria-hidden="true" />
        {{ 'chat.invitations.title' | t }}
        <span class="invitations__count">({{ invitations().length }})</span>
      </h3>
      <ul class="invitations__list" role="list">
        @for (invitation of invitations(); track invitation.invitationId) {
          <li class="invitations__item">
            <p class="invitations__text">
              {{
                'chat.invitations.invitedBy'
                  | t
                    : {
                        name: invitation.inviterName || ('chat.invitations.someone' | t),
                        group: invitation.groupTitle,
                      }
              }}
            </p>
            <div class="invitations__actions">
              <generic-button
                size="sm"
                type="button"
                class="invitations__accept"
                [disabled]="pendingIds().has(invitation.invitationId)"
                (click)="accept.emit(invitation)"
              >
                {{ 'chat.invitations.accept' | t }}
              </generic-button>
              <generic-button
                variant="ghost"
                size="sm"
                type="button"
                class="invitations__decline"
                [disabled]="pendingIds().has(invitation.invitationId)"
                (click)="decline.emit(invitation)"
              >
                {{ 'chat.invitations.decline' | t }}
              </generic-button>
            </div>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      padding: var(--space-2) var(--space-2) 0;
    }

    .invitations {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--bg-surface-alt);
    }

    .invitations__title {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-ui);
      font-size: var(--fs-ui);
    }

    .invitations__count {
      color: var(--text-secondary);
    }

    .invitations__list {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .invitations__item {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-width: 0;
    }

    /* A long group or person name wraps instead of widening the narrow panel. */
    .invitations__text {
      margin: 0;
      overflow-wrap: anywhere;
      color: var(--text-primary);
      font-size: var(--fs-small);
    }

    .invitations__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatGroupInvitationsComponent {
  /** Invitations still waiting for an answer. */
  readonly invitations = input.required<readonly GroupInvitation[]>();
  /** Ids of the invitations whose answer is in flight; their buttons wait. */
  readonly pendingIds = input<ReadonlySet<string>>(new Set());

  /** The person accepted an invitation. */
  readonly accept = output<GroupInvitation>();
  /** The person declined an invitation. */
  readonly decline = output<GroupInvitation>();
}
