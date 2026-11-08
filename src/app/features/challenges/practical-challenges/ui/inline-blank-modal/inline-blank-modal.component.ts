import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericInput, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { InlineBlankKind } from '../../data-access/inline-attempt.models';
import { BlankSettings, cleanAlternatives } from '../../data-access/inline-workbench';

/**
 * Configuration of one blank of a code completion, only for the professor: its correct answer and,
 * one per line, the wrong options the student picks from or the other answers accepted when the
 * student writes. A save is refused, with the reason on its field, when the correct answer is empty
 * or an options blank has no wrong option. Removing the blank asks first, in the same dialog, and
 * puts its correct answer back in the code. Each opening starts from the saved values.
 */
@Component({
  selector: 'app-inline-blank-modal',
  imports: [
    GenericButton,
    GenericInput,
    GenericModal,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-modal
      size="sm"
      [open]="open()"
      [title]="
        (confirmingRemoval()
          ? 'inlineWorkbench.blankModal.removeTitle'
          : 'inlineWorkbench.blankModal.title'
        ) | t: { n: number() }
      "
      [subtitle]="'inlineWorkbench.blankModal.subtitle' | t: { line: line() }"
      [closeLabel]="'common.actions.close' | t"
      (closed)="close()"
    >
      <!-- One root per branch, so the footer of each branch is projected into the footer slot. -->
      @if (confirmingRemoval()) {
        <p class="message">{{ 'inlineWorkbench.blankModal.removeMessage' | t }}</p>
      } @else {
        <div class="fields">
          <generic-input
            #correctField
            autocomplete="off"
            [label]="'inlineWorkbench.blankModal.correct' | t"
            [hint]="'inlineWorkbench.blankModal.correctHint' | t"
            [required]="true"
            [value]="correctDraft()"
            [error]="correctError()"
            (valueChange)="correctDraft.set($event); correctError.set('')"
          />
          <div #alternativesField>
            <generic-textarea
              [label]="
                (mode() === 'FREE_TEXT'
                  ? 'inlineWorkbench.blankModal.accepted'
                  : 'inlineWorkbench.blankModal.wrong'
                ) | t
              "
              [hint]="
                (mode() === 'FREE_TEXT'
                  ? 'inlineWorkbench.blankModal.acceptedHint'
                  : 'inlineWorkbench.blankModal.wrongHint'
                ) | t
              "
              [required]="mode() === 'OPTIONS'"
              [rows]="4"
              [value]="alternativesDraft()"
              [error]="alternativesError()"
              (valueChange)="alternativesDraft.set($event); alternativesError.set('')"
            />
          </div>
        </div>
      }
      @if (confirmingRemoval()) {
        <div footer class="actions">
          <generic-button #keepButton variant="ghost" (click)="confirmingRemoval.set(false)">
            {{ 'common.actions.cancel' | t }}
          </generic-button>
          <generic-button variant="danger" (click)="removed.emit()">
            {{ 'inlineWorkbench.blankModal.removeConfirm' | t }}
          </generic-button>
        </div>
      } @else {
        <div footer class="actions">
          <generic-button class="remove" variant="ghost" destructive (click)="askRemoval()">
            {{ 'inlineWorkbench.blankModal.remove' | t }}
          </generic-button>
          <generic-button variant="ghost" (click)="close()">
            {{ 'common.actions.cancel' | t }}
          </generic-button>
          <generic-button variant="primary" (click)="save()">
            {{ 'common.actions.save' | t }}
          </generic-button>
        </div>
      }
    </generic-modal>
  `,
  styleUrl: './inline-blank-modal.component.css',
})
export class InlineBlankModalComponent {
  /** Whether the dialog is open. */
  readonly open = input(false);
  /** Number of the blank in the code. */
  readonly number = input(0);
  /** Line of the code where the blank sits. */
  readonly line = input(0);
  /** How the student answers the blanks of the challenge. */
  readonly mode = input<InlineBlankKind>('OPTIONS');
  /** The correct answer saved. */
  readonly correct = input('');
  /** The wrong options or accepted answers saved. */
  readonly alternatives = input<readonly string[]>([]);
  /** Emits the configuration to apply. */
  readonly saved = output<BlankSettings>();
  /** Emits when the professor confirmed the removal of the blank. */
  readonly removed = output<void>();
  /** Emits when the dialog closes without changes. */
  readonly closed = output<void>();

  readonly confirmingRemoval = signal(false);
  readonly correctError = signal('');
  readonly alternativesError = signal('');
  /** The correct answer as it is typed. */
  readonly correctDraft = signal('');
  /** The alternatives as they are typed, one per line. */
  readonly alternativesDraft = signal('');

  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly correctField = viewChild<GenericInput>('correctField');
  private readonly alternativesField = viewChild<ElementRef<HTMLElement>>('alternativesField');
  private readonly keepButton = viewChild<GenericButton>('keepButton');

  constructor() {
    // Each opening starts from what is saved, forgetting what a closed opening left typed.
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.correctDraft.set(this.correct());
        this.alternativesDraft.set(this.alternatives().join('\n'));
        this.confirmingRemoval.set(false);
        this.correctError.set('');
        this.alternativesError.set('');
      });
    });
  }

  /** Applies the configuration, or says on its field what keeps it from being saved. */
  save(): void {
    const correct = this.correctDraft().trim();
    const alternatives = cleanAlternatives(this.alternativesDraft().split('\n'), correct);
    this.correctError.set(
      correct === '' ? this.i18n.t('inlineWorkbench.blankModal.correctRequired') : '',
    );
    this.alternativesError.set(
      this.mode() === 'OPTIONS' && alternatives.length === 0
        ? this.i18n.t('inlineWorkbench.blankModal.wrongRequired')
        : '',
    );
    if (this.correctError()) {
      this.correctField()?.focus();
      return;
    }
    if (this.alternativesError()) {
      this.alternativesField()?.nativeElement.querySelector('textarea')?.focus();
      return;
    }
    this.saved.emit({ correct, alternatives });
  }

  /** Asks to confirm the removal in the same dialog and moves the focus to staying. */
  askRemoval(): void {
    this.confirmingRemoval.set(true);
    afterNextRender(() => this.keepButton()?.focus(), { injector: this.injector });
  }

  /** Closes without changes, forgetting a pending removal or field errors. */
  close(): void {
    this.confirmingRemoval.set(false);
    this.correctError.set('');
    this.alternativesError.set('');
    this.closed.emit();
  }
}
