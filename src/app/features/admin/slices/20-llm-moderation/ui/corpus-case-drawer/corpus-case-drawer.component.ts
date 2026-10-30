import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
  GenericIcon,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  categoryLabel,
  datasetLabel,
  severityLabel,
  severityTone,
} from '../../data-access/moderation-labels';
import {
  CaseDraft,
  CONTEXT_POSITIONS,
  ContextMessage,
  ContextPosition,
  CORPUS_LIMITS,
  CorpusCase,
  CorpusCategory,
  Severity,
} from '../../data-access/moderation.models';
import { focusFirstInvalid } from '../focus-first-invalid';

const L = 'admin.moderation.case';

/** `create` and `edit` touch the calibration set, `golden` appends an exam case, `view` reads. */
export type CaseDrawerMode = 'create' | 'edit' | 'golden' | 'view';

/** A context message while it is being typed. */
interface ContextRow {
  readonly key: number;
  readonly position: ContextPosition;
  readonly senderId: string;
  readonly text: string;
}

/** Field errors shown after the first save attempt. */
interface FormErrors {
  readonly candidate?: string;
  readonly category?: string;
  readonly reason?: string;
  readonly context?: string;
}

/** The previous message is the context that matters most, so it is offered first. */
const ADD_ORDER: readonly ContextPosition[] = [-1, -2, 1];

let nextRowKey = 0;

function toRows(context: readonly ContextMessage[]): ContextRow[] {
  return context.map(message => ({ key: nextRowKey++, ...message }));
}

/**
 * Labels one moderation example: the message, up to three messages around it, its category and
 * the reason for the change. The severity and whether it must be blocked follow the category
 * (changing them is a policy decision, not a labeling one), so the form shows them instead of
 * asking for them. Read-only cases (the golden set) open in `view` mode.
 */
@Component({
  selector: 'app-corpus-case-drawer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
    GenericIcon,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './corpus-case-drawer.component.html',
  styleUrl: './corpus-case-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorpusCaseDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly mode = input.required<CaseDrawerMode>();
  /** Case being edited or read; `null` when creating. */
  readonly corpusCase = input<CorpusCase | null>(null);
  readonly categories = input.required<readonly CorpusCategory[]>();
  readonly busy = input(false);
  /** Failure of the last save, already in plain language. */
  readonly error = input<string | null>(null);
  /** Whether the admin may edit (shows "Editar" and "Eliminar" in `view` mode). */
  readonly canEdit = input(false);

  constructor() {
    // A failed save is reported at the end of a long form: bring it into view.
    effect(() => {
      if (!this.error()) return;
      setTimeout(() =>
        this.host.nativeElement
          .querySelector('.save-error')
          ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      );
    });
  }

  readonly saved = output<CaseDraft>();
  readonly closed = output<void>();
  readonly editRequested = output<void>();
  readonly deleteRequested = output<void>();

  readonly limits = CORPUS_LIMITS;

  readonly candidate = linkedSignal(() => this.corpusCase()?.candidate ?? '');
  readonly category = linkedSignal(() => this.corpusCase()?.category ?? '');
  readonly doubtful = linkedSignal(() => this.corpusCase()?.doubtful ?? false);
  readonly notes = linkedSignal(() => this.corpusCase()?.notes ?? '');
  readonly context = linkedSignal<ContextRow[]>(() => toRows(this.corpusCase()?.context ?? []));
  readonly reason = signal('');
  readonly submitted = signal(false);

  readonly readOnly = computed(() => this.mode() === 'view');

  readonly title = computed(() => {
    const current = this.corpusCase();
    switch (this.mode()) {
      case 'create':
        return this.i18n.t(`${L}.titleCreate`);
      case 'golden':
        return this.i18n.t(`${L}.titleGolden`);
      case 'edit':
        return this.i18n.t(`${L}.titleEdit`, { ref: current?.caseRef ?? '' });
      default:
        return this.i18n.t(`${L}.titleView`, { ref: current?.caseRef ?? '' });
    }
  });

  readonly subtitle = computed(() => {
    const current = this.corpusCase();
    if (this.mode() === 'golden') return datasetLabel(this.i18n, 'GOLDEN');
    return current
      ? datasetLabel(this.i18n, current.dataset)
      : datasetLabel(this.i18n, 'CALIBRATION');
  });

  readonly categoryOptions = computed<GenericSelectOption[]>(() =>
    this.categories().map(item => ({
      value: item.category,
      label: categoryLabel(this.i18n, item.category),
      badge: {
        label: severityLabel(this.i18n, item.severity),
        tone: severityTone(item.severity),
        appearance: 'soft',
      },
    })),
  );

  readonly selectedCategory = computed(
    () => this.categories().find(item => item.category === this.category()) ?? null,
  );

  readonly severity = computed<Severity | null>(() => this.selectedCategory()?.severity ?? null);

  readonly positionOptions = computed<GenericSelectOption[]>(() =>
    CONTEXT_POSITIONS.map(position => ({
      value: String(position),
      label: this.i18n.t(`${L}.context.position.${positionKey(position)}`),
    })),
  );

  readonly canAddContext = computed(
    () => this.context().length < CORPUS_LIMITS.contextMessages && this.freePosition() !== null,
  );

  /** Read-only facts of a case in `view` mode. */
  readonly facts = computed<GenericDataItem[]>(() => {
    const current = this.corpusCase();
    if (!current) return [];
    const items: GenericDataItem[] = [
      { label: this.i18n.t(`${L}.fields.ref`), value: current.caseRef, key: 'mono' },
      {
        label: this.i18n.t(`${L}.fields.dataset`),
        value: datasetLabel(this.i18n, current.dataset),
      },
      {
        label: this.i18n.t(`${L}.fields.category`),
        value: categoryLabel(this.i18n, current.category),
      },
      {
        label: this.i18n.t(`${L}.fields.severity`),
        value: severityLabel(this.i18n, current.expectedSeverity),
      },
      {
        label: this.i18n.t(`${L}.fields.expected`),
        value: this.i18n.t(
          current.expectedBlock ? 'admin.moderation.common.block' : 'admin.moderation.common.allow',
        ),
      },
      {
        label: this.i18n.t(`${L}.fields.doubtful`),
        value: this.i18n.t(
          current.doubtful ? 'admin.moderation.common.yes' : 'admin.moderation.common.no',
        ),
      },
    ];
    if (current.language) {
      items.push({ label: this.i18n.t(`${L}.fields.language`), value: current.language });
    }
    if (current.notes)
      items.push({ label: this.i18n.t(`${L}.fields.notes`), value: current.notes, wide: true });
    if (current.secondAnnotation) {
      items.push({
        label: this.i18n.t(`${L}.fields.secondAnnotation`),
        value: current.secondAnnotation,
        wide: true,
      });
    }
    return items;
  });

  readonly errors = computed<FormErrors>(() => {
    if (!this.submitted()) return {};
    const errors: { -readonly [K in keyof FormErrors]: FormErrors[K] } = {};
    if (!this.candidate().trim()) errors.candidate = this.i18n.t(`${L}.errors.candidate`);
    if (!this.selectedCategory()) errors.category = this.i18n.t(`${L}.errors.category`);
    if (!this.reason().trim()) errors.reason = this.i18n.t(`${L}.errors.reason`);
    const rows = this.context();
    if (rows.some(row => !row.senderId.trim() || !row.text.trim())) {
      errors.context = this.i18n.t(`${L}.errors.contextIncomplete`);
    } else if (new Set(rows.map(row => row.position)).size !== rows.length) {
      errors.context = this.i18n.t(`${L}.errors.contextRepeated`);
    }
    return errors;
  });

  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  positionValue(position: ContextPosition): string {
    return String(position);
  }

  addContext(): void {
    const position = this.freePosition();
    if (position === null) return;
    this.context.update(rows =>
      [...rows, { key: nextRowKey++, position, senderId: '', text: '' }].sort(
        (a, b) => a.position - b.position,
      ),
    );
  }

  removeContext(key: number): void {
    this.context.update(rows => rows.filter(row => row.key !== key));
  }

  updateContext(key: number, patch: Partial<Omit<ContextRow, 'key'>>): void {
    this.context.update(rows => rows.map(row => (row.key === key ? { ...row, ...patch } : row)));
  }

  setPosition(key: number, value: string): void {
    const position = Number(value) as ContextPosition;
    if (CONTEXT_POSITIONS.includes(position)) this.updateContext(key, { position });
  }

  save(): void {
    this.submitted.set(true);
    if (this.hasErrors()) {
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    this.saved.emit({
      candidate: this.candidate().trim(),
      context: this.context().map(row => ({
        position: row.position,
        senderId: row.senderId.trim(),
        text: row.text.trim(),
      })),
      category: this.category(),
      doubtful: this.doubtful(),
      notes: this.notes(),
      reason: this.reason(),
    });
  }

  private freePosition(): ContextPosition | null {
    const used = new Set(this.context().map(row => row.position));
    return ADD_ORDER.find(position => !used.has(position)) ?? null;
  }

  protected readonly toneOf = severityTone;
}

function positionKey(position: ContextPosition): string {
  return position === -2 ? 'twoBefore' : position === -1 ? 'before' : 'after';
}
