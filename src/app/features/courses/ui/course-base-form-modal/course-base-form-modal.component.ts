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
  GenericInput,
  GenericDrawer,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-course-base-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericDrawer,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      [title]="'courses.baseModal.title' | t"
      [subtitle]="'courses.baseModal.subtitle' | t"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="danger" [title]="'courses.baseModal.requestErrorTitle' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          [label]="'courses.baseModal.shortNameLabel' | t"
          [placeholder]="'courses.baseModal.shortNamePlaceholder' | t"
          [error]="shortNameError()"
          [disabled]="submitting()"
          [(value)]="shortName"
        />

        <generic-input
          [label]="'courses.baseModal.nameLabel' | t"
          [placeholder]="'courses.baseModal.namePlaceholder' | t"
          [error]="nameError()"
          [disabled]="submitting()"
          [(value)]="name"
        />

        <generic-input
          [label]="'courses.baseModal.shortDescLabel' | t"
          [placeholder]="'courses.baseModal.shortDescPlaceholder' | t"
          [error]="shortDescriptionError()"
          [disabled]="submitting()"
          [(value)]="shortDescription"
        />

        <generic-textarea
          [label]="'courses.baseModal.longDescLabel' | t"
          [placeholder]="'courses.baseModal.longDescPlaceholder' | t"
          [rows]="5"
          [showCount]="true"
          [maxLength]="4000"
          [error]="longDescriptionError()"
          [disabled]="submitting()"
          [(value)]="longDescription"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'courses.baseModal.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="submitting()">
            {{ (submitting() ? 'courses.baseModal.creating' : 'courses.baseModal.create') | t }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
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

  readonly shortName = signal('');
  readonly name = signal('');
  readonly shortDescription = signal('');
  readonly longDescription = signal('');
  readonly hasSubmitted = signal(false);

  readonly shortNameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const sName = this.shortName().trim();
    return sName.length <= 50 ? '' : this.i18n.t('courses.baseModal.errShortName');
  });

  readonly nameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const name = this.name().trim();
    if (!name) return this.i18n.t('courses.baseModal.errNameRequired');
    return name.length <= 200 ? '' : this.i18n.t('courses.baseModal.errNameLength');
  });

  readonly shortDescriptionError = computed(() => {
    if (!this.hasSubmitted()) return '';
    return this.shortDescription().length <= 255
      ? ''
      : this.i18n.t('courses.baseModal.errShortDesc');
  });

  readonly longDescriptionError = computed(() => {
    if (!this.hasSubmitted() || this.longDescription().length <= 4000) return '';
    return this.i18n.t('courses.baseModal.errLongDesc');
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (
      this.shortNameError() ||
      this.nameError() ||
      this.shortDescriptionError() ||
      this.longDescriptionError()
    )
      return;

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
