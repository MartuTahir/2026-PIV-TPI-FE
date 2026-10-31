import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericIcon,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { formatIsoDay } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CohortStatus } from '../../data-access/course-cohort.models';
import { COURSES_HELP_TOPICS } from '../../help-topics';

/**
 * Archive action of a Course Cohort (US-06): lists the requirements and asks for
 * confirmation. While the course has not ended yet, the confirmation also asks
 * the user to acknowledge it (CA5) before the archive can be sent.
 */
@Component({
  selector: 'app-cohort-archive-card',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericIcon,
    GenericModal,
    GenericSpinner,
    OverlayFocusDirective,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <article class="side-card archive-card">
      <div class="card-title">
        <generic-icon name="lock" [size]="20" [label]="'courses.archive.title' | t" />
        <h3>{{ 'courses.archive.title' | t }}</h3>
        <app-help-hint [topic]="help.archiveCohort" />
      </div>

      <p class="card-desc">{{ 'courses.archive.description' | t }}</p>

      <ul class="requirements" [attr.aria-label]="'courses.archive.requirementsAria' | t">
        <li>{{ 'courses.archive.requirements.active' | t }}</li>
        <li>{{ 'courses.archive.requirements.noPending' | t }}</li>
        <li>{{ 'courses.archive.requirements.finalStatus' | t }}</li>
        <li>{{ 'courses.archive.requirements.quizzes' | t }}</li>
        <li>{{ 'courses.archive.requirements.evaluations' | t }}</li>
      </ul>

      @if (archiveError() && !confirmationOpen()) {
        <generic-callout
          class="card-callout"
          tone="danger"
          [title]="'courses.settings.archiveErrorTitle' | t"
        >
          <p>{{ archiveError() }}</p>
        </generic-callout>
      }

      <div class="card-footer-action">
        <generic-button
          variant="danger"
          size="sm"
          [disabled]="archiveDisabled()"
          [attr.aria-label]="'courses.archive.title' | t"
          (click)="openConfirmation()"
        >
          {{ 'courses.archive.title' | t }}
        </generic-button>

        @if (status() === 'ARCHIVED') {
          <span class="action-hint">{{ 'courses.archive.alreadyArchived' | t }}</span>
        } @else if (!canWrite()) {
          <span class="action-hint">{{ 'courses.archive.noPermission' | t }}</span>
        } @else if (status() !== 'ACTIVE') {
          <span class="action-hint">{{ 'courses.archive.onlyActive' | t }}</span>
        }
      </div>
    </article>

    <generic-modal
      [(open)]="confirmationOpen"
      [title]="'courses.archive.title' | t"
      [subtitle]="trimmedName()"
      tone="danger"
      size="md"
      [dismissable]="!archiving()"
      [closeLabel]="'courses.archive.closeConfirmation' | t"
    >
      @if (archiveError()) {
        <generic-callout
          class="modal-callout"
          tone="danger"
          [title]="'courses.settings.archiveErrorTitle' | t"
        >
          <p>{{ archiveError() }}</p>
        </generic-callout>
      }

      @if (endsInFuture()) {
        <generic-callout tone="warning" [title]="'courses.archive.earlyTitle' | t">
          <p>{{ earlyArchiveWarning() }}</p>
        </generic-callout>
        <generic-checkbox
          class="early-ack"
          [label]="'courses.archive.earlyAck' | t"
          [(checked)]="earlyArchiveAcknowledged"
          [disabled]="archiving()"
        />
      }

      <p class="modal-message">
        {{ confirmationQuestion() }} {{ 'courses.archive.readOnlyAfter' | t }}
      </p>

      <div footer class="modal-actions">
        <generic-button variant="ghost" [disabled]="archiving()" (click)="closeConfirmation()">
          {{ 'courses.common.cancel' | t }}
        </generic-button>
        <generic-button
          variant="danger"
          [disabled]="confirmDisabled()"
          [attr.aria-label]="'courses.archive.confirmAria' | t"
          (click)="archive.emit()"
        >
          @if (archiving()) {
            <span class="loading-label">
              <generic-spinner size="sm" [label]="'courses.archive.archivingAria' | t" />
              {{ 'courses.archive.archiving' | t }}
            </span>
          } @else {
            {{ 'courses.archive.confirm' | t }}
          }
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    :host {
      display: block;
    }

    h3,
    p {
      margin: 0;
    }

    .side-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      background: var(--tpi-surface);
    }

    .card-title {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .card-title h3 {
      font-size: 1.05rem;
      color: var(--tpi-text);
      margin: 0;
    }

    .card-desc {
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
      line-height: 1.4;
      margin: 0;
    }

    .requirements {
      display: grid;
      gap: 0.35rem;
      margin: 0.25rem 0 0;
      padding-left: 1.25rem;
      font-size: 0.825rem;
      color: var(--tpi-text);
    }

    .card-footer-action {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .action-hint {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .card-callout {
      display: block;
      margin: 0.25rem 0;
    }

    .modal-callout {
      display: block;
      margin-bottom: 1rem;
    }

    .early-ack {
      display: block;
      margin: 0.75rem 0 1rem;
    }

    .modal-message {
      line-height: 1.5;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .loading-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortArchiveCardComponent {
  private readonly i18n = inject(I18nPort);

  /** Current lifecycle status of the cohort. */
  readonly status = input.required<CohortStatus>();
  /** Name shown in the confirmation; the backend may send it as null. */
  readonly cohortName = input<string | null | undefined>('');
  /** Course end date (`YYYY-MM-DD`). */
  readonly endDate = input('');
  /** Whether the course has not ended yet, which requires an extra acknowledgement. */
  readonly endsInFuture = input(false);
  /** Whether the user can archive (GESTOR or professor with write access). */
  readonly canWrite = input(false);
  /** Reason why the cohort cannot be archived, displayed in a danger callout. */
  readonly archiveError = input('');
  /** Help of the archive, beside the card title. */
  protected readonly help = COURSES_HELP_TOPICS;
  /** Whether the archive request is in flight. */
  readonly archiving = input(false);
  /** Whether the confirmation modal is open. */
  readonly confirmationOpen = model(false);

  /** Emitted when the user confirms the archive. */
  readonly archive = output<void>();

  readonly earlyArchiveAcknowledged = signal(false);

  readonly archiveDisabled = computed(
    () => this.status() !== 'ACTIVE' || !this.canWrite() || this.archiving(),
  );
  readonly confirmDisabled = computed(
    () => this.archiving() || (this.endsInFuture() && !this.earlyArchiveAcknowledged()),
  );
  readonly trimmedName = computed(() => (this.cohortName() ?? '').trim());
  readonly confirmationQuestion = computed(() => {
    this.i18n.lang();
    const name = this.trimmedName();
    return name
      ? this.i18n.t('courses.archive.questionNamed', { name })
      : this.i18n.t('courses.archive.question');
  });
  readonly earlyArchiveWarning = computed(() => {
    this.i18n.lang();
    return this.i18n.t('courses.archive.earlyWarning', { date: this.endDateLabel() });
  });
  readonly endDateLabel = computed(() => {
    return formatIsoDay(this.endDate(), this.i18n.locale()) ?? this.endDate();
  });

  openConfirmation(): void {
    if (this.archiveDisabled()) return;
    this.earlyArchiveAcknowledged.set(false);
    this.confirmationOpen.set(true);
  }

  closeConfirmation(): void {
    if (!this.archiving()) {
      this.confirmationOpen.set(false);
    }
  }
}
