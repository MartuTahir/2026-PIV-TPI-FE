import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

import { languageFailureKey, WriteHttpError } from '../../data-access/write-http-error';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { EvaluationRubricRequest } from '../../data-access/rubric-authoring.models';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';

/**
 * Container of the rubric tab of the authoring screen. It loads the preset
 * catalog and the rubric of the challenge when the tab is opened, saves the
 * rubric and re-presents the stored one when the backend answers a conflict.
 */
@Component({
  selector: 'app-rubric-authoring-tab',
  imports: [GenericButton, GenericCallout, GenericSpinner, RubricEditorComponent, TPipe],
  template: `
    <div class="rubric-tab" [attr.aria-busy]="isLoading()">
      @if (isReady()) {
        <app-rubric-editor
          [profiles]="service.profiles.value() ?? []"
          [rubric]="service.rubric.value()!"
          [languageDescriptor]="languageCatalog.descriptor(service.rubric.value()!.language)"
          [saving]="saving()"
          (saved)="save($event)"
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
  readonly isReady = computed(
    () => this.service.profiles.hasValue() && this.service.rubric.hasValue(),
  );
  readonly hasError = computed(
    () => !!this.service.profiles.error() || !!this.service.rubric.error(),
  );
  readonly isLoading = computed(() => !this.isReady() && !this.hasError());

  private readonly editor = viewChild(RubricEditorComponent);
  /** How many things differ from the saved rubric; the page shows it in its header. */
  readonly pendingChanges = computed(() => this.editor()?.pendingChanges() ?? 0);
  /** Whether there is something to save or discard. */
  readonly isDirty = computed(() => this.pendingChanges() > 0);
  /** Shares the editor button's validation, including confirmation of an unchanged preset. */
  readonly canSaveChanges = computed(() => !this.saving() && (this.editor()?.canSave() ?? false));

  constructor() {
    effect(() => this.service.select(this.challengeId()));
    // Leaving the tab disables both reads, so opening it again fetches fresh data.
    inject(DestroyRef).onDestroy(() => this.service.select(undefined));
  }

  /** Saves from outside the editor with the same path as its own button. */
  saveChanges(): void {
    if (!this.canSaveChanges()) return;
    this.editor()?.save();
  }

  /** Goes back to the last saved rubric. */
  discardChanges(): void {
    if (this.saving()) return;
    this.editor()?.reset();
  }

  save(request: EvaluationRubricRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.service.save(request).subscribe({
      next: saved => {
        this.service.rubric.set(saved);
        this.saving.set(false);
        this.toast.success(this.i18n.t('rubricAuthoring.saved'));
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (error instanceof RubricWriteError && error.status === 409) {
          // The rubric changed meanwhile: read it again and show the stored one.
          this.service.rubric.reload();
          this.toast.warning(this.i18n.t('rubricAuthoring.conflict'));
          return;
        }
        // The backend text never reaches the toast (UUID-010). A 400 rejects the rubric itself (an
        // unknown style check, Style weighted with no active criterion): say so in our own words.
        const languageKey =
          error instanceof WriteHttpError
            ? languageFailureKey(error.code ?? error.type)
            : undefined;
        const invalid = !languageKey && error instanceof RubricWriteError && error.status === 400;
        this.toast.error(
          this.i18n.t(
            languageKey ?? (invalid ? 'rubricAuthoring.invalid' : 'rubricAuthoring.saveError'),
          ),
          invalid ? this.i18n.t('rubricAuthoring.invalidDetail') : undefined,
        );
      },
    });
  }
}
