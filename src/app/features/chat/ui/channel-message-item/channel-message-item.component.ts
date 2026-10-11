import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { InstitutionalMessageBadgeComponent } from '../institutional-message-badge/institutional-message-badge.component';

/** One line of a course channel, already resolved for the view. */
export interface CourseChannelMessage {
  readonly id: string;
  readonly text: string;
  readonly from: 'me' | 'them';
  /** Platform role of the author, or `null` when it cannot be resolved. */
  readonly authorRole: string | null;
  readonly status: 'SENDING' | 'DELIVERED' | 'BLOCKED' | 'FAILED';
}

/**
 * One message bubble of a course channel with the author's role label.
 *
 * The role is never conveyed by colour alone: the chip carries text and an
 * accessible name, so it survives colour blindness and screen readers
 * (WCAG 2.2 AA).
 */
@Component({
  selector: 'app-channel-message-item',
  standalone: true,
  imports: [TPipe, InstitutionalMessageBadgeComponent],
  template: `
    <article class="message" [class.message--me]="message().from === 'me'">
      @if (roleLabelKey() || showInstitutional()) {
        <div class="message__meta">
          @if (roleLabelKey()) {
            <span class="message__role" [attr.aria-label]="roleAriaKey() | t">
              {{ roleLabelKey() | t }}
            </span>
          }
          @if (showInstitutional()) {
            <app-institutional-message-badge />
          }
        </div>
      }
      <p class="message__text">{{ message().text }}</p>
      @if (message().status === 'SENDING') {
        <span class="message__status" role="status">{{ 'chat.courseChannel.sending' | t }}</span>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }

    .message {
      display: grid;
      gap: 0.25rem;
      max-width: 42rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
    }

    .message--me {
      margin-left: auto;
    }

    .message__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .message__role {
      width: fit-content;
      padding: 0.125rem 0.5rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary, #4b5563);
    }

    .message__text {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .message__status {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelMessageItemComponent {
  readonly message = input.required<CourseChannelMessage>();
  /** When true, teacher messages also carry the institutional badge (HU3/4). */
  readonly institutional = input(false);

  readonly roleLabelKey = computed(() => this.roleKeys().label);
  readonly roleAriaKey = computed(() => this.roleKeys().aria);
  readonly showInstitutional = computed(() => this.institutional() && this.isTeacher());

  private readonly isTeacher = computed(() => {
    const role = this.message().authorRole;
    return role === 'PROFESSOR' || role === 'TEACHER';
  });

  private readonly roleKeys = computed<{ label: string; aria: string }>(() => {
    const role = this.message().authorRole;
    if (role === 'PROFESSOR' || role === 'TEACHER') {
      return {
        label: 'chat.courseChannel.roleProfessor',
        aria: 'chat.courseChannel.roleProfessorAria',
      };
    }
    if (role === 'STUDENT') {
      return {
        label: 'chat.courseChannel.roleStudent',
        aria: 'chat.courseChannel.roleStudentAria',
      };
    }
    return { label: '', aria: '' };
  });
}
