import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericIcon,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { MonacoDiffEditorComponent } from '../monaco/monaco-diff-editor.component';
import {
  AuthoringDraftFile,
  AuthoringFileChange,
  AuthoringFileChangeKind,
} from './practical-authoring-acceptance';

/** Lifecycle of the copilot as the panel renders it. */
export type AuthoringCopilotPhase =
  | 'idle'
  | 'starting'
  | 'active'
  | 'ready'
  | 'deciding'
  | 'accepted'
  | 'rejected'
  | 'failed'
  | 'expired'
  | 'stale'
  | 'uncertain';

/** Proposal shape the panel renders. A production proposal satisfies it structurally. */
export interface AuthoringPanelProposal {
  readonly proposalId: string;
  readonly operationId: string;
  readonly challengeId: string;
  readonly status: string;
  readonly summary: string;
  readonly operations: readonly AuthoringFileChange[];
}

/**
 * Inline copilot panel for the practical authoring editor. It only presents
 * state and emits the professor's choices; generating, deciding and persisting
 * belong to the page.
 */
@Component({
  selector: 'app-practical-authoring-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericIcon,
    GenericTextarea,
    GenericTitle,
    MonacoDiffEditorComponent,
    TPipe,
  ],
  templateUrl: './practical-authoring-panel.component.html',
  styleUrl: './practical-authoring-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticalAuthoringPanelComponent {
  readonly open = model(false);
  /** The page can host its own side-panel trigger and keep only the panel body here. */
  readonly showActivator = input(true);
  readonly enabled = input(false);
  readonly disabledReason = input('');
  readonly phase = input<AuthoringCopilotPhase>('idle');
  readonly proposal = input<AuthoringPanelProposal | null>(null);
  readonly files = input<readonly AuthoringDraftFile[]>([]);
  readonly statusMessage = input('');
  readonly errorMessage = input('');
  readonly confirmed = input(false);
  readonly languageForPath = input<(path: string) => string>(() => 'plaintext');

  readonly generate = output<string>();
  readonly accept = output<readonly string[]>();
  readonly reject = output<void>();
  readonly consultStatus = output<void>();

  readonly panelId = 'practical-authoring-copilot-panel';
  readonly titleId = 'practical-authoring-copilot-title';

  readonly instruction = signal('');
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly previewPath = signal<string | null>(null);
  private lastProposalId: string | null = null;

  readonly busy = computed(() => {
    const phase = this.phase();
    return phase === 'starting' || phase === 'active' || phase === 'deciding';
  });

  readonly deciding = computed(() => this.phase() === 'deciding');
  readonly readOnly = computed(() => this.phase() === 'uncertain');
  readonly canGenerate = computed(
    () => this.enabled() && !this.busy() && this.instruction().trim().length > 0,
  );
  readonly canAccept = computed(() => !this.busy() && this.selected().size > 0);
  readonly previewChange = computed(() =>
    this.proposal()?.operations.find(change => change.path === this.previewPath()),
  );
  readonly phaseKey = computed(() => `practicalAuthoringCopilot.phase.${this.phase()}`);
  readonly phaseTone = computed<'neutral' | 'primary' | 'gold' | 'success' | 'danger'>(() => {
    switch (this.phase()) {
      case 'starting':
      case 'active':
      case 'deciding':
        return 'primary';
      case 'ready':
      case 'expired':
      case 'stale':
      case 'uncertain':
        return 'gold';
      case 'accepted':
        return 'success';
      case 'failed':
        return 'danger';
      default:
        return 'neutral';
    }
  });

  private readonly syncSelection = effect(() => {
    const proposal = this.proposal();
    if (proposal?.proposalId === this.lastProposalId) return;
    this.lastProposalId = proposal?.proposalId ?? null;
    const paths = proposal?.operations.map(change => change.path) ?? [];
    this.selected.set(new Set(paths));
    this.previewPath.set(paths[0] ?? null);
  });

  toggle(): void {
    this.open.update(value => !value);
  }

  submit(event: Event): void {
    event.preventDefault();
    if (!this.canGenerate()) return;
    this.generate.emit(this.instruction().trim());
  }

  acceptSelected(): void {
    if (!this.canAccept()) return;
    const selected = this.selected();
    const paths = (this.proposal()?.operations ?? [])
      .map(change => change.path)
      .filter(path => selected.has(path));
    if (paths.length) this.accept.emit(paths);
  }

  toggleSelection(path: string, checked: boolean): void {
    this.selected.update(current => {
      const next = new Set(current);
      if (checked) next.add(path);
      else next.delete(path);
      return next;
    });
  }

  isSelected(path: string): boolean {
    return this.selected().has(path);
  }

  selectAll(): void {
    this.selected.set(new Set((this.proposal()?.operations ?? []).map(change => change.path)));
  }

  clearSelection(): void {
    this.selected.set(new Set());
  }

  currentContent(path: string): string {
    return this.files().find(file => file.path === path)?.content ?? '';
  }

  kindTone(kind: AuthoringFileChangeKind): 'success' | 'primary' | 'danger' {
    if (kind === 'CREATE') return 'success';
    if (kind === 'DELETE') return 'danger';
    return 'primary';
  }

  kindKey(kind: AuthoringFileChangeKind): string {
    return `practicalAuthoringCopilot.kind.${kind.toLowerCase()}`;
  }
}
