import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericDateTimeField,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { AssignModeratorRequest } from '../../data-access/community.models';

/** Longest reason the backend accepts for an assignment. */
export const MAX_ASSIGN_REASON_LENGTH = 1000;

/** Fields of the form that can carry an error. */
export type AssignField = 'student' | 'expiresAt' | 'reason';

/** One option of the student picker. */
export interface StudentOption {
  readonly value: string;
  readonly label: string;
}

const ERROR_PREFIX = 'community.moderators.assign.errors.';

/**
 * Form that assigns a cohort student as moderator, hosted in a side drawer. It only
 * validates and emits; the host sends the request, shows server errors and closes it.
 */
@Component({
  selector: 'app-community-moderator-assign-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButtonStyle,
    GenericCallout,
    GenericDateTimeField,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (openChange)="open.set($event)"
      (closed)="closed.emit()"
      side="right"
      [title]="'community.moderators.assign.title' | t"
      [subtitle]="'community.moderators.assign.subtitle' | t"
      [closeLabel]="'community.moderators.assign.closeLabel' | t"
    >
      <form class="assign" novalidate (submit)="$event.preventDefault()">
        <p class="assign-required">{{ 'community.moderators.assign.requiredText' | t }}</p>

        @if (actionMessage()) {
          <generic-callout tone="danger" [live]="true">{{ actionMessage() }}</generic-callout>
        }

        <generic-input
          [label]="'community.moderators.assign.searchLabel' | t"
          [hint]="'community.moderators.assign.searchHint' | t"
          [placeholder]="'community.moderators.assign.searchPlaceholder' | t"
          [disabled]="saving()"
          [value]="search()"
          (valueChange)="onSearch($event)"
        />

        <generic-select
          [label]="'community.moderators.assign.studentLabel' | t"
          [hint]="'community.moderators.assign.studentHint' | t"
          [placeholder]="'community.moderators.assign.studentPlaceholder' | t"
          [required]="true"
          [disabled]="saving()"
          [options]="pickerOptions()"
          [error]="errorText('student')"
          [value]="student()"
          (valueChange)="onStudent($event)"
        />

        <generic-textarea
          [label]="'community.moderators.assign.reasonLabel' | t"
          [hint]="'community.moderators.assign.reasonHint' | t"
          [placeholder]="'community.moderators.assign.reasonPlaceholder' | t"
          [maxLength]="maxReasonLength"
          [showCount]="true"
          [rows]="4"
          [disabled]="saving()"
          [error]="errorText('reason')"
          [value]="reason()"
          (valueChange)="onReason($event)"
        />

        <generic-date-time-field
          [label]="'community.moderators.assign.expiresAtLabel' | t"
          [hint]="'community.moderators.assign.expiresAtHint' | t"
          [disabled]="saving()"
          [error]="errorText('expiresAt')"
          [value]="expiresAt()"
          (valueChange)="onExpiresAt($event)"
        />
      </form>

      <div footer class="assign-actions">
        <button genericButton type="button" variant="secondary" (click)="cancel()">
          {{ 'community.moderators.assign.cancel' | t }}
        </button>
        <button
          genericButton
          type="button"
          variant="primary"
          [disabled]="saving()"
          (click)="submit()"
        >
          {{
            (saving()
              ? 'community.moderators.assign.submitting'
              : 'community.moderators.assign.submit'
            ) | t
          }}
        </button>
      </div>
    </generic-drawer>
  `,
  styleUrl: './moderator-assign-drawer.component.css',
})
export class ModeratorAssignDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Whether the drawer is on screen. */
  readonly open = model(false);

  /** Students that can still be assigned. */
  readonly studentOptions = input<StudentOption[]>([]);

  /** Whether the assignment is being sent. */
  readonly saving = input(false);

  /** i18n keys of the errors the backend attached to a field. */
  readonly serverErrors = input<Partial<Record<AssignField, string>>>({});

  /** i18n key of a failure that belongs to no field, or `null`. */
  readonly actionError = input<string | null>(null);

  /** The valid request the user submitted. */
  readonly submitted = output<AssignModeratorRequest>();

  /** The user asked to close the drawer (cancel, Esc, backdrop or close button). */
  readonly closed = output<void>();

  /** The user typed in the student search; the host narrows `studentOptions` by it. */
  readonly studentSearch = output<string>();

  /** The user changed a field, so the host can drop the server errors. */
  readonly edited = output<void>();

  protected readonly maxReasonLength = MAX_ASSIGN_REASON_LENGTH;
  protected readonly student = signal('');
  protected readonly search = signal('');

  /** The chosen student, kept apart because a new search can drop it from `studentOptions`. */
  private readonly chosen = signal<StudentOption | null>(null);

  /** Options of the picker: the search results plus the chosen student, so it stays selected. */
  protected readonly pickerOptions = computed(() => {
    const options = this.studentOptions();
    const chosen = this.chosen();
    return chosen && !options.some(o => o.value === chosen.value) ? [chosen, ...options] : options;
  });
  protected readonly reason = signal('');
  protected readonly expiresAt = signal('');

  /** Set on the first submit; from then on errors follow the current values. */
  private readonly attempted = signal(false);

  /** Fields edited since the server errors last changed; their server error is stale. */
  private readonly editedSinceServer = linkedSignal<
    Partial<Record<AssignField, string>>,
    ReadonlySet<AssignField>
  >({
    source: this.serverErrors,
    computation: () => new Set<AssignField>(),
  });

  /** Client-side error key per field, derived from the current values. */
  private readonly clientErrors = computed<Partial<Record<AssignField, string>>>(() => {
    const errors: Partial<Record<AssignField, string>> = {};
    if (!this.student()) errors.student = `${ERROR_PREFIX}studentRequired`;
    if (this.reason().trim().length > MAX_ASSIGN_REASON_LENGTH) {
      errors.reason = `${ERROR_PREFIX}reasonTooLong`;
    }
    const expiry = this.expiresAt();
    if (expiry && !(new Date(expiry).getTime() > Date.now())) {
      errors.expiresAt = `${ERROR_PREFIX}expiresAtPast`;
    }
    return errors;
  });

  /** Error key per field: a fresh server error wins over the client validation. */
  private readonly errorKeys = computed<Partial<Record<AssignField, string>>>(() => {
    const server = this.serverErrors();
    const stale = this.editedSinceServer();
    const client = this.attempted() ? this.clientErrors() : {};
    const result: Partial<Record<AssignField, string>> = {};
    for (const field of ['student', 'reason', 'expiresAt'] as const) {
      const fresh = stale.has(field) ? undefined : server[field];
      const key = fresh ?? client[field];
      if (key) result[field] = key;
    }
    return result;
  });

  protected readonly actionMessage = computed(() => this.message(this.actionError()));

  constructor() {
    // A closed drawer starts the next assignment from an empty form.
    effect(() => {
      if (!this.open()) untracked(() => this.reset());
    });
    // The submit button is disabled while saving, so a rejected save leaves the focus on the
    // page body: send it to the first field the server flagged (DOM order = field order).
    effect(() => {
      const failed = Object.keys(this.serverErrors()).length > 0;
      if (this.open() && !this.saving() && failed) untracked(() => this.focusFirstInvalid());
    });
  }

  protected errorText(field: AssignField): string {
    return this.message(this.errorKeys()[field] ?? null);
  }

  protected onStudent(value: string): void {
    this.student.set(value);
    this.chosen.set(this.pickerOptions().find(o => o.value === value) ?? null);
    this.touch('student');
  }

  protected onSearch(term: string): void {
    this.search.set(term);
    this.studentSearch.emit(term);
  }

  protected onReason(value: string): void {
    this.reason.set(value);
    this.touch('reason');
  }

  protected onExpiresAt(value: string): void {
    this.expiresAt.set(value);
    this.touch('expiresAt');
  }

  protected cancel(): void {
    this.open.set(false);
    this.closed.emit();
  }

  /** Validates and emits the request, or focuses the first invalid field. */
  protected submit(): void {
    this.attempted.set(true);
    if (Object.keys(this.clientErrors()).length > 0) {
      this.focusFirstInvalid();
      return;
    }
    const reason = this.reason().trim();
    const expiry = this.expiresAt();
    this.submitted.emit({
      studentUserId: this.student(),
      ...(reason ? { reason } : {}),
      ...(expiry ? { expiresAt: new Date(expiry).toISOString() } : {}),
    });
  }

  private touch(field: AssignField): void {
    this.editedSinceServer.update(stale => new Set(stale).add(field));
    this.edited.emit();
  }

  private reset(): void {
    this.attempted.set(false);
    this.student.set('');
    this.chosen.set(null);
    this.search.set('');
    this.studentSearch.emit('');
    this.reason.set('');
    this.expiresAt.set('');
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () => {
        // The drawer renders in place, so the invalid control is inside this host.
        this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Translates with the active language as the reactivity anchor of the computed. */
  private message(key: string | null): string {
    this.i18n.lang();
    return key ? this.i18n.t(key) : '';
  }
}
