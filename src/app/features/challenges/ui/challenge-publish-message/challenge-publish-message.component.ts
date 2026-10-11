import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericTextarea } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

import {
  CUSTOM_TEXT_MAX_LENGTH,
  buildFallbackMessage,
  composeNotificationBody,
  formatDueDate,
  stripHtmlToPlainText,
} from './challenge-publish-message.logic';

/** Payload emitted once the docente confirms the personalized message. */
export interface ChallengePublishMessagePayload {
  title: string;
  dueDate: string | Date;
  /** Raw text as typed/pasted by the docente, before sanitization. */
  customText: string;
  /** `customText` with any HTML markup stripped to plain text. */
  sanitizedText: string;
  /** Final notification body, mirroring the backend's exact composition. */
  composedBody: string;
}

/**
 * Presentational field for the docente's personalized notification text
 * (HU2/5, #1129-#1131): character counter + automatic truncation at 300
 * chars, a live preview mirroring the backend's exact message composition,
 * and client-side sanitization so pasted HTML/`<script>` never renders as
 * markup.
 *
 * Self-contained and purely presentational: no HTTP call and no "Publicar"
 * trigger live here. The caller listens to `confirmed` to read the
 * composed payload.
 */
@Component({
  selector: 'app-challenge-publish-message',
  imports: [GenericButton, GenericCallout, GenericTextarea, TPipe],
  templateUrl: './challenge-publish-message.component.html',
  styleUrl: './challenge-publish-message.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengePublishMessageComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly hostElement = inject(ElementRef);

  readonly title = input.required<string>();
  readonly dueDate = input.required<string | Date>();

  /** Emitted with the composed payload when the docente confirms the message. */
  readonly confirmed = output<ChallengePublishMessagePayload>();

  /** Character limit enforced by `generic-textarea`'s native `maxlength`. */
  readonly maxLength = CUSTOM_TEXT_MAX_LENGTH;

  /**
   * The sentence the backend would compose on its own when no custom text is
   * given. Used both as `customText`'s starting value (so the docente sees
   * real, editable text instead of an empty box) and to detect whether they
   * have actually changed it.
   */
  private readonly defaultMessage = computed(() =>
    buildFallbackMessage(this.title(), this.dueDate(), this.locale),
  );

  /**
   * Text shown in the field. Seeded with `defaultMessage` so the docente can
   * edit or clear it directly, rather than starting blank with the default
   * only visible in a separate read-only preview.
   */
  readonly customText = linkedSignal(() => this.defaultMessage());

  /** True while `customText` still matches the untouched seed exactly. */
  private readonly isUntouchedDefault = computed(() => this.customText() === this.defaultMessage());

  /**
   * `customText` for composition purposes: blank while the docente hasn't
   * touched the seeded default, so the backend's own fallback branch is used
   * instead of wrapping the default sentence a second time inside the
   * personalized template.
   */
  private readonly effectiveCustomText = computed(() =>
    this.isUntouchedDefault() ? '' : this.customText(),
  );

  /** `effectiveCustomText`, stripped of any HTML markup and trimmed. */
  readonly sanitizedText = computed(() => stripHtmlToPlainText(this.effectiveCustomText()).trim());

  /** `dueDate`, formatted for display. */
  readonly formattedDueDate = computed(() => formatDueDate(this.dueDate(), this.locale));

  /** Final notification body, mirroring the backend's exact composition. */
  readonly composedBody = computed(() =>
    composeNotificationBody(this.title(), this.dueDate(), this.effectiveCustomText(), this.locale),
  );

  /**
   * Selects the whole field the moment it gains focus, but only while it
   * still holds the untouched seed. This is what actually prevents the
   * duplicated-title bug: without it, typing at the cursor (or pasting)
   * inserts into the seed instead of replacing it, leaving its "Nuevo
   * desafío: ... Fecha límite: ..." boilerplate mixed into what then gets
   * treated as the docente's custom fragment and wrapped a second time. Once
   * the docente has actually edited the text, focusing again must not
   * re-select everything — that would wipe their own edits on the next
   * keystroke.
   */
  onFieldFocus(): void {
    if (!this.isUntouchedDefault()) {
      return;
    }
    const host = this.hostElement.nativeElement as HTMLElement | null;
    host?.querySelector('textarea')?.select();
  }

  onConfirm(): void {
    this.confirmed.emit({
      title: this.title(),
      dueDate: this.dueDate(),
      customText: this.effectiveCustomText(),
      sanitizedText: this.sanitizedText(),
      composedBody: this.composedBody(),
    });
  }
}
