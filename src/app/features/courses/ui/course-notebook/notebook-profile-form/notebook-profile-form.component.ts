import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import {
  NotebookAnswerLength,
  NotebookDepth,
  NotebookProfile,
  NotebookProfileInput,
  NotebookTeachingStyle,
  NotebookTone,
} from '../../../data-access/notebook.models';

/** Letters, numbers, spaces and `. ' -` only, as the backend validates `display_name`. */
const DISPLAY_NAME = /^[\p{L}\p{N} .'-]*$/u;

type OptionField = 'tone' | 'teachingStyle' | 'depth' | 'answerLength';

/**
 * How the notebook agent explains: tone, teaching style, depth, length, a name and short
 * instructions. They never change the agent's rules; the backend refuses texts that try.
 */
@Component({
  selector: 'app-notebook-profile-form',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './notebook-profile-form.component.html',
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .notebook-profile {
      display: grid;
      gap: var(--space-4);
    }
    .notebook-profile-source {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .notebook-profile-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      justify-content: space-between;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookProfileFormComponent {
  readonly profile = input.required<NotebookProfile>();
  /** Whether a conversation (not the default) is open: then the profile can also become default. */
  readonly inConversation = input(false);
  readonly saving = input(false);
  /** Message of the last failed save, already translated. */
  readonly error = input<string | null>(null);
  /** Translates one option value, `notebook.profile.<field>.<value>`. */
  readonly optionLabel = input.required<(field: OptionField, value: string) => string>();

  readonly save = output<NotebookProfileInput>();
  readonly resetProfile = output<void>();

  protected readonly displayName = signal('');
  protected readonly tone = signal<string>('');
  protected readonly teachingStyle = signal<string>('');
  protected readonly depth = signal<string>('');
  protected readonly answerLength = signal<string>('');
  protected readonly instructions = signal('');
  protected readonly saveAsDefault = signal(false);

  protected readonly nameInvalid = computed(() => !DISPLAY_NAME.test(this.displayName()));
  protected readonly options = computed(() => {
    const catalog = this.profile().options;
    const label = this.optionLabel();
    const of = (field: OptionField, values: readonly string[]): GenericSelectOption[] =>
      values.map(value => ({ value, label: label(field, value) }));
    return {
      tone: of('tone', catalog.tone),
      teachingStyle: of('teachingStyle', catalog.teachingStyle),
      depth: of('depth', catalog.depth),
      answerLength: of('answerLength', catalog.answerLength),
    };
  });

  constructor() {
    effect(() => {
      const profile = this.profile();
      this.displayName.set(profile.displayName ?? '');
      this.tone.set(profile.tone);
      this.teachingStyle.set(profile.teachingStyle);
      this.depth.set(profile.depth);
      this.answerLength.set(profile.answerLength);
      this.instructions.set(profile.instructions ?? '');
      this.saveAsDefault.set(false);
    });
  }

  protected submit(): void {
    if (this.nameInvalid() || this.saving()) return;
    const name = this.displayName().trim();
    const instructions = this.instructions().trim();
    this.save.emit({
      ...(name ? { displayName: name } : {}),
      tone: this.tone() as NotebookTone,
      teachingStyle: this.teachingStyle() as NotebookTeachingStyle,
      depth: this.depth() as NotebookDepth,
      answerLength: this.answerLength() as NotebookAnswerLength,
      ...(instructions ? { instructions } : {}),
      ...(this.inConversation() && this.saveAsDefault() ? { saveAsDefault: true } : {}),
    });
  }
}
