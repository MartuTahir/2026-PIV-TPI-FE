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

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericInput,
  GenericDrawer,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { SectionResponse } from '../../data-access/section.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** Editing mode for the section form modal. */
export type SectionFormMode = 'create' | 'edit';
export type SectionEntityKind = 'section' | 'subsection';

/** Normalized value emitted by the section form on submit. */
export interface SectionFormValue {
  title: string;
  description: string;
  isVisible: boolean;
}

const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 1000;

/**
 * Presentational modal to create or edit a cohort section (US #2197 — T2).
 *
 * Validates the title locally (required, trimmed, up to 200 chars), keeps the
 * entered data on server errors, and blocks the submit button while a request
 * is in flight. The parent owns the API call, submitting and requestError state.
 * Focus handling (first field on open, return to opener on close) is provided by
 * the UI Kit modal.
 */
@Component({
  selector: 'app-section-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericInput,
    GenericDrawer,
    GenericSwitch,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      size="lg"
      [dismissable]="!submitting()"
      [confirmClose]="true"
      (closeRequested)="requestClose()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="danger" [title]="errorTitle()">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          [label]="'courses.sectionForm.title' | t"
          [placeholder]="'courses.sectionForm.titlePlaceholder' | t"
          [error]="titleError()"
          [disabled]="submitting()"
          [(value)]="title"
        />

        <!-- An own roadmap unit only keeps its name: nothing else would be saved. -->
        @if (!titleOnly()) {
          <generic-textarea
            [label]="'courses.sectionForm.description' | t"
            [placeholder]="'courses.sectionForm.descriptionPlaceholder' | t"
            [rows]="5"
            [showCount]="true"
            [maxLength]="descriptionMaxLength"
            [error]="descriptionError()"
            [disabled]="submitting()"
            [(value)]="description"
          />

          <generic-switch
            [label]="'courses.sectionForm.visible' | t"
            [disabled]="submitting()"
            [(checked)]="isVisible"
          />
        }

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="requestClose()"
          >
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitLabel() }}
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
export class SectionFormModalComponent {
  readonly mode = input<SectionFormMode>('create');
  readonly entityKind = input<SectionEntityKind>('section');
  /** Existing section to prefill the form when editing. */
  readonly section = input<SectionResponse | null>(null);
  readonly submitting = input(false);
  readonly requestError = input('');
  /**
   * Only the title is offered: an own roadmap unit keeps its name and nothing else, so a
   * description or a visibility typed here would be lost on save.
   */
  readonly titleOnly = input(false);

  readonly submitted = output<SectionFormValue>();
  readonly cancelled = output<void>();

  /** The "discard what you entered?" confirmation is open. */
  readonly discardConfirmOpen = signal(false);

  private readonly i18n = inject(I18nPort);

  // linkedSignal seeds from the section input (edit mode) and stays writable;
  // it only recomputes when section() changes, so user edits are never overwritten.
  readonly title = linkedSignal(() => this.section()?.title ?? '');
  readonly description = linkedSignal(() => this.section()?.description ?? '');
  readonly isVisible = linkedSignal(() => this.section()?.isVisible ?? false);
  readonly hasSubmitted = signal(false);

  protected readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

  readonly modalTitle = computed(() => {
    this.i18n.lang();
    const subsection = this.entityKind() === 'subsection';
    if (this.mode() === 'edit') {
      return this.i18n.t(
        subsection
          ? 'courses.sectionForm.titles.editSubsection'
          : 'courses.sectionForm.titles.editSection',
      );
    }
    return this.i18n.t(
      subsection
        ? 'courses.sectionForm.titles.newSubsection'
        : 'courses.sectionForm.titles.newSection',
    );
  });

  readonly modalSubtitle = computed(() => {
    this.i18n.lang();
    if (this.mode() === 'edit') return this.i18n.t('courses.sectionForm.subtitles.edit');
    return this.i18n.t(
      this.entityKind() === 'subsection'
        ? 'courses.sectionForm.subtitles.subsection'
        : 'courses.sectionForm.subtitles.section',
    );
  });

  readonly errorTitle = computed(() => {
    this.i18n.lang();
    const action = this.mode() === 'edit' ? 'errorEdit' : 'errorCreate';
    return this.i18n.t(`courses.sectionForm.${action}.${this.entityKind()}`);
  });

  readonly submitLabel = computed(() => {
    this.i18n.lang();
    if (this.submitting()) {
      return this.i18n.t(
        this.mode() === 'edit' ? 'courses.common.saving' : 'courses.sectionForm.creating',
      );
    }
    if (this.mode() === 'edit') return this.i18n.t('courses.sectionForm.saveChanges');
    return this.i18n.t(
      this.entityKind() === 'subsection'
        ? 'courses.sectionForm.createSubsection'
        : 'courses.sectionForm.createSection',
    );
  });

  readonly titleError = computed(() => {
    if (!this.hasSubmitted()) return '';
    this.i18n.lang();
    const title = this.title().trim();
    if (!title) return this.i18n.t('courses.sectionForm.errors.titleRequired');
    return title.length <= TITLE_MAX_LENGTH
      ? ''
      : this.i18n.t('courses.sectionForm.errors.titleLength', { max: TITLE_MAX_LENGTH });
  });

  readonly descriptionError = computed(() => {
    if (!this.hasSubmitted() || this.description().length <= DESCRIPTION_MAX_LENGTH) return '';
    this.i18n.lang();
    return this.i18n.t('courses.sectionForm.errors.descriptionLength', {
      max: DESCRIPTION_MAX_LENGTH,
    });
  });

  /** Something differs from what the form opened with. */
  readonly hasEdits = computed(
    () =>
      this.title() !== (this.section()?.title ?? '') ||
      this.description() !== (this.section()?.description ?? '') ||
      this.isVisible() !== (this.section()?.isVisible ?? false),
  );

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

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (this.titleError() || this.descriptionError()) return;

    this.submitted.emit({
      title: this.title().trim(),
      description: this.description().trim(),
      isVisible: this.isVisible(),
    });
  }
}
