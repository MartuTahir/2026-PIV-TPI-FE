import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { EMPTY, Subject, catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

import { languageFailureKey, WriteHttpError } from '../../data-access/write-http-error';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import {
  IDLE_VALIDATION,
  RubricDocument,
  RubricValidationState,
} from '../../data-access/rubric-document.models';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';

/** Quiet time after the last edit before the rubric is checked against the backend. */
const VALIDATION_DELAY_MS = 400;

/**
 * Container of the rubric tab of the authoring screen. It loads the rubric document of the
 * challenge, the closed catalog of criteria and the ready-made levels when the tab is opened,
 * checks what the professor is editing against the backend (dry run) so the problems show up
 * before saving, and publishes the document. When the backend answers a conflict it re-presents
 * the stored rubric.
 */
@Component({
  selector: 'app-rubric-authoring-tab',
  imports: [GenericButton, GenericCallout, GenericSpinner, RubricEditorComponent, TPipe],
  template: `
    <div class="rubric-tab" [attr.aria-busy]="isLoading()">
      @if (isReady()) {
        <app-rubric-editor
          [document]="service.document.value()!"
          [catalog]="service.catalog.value()!"
          [presets]="service.presets.value()?.presets ?? []"
          [languageDescriptor]="languageCatalog.descriptor(service.document.value()!.language)"
          [validation]="validation()"
          [saving]="saving()"
        />
      } @else if (hasError()) {
        <generic-callout tone="danger" [title]="'rubricAuthoring.loadError' | t">
          <p>{{ 'rubricAuthoring.loadErrorDescription' | t }}</p>
          <generic-button variant="secondary" size="sm" (click)="service.reload()">
            {{ 'rubricAuthoring.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <div class="rubric-loading" aria-live="polite">
          <generic-spinner [label]="'rubricAuthoring.loading' | t" />
          <p>{{ 'rubricAuthoring.loading' | t }}</p>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .rubric-loading {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .rubric-loading p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricAuthoringTabComponent {
  readonly challengeId = input.required<string>();

  readonly service = inject(RubricAuthoringService);
  readonly languageCatalog = inject(LanguageCatalogService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly saving = signal(false);
  /** Outcome of the last dry run for the rubric on screen. */
  readonly validation = signal<RubricValidationState>(IDLE_VALIDATION);
  readonly isReady = computed(
    () => this.service.document.hasValue() && this.service.catalog.hasValue(),
  );
  readonly hasError = computed(
    () => !!this.service.document.error() || !!this.service.catalog.error(),
  );
  readonly isLoading = computed(() => !this.isReady() && !this.hasError());

  private readonly editor = viewChild(RubricEditorComponent);
  /** How many things differ from the saved rubric; the page shows it in its header. */
  readonly pendingChanges = computed(() => this.editor()?.pendingChanges() ?? 0);
  /** Whether there is something to save or discard. */
  readonly isDirty = computed(() => this.pendingChanges() > 0);
  /** Shares the editor's validation, including the problems the backend already found. */
  readonly canSaveChanges = computed(() => !this.saving() && (this.editor()?.canSave() ?? false));

  private readonly checkRequests = new Subject<RubricDocument>();

  constructor() {
    effect(() => this.service.select(this.challengeId()));
    // Leaving the tab disables every read, so opening it again fetches fresh data.
    inject(DestroyRef).onDestroy(() => this.service.select(undefined));

    // Every edit is checked once the professor pauses, so the problems appear before saving.
    effect(() => {
      const document = this.editor()?.builtDocument();
      if (document) this.checkRequests.next(document);
    });
    this.checkRequests
      .pipe(
        debounceTime(VALIDATION_DELAY_MS),
        tap(document => this.validation.set({ ...IDLE_VALIDATION, status: 'checking', document })),
        switchMap(document =>
          this.service.validate(document).pipe(
            map((result): RubricValidationState => ({
              status: 'valid',
              document,
              result,
              issues: [],
            })),
            catchError((error: unknown) => of(this.failedCheck(document, error))),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(state => untracked(() => this.validation.set(state)));
  }

  /** Saves from outside the editor: checks the rubric once more and then publishes it. */
  saveChanges(): void {
    const document = this.editor()?.builtDocument();
    if (!this.canSaveChanges() || !document) return;
    this.saving.set(true);
    this.service
      .validate(document)
      .pipe(
        tap(result => this.validation.set({ status: 'valid', document, result, issues: [] })),
        switchMap(() => this.service.saveDocument(document)),
        // The stored document is read again so the editor starts over from what was published.
        switchMap(() =>
          this.service.refreshDocument().pipe(
            catchError(() => {
              this.service.document.reload();
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe({
        complete: () => {
          this.saving.set(false);
          this.toast.success(this.i18n.t('rubricAuthoring.saved'));
        },
        error: (error: unknown) => this.handleSaveError(document, error),
      });
  }

  /** Goes back to the last saved rubric. */
  discardChanges(): void {
    if (this.saving()) return;
    this.editor()?.reset();
  }

  private failedCheck(document: RubricDocument, error: unknown): RubricValidationState {
    const issues = error instanceof RubricWriteError ? error.issues : [];
    return issues.length > 0
      ? { status: 'invalid', document, result: null, issues }
      : { status: 'failed', document, result: null, issues: [] };
  }

  private handleSaveError(document: RubricDocument, error: unknown): void {
    this.saving.set(false);
    if (error instanceof RubricWriteError && error.status === 409) {
      // The rubric changed meanwhile: read it again and show the stored one.
      this.service.document.reload();
      this.toast.warning(this.i18n.t('rubricAuthoring.conflict'));
      return;
    }
    if (error instanceof RubricWriteError && error.issues.length > 0) {
      // The problems are marked on the rubric itself, next to what has to change.
      this.validation.set(this.failedCheck(document, error));
      this.toast.error(this.i18n.t('rubricAuthoring.saveInvalid'));
      return;
    }
    // A 400 explains itself: show the backend text as it comes next to the generic message.
    const detail =
      error instanceof RubricWriteError && error.status === 400 ? error.detail : undefined;
    this.toast.error(
      this.i18n.t(
        error instanceof WriteHttpError
          ? (languageFailureKey(error.code ?? error.type) ?? 'rubricAuthoring.saveError')
          : 'rubricAuthoring.saveError',
      ),
      detail,
    );
  }
}
