import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  InjectionToken,
  input,
  model,
  output,
  resource,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericEmptyState,
  GenericIcon,
  GenericSearchField,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  DiffFileStatus,
  SubmissionDiff,
  SubmissionFile,
} from '../../data-access/attempt-feedback.models';
import { ReadFailure } from '../../data-access/attempt-feedback.rules';
import {
  HunkRange,
  PatchRow,
  parseHunkHeader,
  parseUnifiedPatch,
} from '../../data-access/unified-patch';
import {
  CodeTokenizer,
  HighlightSource,
  SyntaxSpan,
  codeLanguageId,
  highlightRows,
  loadMonacoTokenizer,
  plainSpans,
} from './code-syntax';
import { HiddenGap, gapRevealed, gapTotal, hiddenGaps } from './hidden-gaps';
import { fileTree } from './file-tree';

/** `changes`: the diff against the starting template. `files`: the whole selected file. */
export type CodeView = 'changes' | 'files';

/** State of one on-demand read, independent from the grade and the feedback. */
export type CodeState = 'loading' | 'ready' | 'unavailable' | 'failed';

/** Why a read is not shown: `ReadFailure` comes from the HTTP status, the others from the data. */
export type CodeFailure = ReadFailure | 'noFiles' | 'notAvailable';

/** One box of the page: a changed file (changes view) or the selected file (files view). */
export interface CodeBox {
  readonly path: string;
  readonly previousPath: string | null;
  readonly status: DiffFileStatus | null;
  /** `null` in the files view, which shows no change counts. */
  readonly additions: number | null;
  readonly deletions: number | null;
  /** No patch and no change: a binary file, shown as `BIN`. */
  readonly binary: boolean;
  /** `null` when the patch is not shown (binary or too large). */
  readonly rows: readonly PatchRow[] | null;
}

/** What one box shows, in order: a hunk band, a code row, a "show more lines" control, a notice. */
type ViewItem =
  | { readonly kind: 'hunk'; readonly text: string }
  | { readonly kind: 'row'; readonly row: PatchRow; readonly spans: readonly SyntaxSpan[] }
  | { readonly kind: 'expander'; readonly gap: HiddenGap; readonly loading: boolean }
  | { readonly kind: 'notice' };

interface RenderedBox {
  readonly box: CodeBox;
  readonly items: readonly ViewItem[];
}

interface HighlightEntry {
  readonly rows: readonly PatchRow[];
  readonly spans: readonly SyntaxSpan[][];
}

/** Lines revealed by one "show more lines" click. */
const EXPAND_STEP = 20;

/** Resolves the code tokenizer; tests provide a stub so Monaco is never loaded in unit tests. */
export const CODE_TOKENIZER = new InjectionToken<() => Promise<CodeTokenizer>>('CODE_TOKENIZER', {
  providedIn: 'root',
  factory: (): (() => Promise<CodeTokenizer>) => loadMonacoTokenizer,
});

type BadgeTone = 'success' | 'danger' | 'neutral' | 'primary';
type StatusIcon = 'plus' | 'close' | 'edit' | 'arrow-right';

const TOTAL_SQUARES = 5;
let nextViewerId = 0;

/** Lines of a file as context rows, numbered from 1. A final line break adds no row. */
function linesOf(content: string): PatchRow[] {
  const lines = content.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.map((text, index) => ({ kind: 'context', oldLine: null, newLine: index + 1, text }));
}

/**
 * Read-only viewer of the submission, in the shape of the "Files changed" page of GitHub: a
 * toolbar with the view toggle and the totals, a file filter and tree, and one box per file.
 * The `changes` view shows the diff against the starting template, with the lines between the
 * hunks behind "show more lines" controls; the `files` view shows the whole selected file. It
 * never edits, runs or opens the attempt; text goes to the DOM as text.
 *
 * Each code row carries `data-file`, `data-old-line` and `data-new-line`, so comments can be
 * anchored to a row later without changing the markup.
 */
@Component({
  selector: 'app-submission-code-viewer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericEmptyState,
    GenericIcon,
    GenericSearchField,
    GenericSegmented,
    TPipe,
  ],
  templateUrl: './submission-code-viewer.component.html',
  styleUrl: './submission-code-viewer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmissionCodeViewerComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);
  private readonly viewerId = `submission-code-${nextViewerId++}`;
  private readonly loadTokenizer = inject(CODE_TOKENIZER);

  /** Selected view (two-way). The page opens on the changes. */
  readonly view = model<CodeView>('changes');
  readonly diff = input<SubmissionDiff | undefined>(undefined);
  readonly changesState = input.required<CodeState>();
  readonly changesFailure = input<CodeFailure | null>(null);
  readonly files = input<readonly SubmissionFile[]>([]);
  readonly filesState = input.required<CodeState>();
  readonly filesFailure = input<CodeFailure | null>(null);
  /** File shown in the files view; the first one when absent. */
  readonly selectedPath = input<string | null>(null);
  readonly languageCode = input<string>();

  readonly selected = output<string>();
  readonly retryChanges = output<void>();
  readonly retryFiles = output<void>();
  /** Emitted when "show more lines" needs the whole file and it has not been requested yet. */
  readonly filesNeeded = output<void>();

  readonly filter = signal('');
  /** Boxes the reviewer folded (the "Visto" check or the chevron), keyed by `view:path`. */
  readonly folded = signal<ReadonlySet<string>>(new Set());
  /** Lines revealed per gap, by gap key. */
  readonly revealed = signal<Readonly<Record<string, number>>>({});
  /** Tree file last chosen in the changes view; the files view uses its selected file. */
  readonly activePath = signal<string | null>(null);

  readonly state = computed<CodeState>(() =>
    this.view() === 'changes' ? this.changesState() : this.filesState(),
  );
  readonly messageKey = computed(() => {
    const failure = this.view() === 'changes' ? this.changesFailure() : this.filesFailure();
    switch (failure) {
      case 'conflict':
        return 'practicalReview.code.noSubmission';
      case 'tooLarge':
        return 'practicalReview.code.tooLarge';
      case 'serviceDown':
        return 'practicalReview.code.serviceDown';
      case 'noFiles':
      case 'notAvailable':
        return 'practicalReview.code.notAvailable';
      default:
        return 'practicalReview.code.failed';
    }
  });
  readonly loadingKey = computed(() =>
    this.view() === 'changes'
      ? 'practicalReview.code.loadingChanges'
      : 'practicalReview.code.loading',
  );

  /** Lines of every loaded file, by path. The same arrays feed the highlighter and the rows. */
  private readonly fileRows = computed(
    () => new Map(this.files().map(file => [file.path, linesOf(file.content)] as const)),
  );

  private readonly changeBoxes = computed<CodeBox[]>(() =>
    (this.diff()?.files ?? []).map(file => ({
      path: file.path,
      previousPath: file.previousPath,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      binary: file.patch === null && file.additions === 0 && file.deletions === 0,
      rows: file.patch === null ? null : parseUnifiedPatch(file.patch),
    })),
  );
  private readonly fileBoxes = computed<CodeBox[]>(() =>
    this.files().map(file => ({
      path: file.path,
      previousPath: null,
      status: null,
      additions: null,
      deletions: null,
      binary: false,
      rows: this.fileRows().get(file.path) ?? [],
    })),
  );

  readonly totals = computed(() => {
    const files = this.diff()?.files ?? [];
    return {
      count: files.length,
      additions: files.reduce((sum, file) => sum + file.additions, 0),
      deletions: files.reduce((sum, file) => sum + file.deletions, 0),
    };
  });

  /** GitHub's five squares: green for additions, red for deletions, grey for the rest. */
  readonly squares = computed<string[]>(() => {
    const { additions, deletions } = this.totals();
    const total = additions + deletions;
    if (total === 0) return Array.from({ length: TOTAL_SQUARES }, () => 'neutral');
    const added = Math.round((TOTAL_SQUARES * additions) / total);
    const removed = Math.min(
      TOTAL_SQUARES - added,
      Math.round((TOTAL_SQUARES * deletions) / total),
    );
    return [
      ...Array.from({ length: added }, () => 'add'),
      ...Array.from({ length: removed }, () => 'del'),
      ...Array.from({ length: TOTAL_SQUARES - added - removed }, () => 'neutral'),
    ];
  });

  private readonly query = computed(() => this.filter().trim().toLowerCase());

  private matches(path: string): boolean {
    const query = this.query();
    return query === '' || path.toLowerCase().includes(query);
  }

  /** Boxes on the page: every matching change, or only the selected file. */
  readonly boxes = computed<CodeBox[]>(() => {
    if (this.view() === 'changes') return this.changeBoxes().filter(box => this.matches(box.path));
    const boxes = this.fileBoxes();
    const current = boxes.find(box => box.path === this.selectedPath()) ?? boxes[0];
    return current ? [current] : [];
  });

  /** The file the tree marks as current: the one shown in the files view, or the last clicked. */
  readonly activeFile = computed(() =>
    this.view() === 'files' ? (this.boxes()[0]?.path ?? null) : this.activePath(),
  );

  /** The tree lists the files of the view that match the filter, whichever one is selected. */
  readonly treeRows = computed(() =>
    fileTree(
      (this.view() === 'changes' ? this.changeBoxes() : this.fileBoxes())
        .filter(box => this.matches(box.path))
        .map(box => ({ path: box.path, status: box.status })),
    ),
  );

  readonly hasFiles = computed(() =>
    this.view() === 'changes' ? this.changeBoxes().length > 0 : this.fileBoxes().length > 0,
  );

  readonly viewOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'files', label: this.i18n.t('practicalReview.code.view.files') },
      { value: 'changes', label: this.i18n.t('practicalReview.code.view.changes') },
    ];
  });

  /**
   * Text to highlight: the rows of every changed file (keyed `rows:`), and every loaded file
   * whole (keyed `file:`), so the lines the diff hides can be coloured too.
   */
  private readonly highlightSources = computed<HighlightSource[]>(() => {
    const diffSources = this.changeBoxes().flatMap(box =>
      box.rows
        ? [
            {
              path: `rows:${box.path}`,
              languageId: codeLanguageId(box.path, this.languageCode()),
              rows: box.rows,
            },
          ]
        : [],
    );
    const fileSources = [...this.fileRows()].map(([path, rows]) => ({
      path: `file:${path}`,
      languageId: codeLanguageId(path, this.languageCode()),
      rows,
    }));
    return [...diffSources, ...fileSources];
  });

  private readonly highlights = resource({
    params: () => this.highlightSources(),
    loader: async ({ params }): Promise<Map<string, HighlightEntry>> => {
      const entries = new Map<string, HighlightEntry>();
      for (const source of params) {
        entries.set(source.path, {
          rows: source.rows,
          spans: await highlightRows(source, this.loadTokenizer),
        });
      }
      return entries;
    },
  });

  /**
   * Spans computed for these exact rows, or `null` while they are not ready. Checking the rows
   * by identity keeps a result of another list (after a change of view) off the wrong text.
   */
  private highlightOf(
    key: string,
    rows: readonly PatchRow[] | undefined,
  ): readonly (readonly SyntaxSpan[])[] | null {
    if (!rows) return null;
    const entry = this.highlights.value()?.get(key);
    return entry?.rows === rows ? entry.spans : null;
  }

  /** The items of one box: the rows it shows, with the hidden lines around its hunks. */
  readonly rendered = computed<RenderedBox[]>(() =>
    this.boxes().map(box => ({ box, items: this.itemsOf(box) })),
  );

  private itemsOf(box: CodeBox): readonly ViewItem[] {
    const rows = box.rows;
    if (rows === null) return [{ kind: 'notice' }];

    if (this.view() === 'files') {
      const spans = this.highlightOf(`file:${box.path}`, rows);
      return rows.map((row, index) => ({
        kind: 'row',
        row,
        spans: spans?.[index] ?? plainSpans(row.text),
      }));
    }

    const ranges = rows.filter(row => row.kind === 'hunk').map(row => parseHunkHeader(row.text));
    const hunks: HunkRange[] | null = ranges.every(range => range !== null)
      ? ranges.filter((range): range is HunkRange => range !== null)
      : null;
    const gaps = hunks ? hiddenGaps(hunks, box.path) : [];
    const fileLines = this.fileRows().get(box.path);
    const rowSpans = this.highlightOf(`rows:${box.path}`, rows);

    const items: ViewItem[] = [];
    let hunkIndex = 0;
    rows.forEach((row, index) => {
      if (row.kind === 'hunk') {
        const gap = gaps[hunkIndex];
        if (gap) items.push(...this.gapItems(gap, fileLines));
        hunkIndex += 1;
        items.push({ kind: 'hunk', text: row.text });
        return;
      }
      items.push({ kind: 'row', row, spans: rowSpans?.[index] ?? plainSpans(row.text) });
    });
    const trailing = gaps[gaps.length - 1];
    if (trailing) items.push(...this.gapItems(trailing, fileLines));
    return items;
  }

  /** Revealed lines of a gap, with its "show more" control on the side that is still hidden. */
  private gapItems(gap: HiddenGap, lines: readonly PatchRow[] | undefined): ViewItem[] {
    const fileLength = lines?.length ?? null;
    const total = gapTotal(gap, fileLength);
    if (total === 0) return [];
    const shown = this.revealed()[gap.key] ?? 0;

    const revealedLines: ViewItem[] = [];
    const range = gapRevealed(gap, shown, fileLength);
    if (range && lines) {
      const spans = this.highlightOf(`file:${gap.path}`, lines);
      for (let lineNo = range.from; lineNo <= range.to; lineNo += 1) {
        const line = lines[lineNo - 1];
        if (!line) continue;
        revealedLines.push({
          kind: 'row',
          row: { kind: 'context', oldLine: lineNo + gap.offset, newLine: lineNo, text: line.text },
          spans: spans?.[lineNo - 1] ?? plainSpans(line.text),
        });
      }
    }

    const hiddenLeft = total === null || total - shown > 0;
    const loading = !this.fileRows().has(gap.path) && this.filesState() === 'loading';
    const expander: ViewItem[] = hiddenLeft ? [{ kind: 'expander', gap, loading }] : [];
    return gap.revealFromEnd ? [...expander, ...revealedLines] : [...revealedLines, ...expander];
  }

  /** Reveals the next lines of a gap; loads the file first when it is not there yet. */
  expand(gap: HiddenGap): void {
    this.revealed.update(current => ({
      ...current,
      [gap.key]: (current[gap.key] ?? 0) + EXPAND_STEP,
    }));
    if (!this.fileRows().has(gap.path)) this.filesNeeded.emit();
  }

  bodyId(index: number): string {
    return `${this.viewerId}-body-${index}`;
  }

  isFolded(path: string): boolean {
    return this.folded().has(this.foldKey(path));
  }

  setFolded(path: string, folded: boolean): void {
    const key = this.foldKey(path);
    this.folded.update(current => {
      const next = new Set(current);
      if (folded) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  toggleFolded(path: string): void {
    this.setFolded(path, !this.isFolded(path));
  }

  /** Tree click: selects the file in the files view, scrolls to its box in the changes view. */
  jump(path: string): void {
    this.activePath.set(path);
    if (this.view() === 'files') {
      this.selected.emit(path);
      return;
    }
    const box = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[data-file]'),
    ).find(element => element.dataset['file'] === path);
    box?.scrollIntoView?.({ block: 'start' });
  }

  setView(value: string): void {
    if (value === 'changes' || value === 'files') this.view.set(value);
  }

  retry(): void {
    if (this.view() === 'changes') this.retryChanges.emit();
    else this.retryFiles.emit();
  }

  statusKeyOf(status: DiffFileStatus): string {
    return `practicalReview.code.status.${status}`;
  }

  toneOf(status: DiffFileStatus): BadgeTone {
    switch (status) {
      case 'ADDED':
        return 'success';
      case 'REMOVED':
        return 'danger';
      case 'RENAMED':
        return 'primary';
      default:
        return 'neutral';
    }
  }

  /** Icon of a file's change status in the tree; the text next to it says the same. */
  iconOf(status: DiffFileStatus): StatusIcon {
    switch (status) {
      case 'ADDED':
        return 'plus';
      case 'REMOVED':
        return 'close';
      case 'RENAMED':
        return 'arrow-right';
      default:
        return 'edit';
    }
  }

  signOf(kind: PatchRow['kind']): string {
    if (kind === 'add') return '+';
    if (kind === 'del') return '-';
    return ' ';
  }

  private foldKey(path: string): string {
    return `${this.view()}:${path}`;
  }
}
