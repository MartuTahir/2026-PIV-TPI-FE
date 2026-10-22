import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { GenericButton, GenericCallout, GenericTextarea } from '@2026-p4-fe/ui';

import { httpStatusOf } from '../../../../../core/interceptors/auth.interceptor';
import { TPipe } from '../../../../../core/i18n';
import {
  INTEGRITY_CONTACT_MAX_LENGTH,
  IntegrityContactFlag,
  IntegrityContactResponse,
} from '../../data-access/integrity-contact.models';
import { IntegrityContactService } from '../../data-access/integrity-contact.service';

/** HTTP status the back answers when the alert is already dismissed or confirmed (HU117). */
const RESOLVED_STATUS = 409;

/** A message the professor sent in this view, with whether its notification left. */
export interface SentContact {
  message: string;
  notified: boolean;
}

/**
 * HU117: the professor writes to the student behind an integrity alert and sees whether the notification
 * left. Shown inside the alert detail of HU115, next to the actions of HU116.
 *
 * A `notified: false` answer is not a failure: the contact was recorded and the notification did not go out
 * (notices switched off on the server, or the student id is not valid). The form says so in words, not color.
 * Once the alert is dismissed or confirmed, the form closes and says why (409).
 */
@Component({
  selector: 'app-integrity-contact-form',
  imports: [GenericButton, GenericCallout, GenericTextarea, TPipe],
  templateUrl: './integrity-contact-form.component.html',
  styleUrl: './integrity-contact-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IntegrityContactFormComponent {
  private readonly contacts = inject(IntegrityContactService);

  /** The evaluation the alert belongs to. */
  readonly evaluationId = input.required<string>();
  /** The alert the professor is contacting about. */
  readonly flag = input.required<IntegrityContactFlag>();
  /** Emitted after the back records a contact, with its acknowledgement. */
  readonly contacted = output<IntegrityContactResponse>();

  /** The longest text the back accepts. */
  readonly maxLength = INTEGRITY_CONTACT_MAX_LENGTH;

  /** The text the professor is writing. */
  readonly message = signal('');
  /** The state of the alert: starts as the input says and follows each acknowledgement. */
  readonly status = linkedSignal(() => this.flag().status);
  /** A request is in flight: the form is locked until it answers. */
  readonly sending = signal(false);
  /** The last acknowledgement, to say whether the notification left. */
  readonly notice = signal<IntegrityContactResponse | null>(null);
  /** The last failure, if the last attempt failed. */
  readonly failure = signal<'resolved' | 'unavailable' | null>(null);
  /** The contacts sent in this view, oldest first. The back has no read endpoint for them yet. */
  readonly history = signal<readonly SentContact[]>([]);

  /** The back answered 409: the alert was resolved after this view loaded, and the form closes. */
  readonly closedByServer = signal(false);

  /** A dismissed or confirmed alert takes no more contacts, whether this view knows it or the back does. */
  readonly resolved = computed(
    () => this.closedByServer() || this.status() === 'DISMISSED' || this.status() === 'CONFIRMED',
  );

  /** The button only works with a message that is not blank and while nothing is in flight. */
  readonly canSend = computed(
    () => !this.resolved() && !this.sending() && this.message().trim().length > 0,
  );

  /** Sends the trimmed message to the student and records the acknowledgement. */
  send(): void {
    const text = this.message().trim();
    if (!this.canSend() || !text) {
      return;
    }
    this.sending.set(true);
    this.failure.set(null);
    this.notice.set(null);
    this.contacts.contact(this.evaluationId(), this.flag().flagId, text).subscribe({
      next: response => {
        this.sending.set(false);
        this.message.set('');
        this.status.set(response.flagStatus);
        this.notice.set(response);
        this.history.update(sent => [...sent, { message: text, notified: response.notified }]);
        this.contacted.emit(response);
      },
      error: (error: unknown) => {
        this.sending.set(false);
        if (httpStatusOf(error) === RESOLVED_STATUS) {
          this.closedByServer.set(true);
          this.failure.set('resolved');
          return;
        }
        this.failure.set('unavailable');
      },
    });
  }
}
