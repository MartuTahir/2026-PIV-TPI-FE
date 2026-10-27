import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericInput,
  GenericDrawer,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import {
  LONG_DESCRIPTION_MAX_LENGTH,
  SHORT_DESCRIPTION_MAX_LENGTH,
} from '../../data-access/cohort-settings.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-course-base-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericInput,
    GenericDrawer,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      [title]="'courses.baseForm.title' | t"
      [subtitle]="'courses.baseForm.subtitle' | t"
      size="lg"
      [dismissable]="!submitting()"
      [confirmClose]="true"
      (closeRequested)="requestClose()"
    >
      <form
        class="form"
        (submit)="submit($event)"
        (input)="markEdited()"
        (change)="markEdited()"
        novalidate
      >
        @if (requestError()) {
          <generic-callout tone="danger" [title]="'courses.baseForm.errorTitle' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          [label]="'courses.baseForm.shortName' | t"
          [placeholder]="'courses.baseForm.shortNamePlaceholder' | t"
          [error]="shortNameError()"
          [disabled]="submitting()"
          [(value)]="shortName"
        />

        <generic-input
          [label]="'courses.baseForm.name' | t"
          [placeholder]="'courses.baseForm.namePlaceholder' | t"
          [error]="nameError()"
          [disabled]="submitting()"
          [(value)]="name"
        />

        <generic-textarea
          [label]="'courses.baseForm.shortDescription' | t"
          [placeholder]="'courses.baseForm.shortDescriptionPlaceholder' | t"
          [rows]="2"
          [showCount]="true"
          [maxLength]="shortDescriptionMaxLength"
          [disabled]="submitting()"
          [(value)]="shortDescription"
        />

        <generic-textarea
          [label]="'courses.baseForm.longDescription' | t"
          [placeholder]="'courses.baseForm.longDescriptionPlaceholder' | t"
          [rows]="5"
          [showCount]="true"
          [maxLength]="longDescriptionMaxLength"
          [disabled]="submitting()"
          [(value)]="longDescription"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="requestClose()"
          >
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="submitting()">
            {{ (submitting() ? 'courses.baseForm.creating' : 'courses.baseForm.submit') | t }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>

    <generic-confirm-modal
      [open]="discardConfirmOpen()"
      [title]="'courses.common.discardTitle' | t"
      [message]="'courses.common.discardBody' | t"
      [confirmLabel]="'courses.common.discardConfirm' | t"
      [cancelLabel]="'courses.common.keepEditing' | t"
      [destructive]="true"
      (confirmed)="confirmDiscard()"
      (cancelled)="discardConfirmOpen.set(false)"
    />
  `,
  styles: `
    .form {
      display: grid;
      gap: 1rem;
    }

    .form p {
      margin: 0;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseBaseFormModalComponent {
  private readonly i18n = inject(I18nPort);

  readonly institutionId = input.required<string>();
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly submitted = output<CreateCourseBaseRequest>();
  readonly cancelled = output<void>();

  /** Set once the person types or picks something in the form; nothing to lose before that. */
  readonly hasEdits = signal(false);
  /** The "discard what you entered?" confirmation is open. */
  readonly discardConfirmOpen = signal(false);

  markEdited(): void {
    this.hasEdits.set(true);
  }

  /** X, Escape, the backdrop or Cancel: asks first when something was entered. */
  requestClose(): void {
    if (this.submitting()) return;
    if (this.hasEdits()) {
      this.discardConfirmOpen.set(true);
      return;
    }
    this.cancelled.emit();
  }

  confirmDiscard(): void {
    this.discardConfirmOpen.set(false);
    this.cancelled.emit();
  }

  readonly shortDescriptionMaxLength = SHORT_DESCRIPTION_MAX_LENGTH;
  readonly longDescriptionMaxLength = LONG_DESCRIPTION_MAX_LENGTH;

  readonly shortName = signal('');
  readonly name = signal('');
  readonly shortDescription = signal('');
  readonly longDescription = signal('');
  readonly hasSubmitted = signal(false);

  readonly shortNameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    this.i18n.lang();
    const sName = this.shortName().trim();
    return sName.length <= 50 ? '' : this.i18n.t('courses.baseForm.errors.shortNameLength');
  });

  readonly nameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    this.i18n.lang();
    const name = this.name().trim();
    if (!name) return this.i18n.t('courses.baseForm.errors.nameRequired');
    return name.length <= 200 ? '' : this.i18n.t('courses.baseForm.errors.nameLength');
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (this.shortNameError() || this.nameError()) return;

    const sName = this.shortName().trim();
    const shortDesc = this.shortDescription().trim();
    const longDesc = this.longDescription().trim();

    this.submitted.emit({
      institutionId: this.institutionId(),
      ...(sName ? { shortName: sName } : {}),
      name: this.name().trim(),
      ...(shortDesc ? { shortDescription: shortDesc } : {}),
      ...(longDesc ? { longDescription: longDesc } : {}),
    });
  }
}
