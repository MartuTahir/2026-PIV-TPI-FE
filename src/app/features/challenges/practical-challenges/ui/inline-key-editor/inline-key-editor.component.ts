import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  AnswerKeyDraft,
  BLANK_MARKER_PATTERN,
  BlankDraft,
  CodeSpan,
  answerKeyProblems,
  blankMarker,
  isMarkableSpan,
  markerSpan,
  nextBlankId,
  trimSpan,
} from '../../data-access/inline-answer-key';
import { addRange, linesOf, rangeLabel } from '../../data-access/inline-attempt.models';
import { ChallengeType } from '../../data-access/practical-challenges.models';
import {
  EditorSelection,
  LineMark,
  LineSpan,
  MonacoEditorComponent,
} from '../monaco/monaco-editor.component';

/**
 * Authoring form of an inline challenge: the code the student reads and its
 * answer key. Bug hunting marks the bug ranges on the same code editor, by
 * clicking the first and the last line number of each bug. Code completion
 * starts from the correct code: the professor selects a fragment and marks it
 * as a blank, its text becoming the correct option, then adds the wrong ones.
 * It only emits changes; the page keeps the working copy and saves it.
 */
@Component({
  selector: 'app-inline-key-editor',
  host: { '(document:fullscreenchange)': 'syncFullscreen()' },
  imports: [
    NgTemplateOutlet,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericBadge,
    GenericConfirmModal,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    GenericRadioGroup,
    GenericSpinner,
    GenericTitle,
    MonacoEditorComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="editor"
      [class.editor-split]="twoColumnLayout()"
      [class.editor-bugs-external]="isBugHunting() && !showBugList()"
      aria-labelledby="inline-code-title"
    >
      <ng-template #codePanel>
        <h2 id="inline-code-title">{{ 'inlineAuthoring.codeTitle' | t }}</h2>
        <p class="hint">
          {{
            (isBugHunting() ? 'inlineAuthoring.codeHintBugs' : 'inlineAuthoring.codeHintBlanks') | t
          }}
        </p>
        <div class="editor-surface" #editorPane>
          <generic-button
            class="editor-fullscreen"
            variant="secondary"
            size="sm"
            (click)="toggleFullscreen()"
          >
            {{
              (isFullscreen() ? 'inlineAuthoring.exitFullscreen' : 'inlineAuthoring.fullscreen') | t
            }}
          </generic-button>
          <div class="editor-pane">
            @defer {
              <app-monaco-editor
                [value]="source()"
                (valueChange)="sourceChange.emit($event)"
                [language]="language()"
                [theme]="theme()"
                [selectionActionLabel]="
                  (isBugHunting() ? 'inlineAuthoring.markBug' : 'inlineAuthoring.markBlank') | t
                "
                [showSelectionMenu]="!isBugHunting()"
                [canActOnSelection]="canActOnSelection"
                [highlightPattern]="isBugHunting() ? null : markerPattern"
                [pickLineNumbers]="isBugHunting()"
                [lineMarks]="bugMarks()"
                [pendingLine]="isBugHunting() ? pendingStart() : null"
                [autoHeight]="
                  isFullscreen() || twoColumnLayout() || (isBugHunting() && !showBugList())
                    ? null
                    : codeAutoHeight
                "
                (selectionAction)="onSelectionAction($event)"
                (lineNumberClick)="pickLine($event)"
                (lineMarksChange)="moveBugs($event)"
              />
            } @placeholder {
              <div class="hint">
                <generic-spinner size="sm" [label]="'contentPage.loadingEditor' | t" />
              </div>
            } @loading {
              <div class="hint">
                <generic-spinner size="sm" [label]="'contentPage.loadingEditor' | t" />
              </div>
            }
          </div>
        </div>
      </ng-template>
      @if (twoColumnLayout()) {
        <div class="editor-statement"><ng-content select="[editorStatement]" /></div>
        <generic-card class="code-panel" fill stack>
          <section class="code-panel-content">
            <ng-container [ngTemplateOutlet]="codePanel" />
          </section>
        </generic-card>
      } @else {
        <ng-container [ngTemplateOutlet]="codePanel" />
      }

      @if (isBugHunting()) {
        @if (showBugList()) {
          <h3>{{ 'inlineAuthoring.bugsTitle' | t }}</h3>
          @if (pendingStart(); as start) {
            <p class="hint" aria-live="polite">
              {{ 'inlineAttempt.bugs.pending' | t: { line: start } }}
            </p>
          }
          @if (keyDraft().bugs.length === 0) {
            <p class="hint">{{ 'inlineAuthoring.noBugs' | t }}</p>
          } @else {
            <ol class="items">
              @for (bug of keyDraft().bugs; track bug.id; let index = $index) {
                <li class="items-row">
                  <generic-badge tone="gold" appearance="soft" size="md">
                    {{
                      'inlineAuthoring.bugLines' | t: { n: index + 1, lines: rangeText(bug.lines) }
                    }}
                  </generic-badge>
                  <button
                    type="button"
                    genericIconButton
                    size="md"
                    [attr.aria-label]="
                      'inlineAuthoring.removeNamed'
                        | t: { name: ('codeLines.rangeTag' | t: { range: index + 1 }) }
                    "
                    [attr.title]="'inlineAuthoring.remove' | t"
                    (click)="removeBug(index)"
                  >
                    <generic-icon name="close" [size]="16" />
                  </button>
                </li>
              }
            </ol>
          }
        }
      } @else {
        <generic-card class="answer-settings" [fill]="twoColumnLayout()" stack>
          <section class="answer-settings-content">
            <generic-title [level]="3" tone="gold">
              {{ 'inlineAuthoring.responseAndScoring' | t }}
            </generic-title>
            <div class="modes">
              <generic-radio-group
                name="answer-mode"
                [label]="'inlineAuthoring.answerMode' | t"
                [options]="answerModeOptions()"
                [value]="keyDraft().answerMode"
                (valueChange)="setAnswerMode($event)"
              />
              <generic-radio-group
                name="scoring-mode"
                [label]="'inlineAuthoring.scoringMode' | t"
                [options]="scoringOptions()"
                [value]="keyDraft().scoringMode"
                (valueChange)="setScoringMode($event)"
              />
            </div>

            @if (keyDraft().blanks.length === 0) {
              <p class="hint">{{ 'inlineAuthoring.noBlanks' | t }}</p>
            } @else if (isWritten()) {
              <p class="hint">{{ 'inlineAuthoring.writtenHint' | t }}</p>
            }
            @for (blank of keyDraft().blanks; track blank.id; let blankIndex = $index) {
              <fieldset class="blank">
                <legend>{{ 'inlineAuthoring.blankLegend' | t: { n: blankIndex + 1 } }}</legend>
                <!-- On the frame line, at the height of the legend and anchored to the right. -->
                <button
                  type="button"
                  genericIconButton
                  class="blank-remove"
                  [attr.aria-label]="'inlineAuthoring.removeBlankNamed' | t: { n: blankIndex + 1 }"
                  [attr.title]="'inlineAuthoring.removeBlank' | t"
                  (click)="requestRemoveBlank(blankIndex)"
                >
                  <generic-icon name="trash" [size]="16" />
                </button>
                @if (isWritten()) {
                  <generic-input
                    [label]="'inlineAuthoring.expectedAnswer' | t"
                    [value]="blank.correct"
                    (valueChange)="setExpected(blankIndex, $event)"
                  />
                  @for (text of blank.accepted; track $index; let textIndex = $index) {
                    <div class="items-row">
                      <generic-input
                        [label]="'inlineAuthoring.acceptedAnswer' | t: { n: textIndex + 1 }"
                        [value]="text"
                        (valueChange)="setAccepted(blankIndex, textIndex, $event)"
                      />
                      <button
                        type="button"
                        genericIconButton
                        [attr.aria-label]="
                          'inlineAuthoring.removeNamed'
                            | t
                              : {
                                  name:
                                    ('inlineAuthoring.acceptedAnswer' | t: { n: textIndex + 1 }),
                                }
                        "
                        [attr.title]="'inlineAuthoring.remove' | t"
                        (click)="removeAccepted(blankIndex, textIndex)"
                      >
                        <generic-icon name="close" [size]="16" />
                      </button>
                    </div>
                  }
                  <generic-button variant="ghost" size="sm" (click)="addAccepted(blankIndex)">
                    {{ 'inlineAuthoring.addAccepted' | t }}
                  </generic-button>
                } @else {
                  <!-- The options grow to the right and wrap when the row is full. -->
                  <div class="options">
                    <!-- The correct option is the code marked as the blank; every other one is wrong. -->
                    @let correctAt = correctIndex(blank);
                    @for (option of blank.options; track $index; let optionIndex = $index) {
                      @let label =
                        optionIndex === correctAt
                          ? ('inlineAuthoring.correctOption' | t)
                          : ('inlineAuthoring.wrongOption'
                            | t: { n: wrongNumber(optionIndex, correctAt) });
                      <div class="option">
                        <generic-input
                          [label]="label"
                          [value]="option"
                          (valueChange)="setOption(blankIndex, optionIndex, $event)"
                        />
                        @if (optionIndex !== correctAt && blank.options.length > 2) {
                          <button
                            type="button"
                            genericIconButton
                            [attr.aria-label]="'inlineAuthoring.removeNamed' | t: { name: label }"
                            [attr.title]="'inlineAuthoring.remove' | t"
                            (click)="removeOption(blankIndex, optionIndex)"
                          >
                            <generic-icon name="close" [size]="16" />
                          </button>
                        }
                      </div>
                    }
                  </div>
                  <generic-button variant="ghost" size="sm" (click)="addOption(blankIndex)">
                    {{ 'inlineAuthoring.addOption' | t }}
                  </generic-button>
                }
              </fieldset>
            }
          </section>
        </generic-card>
      }

      @let pending = pendingBlankRemoval();
      @if (pending !== null) {
        <generic-confirm-modal
          destructive
          [open]="true"
          [title]="'inlineAuthoring.removeBlankConfirm.title' | t: { n: pending + 1 }"
          [message]="
            (isWritten()
              ? 'inlineAuthoring.removeBlankConfirm.messageWritten'
              : 'inlineAuthoring.removeBlankConfirm.messageOptions'
            ) | t
          "
          [confirmLabel]="'inlineAuthoring.removeBlankConfirm.confirm' | t"
          [cancelLabel]="'inlineAuthoring.removeBlankConfirm.cancel' | t"
          (confirmed)="confirmRemoveBlank()"
          (cancelled)="pendingBlankRemoval.set(null)"
        />
      }

      @if (twoColumnLayout() || showBugList()) {
        <div class="editor-feedback">
          @if (problems().length > 0) {
            <ng-template #problemList>
              <ul class="problems" aria-live="polite">
                @for (problem of problems(); track problem) {
                  <li>{{ problem | t }}</li>
                }
              </ul>
            </ng-template>
            @if (twoColumnLayout()) {
              <generic-card stack>
                <generic-callout tone="warning" [title]="'inlineAuthoring.reviewWarnings' | t">
                  <ng-container [ngTemplateOutlet]="problemList" />
                </generic-callout>
              </generic-card>
            } @else {
              <ng-container [ngTemplateOutlet]="problemList" />
            }
          }
          <ng-content select="[editorActions]" />
        </div>
      }
    </section>
  `,
  styleUrl: './inline-key-editor.component.css',
})
export class InlineKeyEditorComponent {
  /** Places the statement and blanks beside the code and save action. */
  readonly twoColumnLayout = input(false);
  readonly codeAutoHeight = { min: 420, max: 900 };
  readonly isFullscreen = signal(false);
  /** Code the student reads. */
  readonly source = input.required<string>();
  /** The answer key being edited. */
  readonly keyDraft = input.required<AnswerKeyDraft>();
  /** Whether this editor renders its bug list; pages can place it beside the statement. */
  readonly showBugList = input(true);
  /** Monaco theme. */
  readonly theme = input('vs');
  /** Monaco language identifier of the code. */
  readonly language = input('java');
  /** Emits the edited code. */
  readonly sourceChange = output<string>();
  /** Emits the edited answer key. */
  readonly keyChange = output<AnswerKeyDraft>();

  /** Line picked as the start of a bug range not closed yet. */
  readonly pendingStart = signal<number | null>(null);
  /** Marks the blanks in the code editor. */
  readonly markerPattern = BLANK_MARKER_PATTERN;

  readonly isBugHunting = computed(() => this.keyDraft().type === ChallengeType.BugHunting);
  /** Whether the student writes the blanks instead of picking options. */
  readonly isWritten = computed(() => this.keyDraft().answerMode === 'FREE_TEXT');
  readonly lines = computed(() => linesOf(this.source()));
  readonly bugRanges = computed(() => this.keyDraft().bugs.map(bug => bug.lines));
  readonly problems = computed(() => answerKeyProblems(this.keyDraft(), this.source()));
  private readonly i18n = inject(I18nPort);
  /** The code editor, once its deferred block is loaded. */
  private readonly codeEditor = viewChild(MonacoEditorComponent);
  private readonly editorPane = viewChild<ElementRef<HTMLElement>>('editorPane');

  toggleFullscreen(): void {
    const pane = this.editorPane()?.nativeElement;
    if (!pane) return;
    if (document.fullscreenElement === pane) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void pane.requestFullscreen().catch(() => undefined);
    }
  }

  syncFullscreen(): void {
    this.isFullscreen.set(document.fullscreenElement === this.editorPane()?.nativeElement);
  }

  /**
   * Tells whether a selection of the code can become a blank.
   * @param selection the selection of the code editor
   * @returns true when it can be marked
   */
  readonly canMarkBlank = (selection: EditorSelection): boolean =>
    isMarkableSpan(this.source(), selection);

  /**
   * Tells whether the action of the code editor applies to a selection: any
   * lines for a bug, a markable fragment for a blank.
   * @param selection the selection of the code editor
   * @returns true when the selection can be marked
   */
  readonly canActOnSelection = (selection: EditorSelection): boolean =>
    this.isBugHunting() ? selection.start < selection.end : this.canMarkBlank(selection);

  /** The bugs drawn on the code editor, tagged as the bug list numbers them. */
  readonly bugMarks = computed<LineMark[]>(() => {
    this.i18n.lang();
    return this.isBugHunting()
      ? this.keyDraft().bugs.map((bug, index) => ({
          ...bug.lines,
          label: this.i18n.t('codeLines.rangeTag', { range: index + 1 }),
        }))
      : [];
  });

  readonly answerModeOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'OPTIONS', label: this.i18n.t('inlineAuthoring.modeOptions') },
      { value: 'FREE_TEXT', label: this.i18n.t('inlineAuthoring.modeWritten') },
    ];
  });

  readonly scoringOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL_OR_NOTHING', label: this.i18n.t('inlineAuthoring.allOrNothing') },
      { value: 'PROPORTIONAL', label: this.i18n.t('inlineAuthoring.proportional') },
    ];
  });

  /**
   * Readable lines of a range.
   * @param range the range
   * @returns its label
   */
  rangeText(range: { from: number; to: number }): string {
    return rangeLabel(range);
  }

  /**
   * Picks a line: the first pick opens a bug range, the second one closes it.
   * @param line the picked line
   */
  pickLine(line: number): void {
    const start = this.pendingStart();
    if (start === null) {
      this.pendingStart.set(line);
      return;
    }
    this.pendingStart.set(null);
    this.addBug({ from: Math.min(start, line), to: Math.max(start, line) });
  }

  /**
   * Runs the action of the code editor on a selection: it marks the selected
   * lines as a bug, or the selected fragment as a blank.
   * @param selection the selection of the code editor
   */
  onSelectionAction(selection: EditorSelection): void {
    if (!this.isBugHunting()) {
      this.markBlank(selection);
      return;
    }
    const source = this.source();
    const lineOf = (offset: number): number => source.slice(0, offset).split('\n').length;
    this.pendingStart.set(null);
    // A selection that ends at the start of a line does not take that line.
    this.addBug({
      from: lineOf(selection.start),
      to: lineOf(Math.max(selection.start, selection.end - 1)),
    });
  }

  /**
   * Follows the bugs the code editor moved after an edit of the code.
   * @param spans the new lines of each bug, in the order of the bug list
   */
  moveBugs(spans: readonly LineSpan[]): void {
    const bugs = this.keyDraft().bugs;
    if (!this.isBugHunting() || spans.length !== bugs.length) {
      return;
    }
    this.keyChange.emit({
      ...this.keyDraft(),
      bugs: bugs.map((bug, index) => ({ ...bug, lines: { ...spans[index] } })),
    });
  }

  /**
   * Adds a bug, merged with the ones it touches, and numbers the bugs again.
   * @param added the lines of the new bug
   */
  private addBug(added: LineSpan): void {
    const kept = addRange(this.bugRanges(), added);
    this.keyChange.emit({
      ...this.keyDraft(),
      bugs: kept.map((range, index) => ({ id: `bug-${index + 1}`, lines: range })),
    });
  }

  /**
   * Removes a bug.
   * @param index position of the bug
   */
  removeBug(index: number): void {
    this.keyChange.emit({
      ...this.keyDraft(),
      bugs: this.keyDraft()
        .bugs.filter((_, position) => position !== index)
        .map((bug, position) => ({ ...bug, id: `bug-${position + 1}` })),
    });
  }

  /**
   * Sets how blanks add up.
   * @param mode the scoring mode
   */
  setScoringMode(mode: string | undefined): void {
    if (mode === 'ALL_OR_NOTHING' || mode === 'PROPORTIONAL') {
      this.keyChange.emit({ ...this.keyDraft(), scoringMode: mode });
    }
  }

  /**
   * Sets how the student answers every blank: picking an option or writing
   * it. The right answer is kept, so switching back loses nothing.
   * @param mode the answer mode
   */
  setAnswerMode(mode: string | undefined): void {
    if (mode !== 'OPTIONS' && mode !== 'FREE_TEXT') {
      return;
    }
    this.keyChange.emit({
      ...this.keyDraft(),
      answerMode: mode,
      // An options blank needs its right answer among the options.
      blanks: this.keyDraft().blanks.map(blank => {
        if (mode !== 'OPTIONS') return blank;
        const correct = blank.correct.trim();
        return {
          ...blank,
          correct,
          options:
            correct && !blank.options.some(option => option.trim() === correct)
              ? [correct, ...blank.options]
              : blank.options,
        };
      }),
    });
  }

  /**
   * Sets the expected answer of a written blank.
   * @param blankIndex position of the blank
   * @param text the expected answer
   */
  setExpected(blankIndex: number, text: string): void {
    this.updateBlank(blankIndex, blank => ({ ...blank, correct: text }));
  }

  /**
   * Edits another accepted answer of a written blank.
   * @param blankIndex position of the blank
   * @param textIndex position of the accepted answer
   * @param text the accepted answer
   */
  setAccepted(blankIndex: number, textIndex: number, text: string): void {
    this.updateBlank(blankIndex, blank => ({
      ...blank,
      accepted: blank.accepted.map((accepted, position) =>
        position === textIndex ? text : accepted,
      ),
    }));
  }

  /**
   * Adds an empty accepted answer to a written blank.
   * @param blankIndex position of the blank
   */
  addAccepted(blankIndex: number): void {
    this.updateBlank(blankIndex, blank => ({ ...blank, accepted: [...blank.accepted, ''] }));
  }

  /**
   * Removes an accepted answer of a written blank.
   * @param blankIndex position of the blank
   * @param textIndex position of the accepted answer
   */
  removeAccepted(blankIndex: number, textIndex: number): void {
    this.updateBlank(blankIndex, blank => ({
      ...blank,
      accepted: blank.accepted.filter((_, position) => position !== textIndex),
    }));
  }

  /**
   * Position of the correct option of a blank: the code marked as the blank, which is not
   * picked by hand. A new blank keeps it first; a key written elsewhere may keep it anywhere.
   * @param blank the blank
   * @returns its position, or -1 when no option holds the correct answer
   */
  correctIndex(blank: BlankDraft): number {
    const correct = blank.correct.trim();
    return correct === '' ? -1 : blank.options.findIndex(option => option.trim() === correct);
  }

  /**
   * Number of a wrong option among the wrong ones, skipping the correct option.
   * @param optionIndex position of the option
   * @param correctAt position of the correct option
   * @returns its 1-based number among the wrong options
   */
  wrongNumber(optionIndex: number, correctAt: number): number {
    return correctAt >= 0 && optionIndex > correctAt ? optionIndex : optionIndex + 1;
  }

  /** Blank whose removal waits for confirmation, or null. */
  readonly pendingBlankRemoval = signal<number | null>(null);

  /**
   * Removes a blank, asking first when more than one of its fields has a text: they would be
   * lost. The fields are its options, or the expected and the accepted answers when written.
   * @param blankIndex position of the blank
   */
  requestRemoveBlank(blankIndex: number): void {
    const blank = this.keyDraft().blanks[blankIndex];
    if (!blank) return;
    const fields = this.isWritten() ? [blank.correct, ...blank.accepted] : blank.options;
    if (fields.filter(text => text.trim() !== '').length > 1) {
      this.pendingBlankRemoval.set(blankIndex);
    } else {
      this.removeBlank(blankIndex);
    }
  }

  /** Removes the blank the confirmation was opened for. */
  confirmRemoveBlank(): void {
    const blankIndex = this.pendingBlankRemoval();
    this.pendingBlankRemoval.set(null);
    if (blankIndex !== null) this.removeBlank(blankIndex);
  }

  /**
   * Edits an option of a blank.
   * @param blankIndex position of the blank
   * @param optionIndex position of the option
   * @param value the option text
   */
  setOption(blankIndex: number, optionIndex: number, value: string): void {
    this.updateBlank(blankIndex, blank => {
      const previous = blank.options[optionIndex];
      const options = blank.options.map((option, position) =>
        position === optionIndex ? value : option,
      );
      return {
        ...blank,
        options,
        correct: blank.correct.trim() === previous?.trim() ? value.trim() : blank.correct,
      };
    });
  }

  /**
   * Adds an empty option to a blank.
   * @param blankIndex position of the blank
   */
  addOption(blankIndex: number): void {
    this.updateBlank(blankIndex, blank => ({ ...blank, options: [...blank.options, ''] }));
  }

  /**
   * Removes an option of a blank.
   * @param blankIndex position of the blank
   * @param optionIndex position of the option
   */
  removeOption(blankIndex: number, optionIndex: number): void {
    this.updateBlank(blankIndex, blank => {
      const removed = blank.options[optionIndex];
      return {
        ...blank,
        options: blank.options.filter((_, position) => position !== optionIndex),
        correct: blank.correct.trim() === removed?.trim() ? '' : blank.correct,
      };
    });
  }

  /**
   * Marks a selected fragment of the code as a blank: the fragment becomes
   * the correct option and its place in the code takes the blank marker.
   * @param selection the selected fragment
   */
  markBlank(selection: EditorSelection): void {
    const source = this.source();
    if (!isMarkableSpan(source, selection)) {
      return;
    }
    const span = trimSpan(source, selection);
    const answer = source.slice(span.start, span.end);
    const id = nextBlankId(source, this.keyDraft());
    // The key goes first: the page keeps a blank by id when the code arrives.
    this.keyChange.emit({
      ...this.keyDraft(),
      blanks: [
        ...this.keyDraft().blanks,
        { id, options: [answer, ''], correct: answer, accepted: [] },
      ],
    });
    this.replaceInSource(span, blankMarker(id));
  }

  /**
   * Removes a blank, putting its correct answer back in the code.
   * @param blankIndex position of the blank
   */
  removeBlank(blankIndex: number): void {
    const blank = this.keyDraft().blanks[blankIndex];
    if (!blank) {
      return;
    }
    const correct = blank.correct.trim();
    const restored =
      correct !== ''
        ? correct
        : (blank.options.map(option => option.trim()).find(option => option !== '') ?? '');
    this.keyChange.emit({
      ...this.keyDraft(),
      blanks: this.keyDraft().blanks.filter((_, position) => position !== blankIndex),
    });
    const span = markerSpan(this.source(), blank.id);
    if (span) {
      this.replaceInSource(span, restored);
    }
  }

  /**
   * Replaces a fragment of the code through the editor, so Ctrl+Z undoes it,
   * or directly when the editor is not loaded yet.
   * @param span the fragment
   * @param text its replacement
   */
  private replaceInSource(span: CodeSpan, text: string): void {
    const editor = this.codeEditor();
    if (editor) {
      editor.replaceRange(span.start, span.end, text);
      return;
    }
    const source = this.source();
    this.sourceChange.emit(source.slice(0, span.start) + text + source.slice(span.end));
  }

  private updateBlank(blankIndex: number, change: (blank: BlankDraft) => BlankDraft): void {
    this.keyChange.emit({
      ...this.keyDraft(),
      blanks: this.keyDraft().blanks.map((blank, position) =>
        position === blankIndex ? change(blank) : blank,
      ),
    });
  }
}
