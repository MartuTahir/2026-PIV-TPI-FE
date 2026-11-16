import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButtonStyle, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import {
  VpcrDiffFile,
  VpcrDiffLine,
  VpcrDiffLineKind,
  VpcrFileStatus,
  VpcrSide,
} from '../../data-access/review-challenge.models';

/** A line the reviewer picked in the structured diff. */
export interface VpcrDiffLinePick {
  readonly filePath: string;
  readonly kind: VpcrDiffLineKind;
  readonly oldLine: number | null;
  readonly newLine: number | null;
}

/** A selected inclusive range, as the authoring anchor composer shows it. */
export interface VpcrDiffSelection {
  readonly filePath: string;
  readonly side: VpcrSide;
  readonly startLine: number;
  readonly endLine: number;
}

/** Renders the backend's structured diff and lets a reviewer select a line. */
@Component({
  selector: 'app-vpcr-diff-viewer',
  standalone: true,
  imports: [GenericBadge, GenericButtonStyle, GenericEmptyState, TPipe],
  template: `
    <div class="vpcr-diff" role="group" [attr.aria-label]="'vpcr.codeChanges' | t">
      @for (file of files(); track file.path) {
        <section class="file">
          <header class="file-header">
            <span class="file-path">{{ file.path }}</span>
            <generic-badge size="sm" [tone]="statusTone(file.status)">
              {{ statusKey(file.status) | t }}
            </generic-badge>
            <span class="file-stats">
              <span class="additions">+{{ file.additions }}</span>
              <span class="deletions">-{{ file.deletions }}</span>
            </span>
          </header>
          <div class="hunks">
            @for (hunk of file.hunks; track $index) {
              <div class="hunk-header">
                @@ -{{ hunk.oldStart }},{{ hunk.oldCount }} +{{ hunk.newStart }},{{ hunk.newCount }}
                @@
              </div>
              @for (line of hunk.lines; track $index) {
                <button
                  type="button"
                  genericButton
                  variant="quiet"
                  size="sm"
                  class="line"
                  [class.line-added]="line.kind === 'ADD'"
                  [class.line-deleted]="line.kind === 'DEL'"
                  [class.line-context]="line.kind === 'CTX'"
                  [class.line-selected]="isSelected(file.path, line)"
                  [attr.aria-pressed]="isSelected(file.path, line)"
                  [disabled]="!interactive() || !isLinePickable(line)"
                  (click)="pick(file.path, line)"
                >
                  <span class="line-number">{{ line.oldLine ?? '' }}</span>
                  <span class="line-number">{{ line.newLine ?? '' }}</span>
                  <span class="line-sign" aria-hidden="true">{{ signOf(line.kind) }}</span>
                  <span class="line-content">{{ line.content || ' ' }}</span>
                  @if (line.noNewlineAtEndOfFile) {
                    <span class="line-eof">{{ 'vpcr.noNewlineAtEnd' | t }}</span>
                  }
                </button>
              }
            }
          </div>
        </section>
      } @empty {
        <generic-empty-state
          appearance="plain"
          [title]="'vpcr.noFilesToDisplay' | t"
          [description]="'vpcr.previewRequired' | t"
        />
      }
    </div>
  `,
  styles: `
    .vpcr-diff {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .file {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
      overflow: hidden;
      background: var(--bg-surface);
    }
    .file-header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0.75rem;
      background: var(--bg-surface-alt);
      border-bottom: 1px solid var(--border-subtle);
    }
    .file-path {
      font-family: var(--font-mono);
      font-size: var(--fs-sm);
      color: var(--text-primary);
      overflow-wrap: anywhere;
      flex: 1;
    }
    .file-stats {
      display: inline-flex;
      gap: 0.5rem;
      font-family: var(--font-mono);
      font-size: var(--fs-xs);
    }
    .additions {
      color: var(--accent-success);
    }
    .deletions {
      color: var(--accent-danger);
    }
    .hunks {
      overflow-x: auto;
    }
    .hunk-header {
      padding: 0.25rem 0.75rem;
      background: var(--bg-surface-alt);
      color: var(--text-secondary);
      font-family: var(--font-mono);
      font-size: var(--fs-xs);
      border-top: 1px solid var(--border-subtle);
    }
    .line {
      display: grid;
      grid-template-columns: 3.5rem 3.5rem 1.25rem minmax(0, 1fr) auto;
      width: 100%;
      align-items: baseline;
      gap: 0;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-primary);
      font-family: var(--font-mono);
      font-size: var(--fs-sm);
      text-align: left;
      white-space: pre;
    }
    .line:not(:disabled):hover {
      background: var(--bg-surface-alt);
    }
    .line-added {
      box-shadow: inset 3px 0 0 var(--accent-success);
    }
    .line-deleted {
      box-shadow: inset 3px 0 0 var(--accent-danger);
    }
    .line-selected {
      background: var(--bg-surface-alt);
      outline: 2px solid var(--accent-primary);
      outline-offset: -2px;
    }
    .line-number {
      padding: 0 0.35rem;
      color: var(--text-secondary);
      text-align: right;
      border-right: 1px solid var(--border-subtle);
      user-select: none;
    }
    .line-sign {
      padding: 0 0.35rem;
      text-align: center;
      user-select: none;
    }
    .line-content {
      padding: 0 0.5rem;
      overflow-wrap: anywhere;
    }
    .line-eof {
      padding: 0 0.5rem;
      color: var(--text-secondary);
      font-size: var(--fs-xs);
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcrDiffViewerComponent {
  readonly files = input<readonly VpcrDiffFile[]>([]);
  readonly interactive = input(true);
  readonly allowedSides = input<readonly VpcrSide[]>(['OLD', 'NEW']);
  readonly selection = input<VpcrDiffSelection | null>(null);
  readonly linePicked = output<VpcrDiffLinePick>();

  protected signOf(kind: VpcrDiffLineKind): string {
    if (kind === 'ADD') return '+';
    if (kind === 'DEL') return '-';
    return ' ';
  }

  protected statusKey(status: VpcrFileStatus): string {
    const keys: Record<string, string> = {
      ADDED: 'vpcr.fileStatusAdded',
      DELETED: 'vpcr.fileStatusRemoved',
      MODIFIED: 'vpcr.fileStatusModified',
      UNCHANGED: 'vpcr.fileStatusUnchanged',
    };
    return keys[status] ?? 'vpcr.fileStatusUnknown';
  }

  protected statusTone(status: VpcrFileStatus): 'success' | 'danger' | 'primary' | 'neutral' {
    if (status === 'ADDED') return 'success';
    if (status === 'DELETED') return 'danger';
    if (status === 'MODIFIED') return 'primary';
    return 'neutral';
  }

  protected isSelected(filePath: string, line: VpcrDiffLine): boolean {
    const selection = this.selection();
    if (selection?.filePath !== filePath) return false;
    const number = selection.side === 'OLD' ? line.oldLine : line.newLine;
    return number !== null && number >= selection.startLine && number <= selection.endLine;
  }

  protected isLinePickable(line: VpcrDiffLine): boolean {
    if (line.kind === 'DEL') return this.allowedSides().includes('OLD');
    if (line.kind === 'ADD') return this.allowedSides().includes('NEW');
    return this.allowedSides().length > 0;
  }

  protected pick(filePath: string, line: VpcrDiffLine): void {
    this.linePicked.emit({
      filePath,
      kind: line.kind,
      oldLine: line.oldLine,
      newLine: line.newLine,
    });
  }
}
