import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  ChannelMessageItemComponent,
  CourseChannelMessage,
} from '../channel-message-item/channel-message-item.component';
import { InstitutionalMessageBadgeComponent } from '../institutional-message-badge/institutional-message-badge.component';

/**
 * Presentational view of a direct student-teacher conversation (HU3/4 T07/T08).
 *
 * The header and every teacher message carry the "Mensaje Institucional
 * Docente" badge, and the feed is a polite live region (`role="log"`), so the
 * institutional origin is both visible and announced without stealing focus.
 */
@Component({
  selector: 'app-direct-conversation-view',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    ChannelMessageItemComponent,
    InstitutionalMessageBadgeComponent,
    TPipe,
  ],
  template: `
    <section class="conversation">
      <header class="conversation__header">
        <h2 class="conversation__title">{{ 'chat.teacherDirect.conversationTitle' | t }}</h2>
        @if (institutional()) {
          <app-institutional-message-badge />
        }
      </header>

      @if (isLoading()) {
        <generic-spinner [label]="'chat.teacherDirect.loadingConversation' | t" />
      } @else if (loadError(); as message) {
        <generic-callout tone="red" [title]="'chat.teacherDirect.errorTitle' | t">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="retry.emit()">
            {{ 'chat.teacherDirect.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <div class="conversation__feed" role="log" aria-live="polite" aria-relevant="additions">
          @if (messages().length === 0) {
            <generic-empty-state
              [title]="'chat.teacherDirect.emptyTitle' | t"
              [description]="'chat.teacherDirect.emptyDescription' | t"
            />
          } @else {
            @for (message of messages(); track message.id) {
              <app-channel-message-item
                [message]="message"
                [institutional]="institutional()"
                (appeal)="appeal.emit(message)"
              />
            }
          }
        </div>

        @if (readOnly()) {
          <generic-callout tone="gold" [title]="'chat.teacherDirect.readOnlyTitle' | t">
            <p>{{ 'chat.teacherDirect.readOnlyNotice' | t }}</p>
          </generic-callout>
        }

        @if (sendError(); as message) {
          <generic-callout tone="red" [title]="'chat.teacherDirect.errorTitle' | t">
            <p>{{ message }}</p>
          </generic-callout>
        }

        <form #composer class="conversation__composer" (submit)="$event.preventDefault(); submit()">
          <generic-input
            [label]="'chat.teacherDirect.inputLabel' | t"
            [placeholder]="'chat.teacherDirect.placeholder' | t"
            [disabled]="readOnly() || sending()"
            [value]="draft()"
            (valueChange)="draft.set($event)"
          />
          <generic-button type="submit" [disabled]="!canSend()">
            {{ 'chat.teacherDirect.send' | t }}
          </generic-button>
        </form>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .conversation {
      display: grid;
      gap: 1rem;
      max-width: 48rem;
    }

    .conversation__header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .conversation__title {
      margin: 0;
    }

    .conversation__feed {
      display: grid;
      gap: 0.75rem;
      max-height: 60vh;
      overflow-y: auto;
      padding: 0.5rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-bg, #f9fafb);
    }

    .conversation__composer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectConversationViewComponent {
  readonly messages = input.required<readonly CourseChannelMessage[]>();
  readonly institutional = input(false);
  readonly readOnly = input(false);
  readonly sending = input(false);
  readonly isLoading = input(false);
  readonly loadError = input<string | null>(null);
  readonly sendError = input<string | null>(null);

  readonly send = output<string>();
  readonly appeal = output<CourseChannelMessage>();
  readonly retry = output<void>();

  readonly draft = signal('');

  private readonly composer = viewChild<ElementRef<HTMLElement>>('composer');
  private hasAutoFocused = false;

  constructor() {
    effect(() => {
      const host = this.composer();
      if (host !== undefined && !this.readOnly() && !this.hasAutoFocused) {
        this.hasAutoFocused = true;
        host.nativeElement.querySelector<HTMLElement>('input, textarea')?.focus();
      }
    });
  }

  readonly canSend = computed(
    () => Boolean(this.draft().trim()) && !this.readOnly() && !this.sending(),
  );

  submit(): void {
    const text = this.draft().trim();
    if (!text || this.readOnly() || this.sending()) {
      return;
    }
    this.send.emit(text);
    this.draft.set('');
  }
}
