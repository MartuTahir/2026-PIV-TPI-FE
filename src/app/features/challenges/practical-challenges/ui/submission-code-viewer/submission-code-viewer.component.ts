import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../../../core/i18n';
import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';
import { DiffFile, DiffLine, parseUnifiedDiff } from './diff-parser.util';

export interface ReviewCommentInput {
  filePath: string;
  startLine: number;
  endLine: number;
  side: 'OLD' | 'NEW';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  body: string;
  suggestedFix?: string;
}

@Component({
  selector: 'app-submission-code-viewer',
  standalone: true,
  imports: [
    CommonModule,
    TPipe,
    GenericButton,
    GenericInput,
    GenericSelect,
    GenericSelectOption,
  ],
  template: `
    <div class="diff-viewer">
      @for (file of files(); track file.path) {
        <section class="file-section">
          <header class="file-header">
            <i class="codicon codicon-file"></i>
            {{ file.path }}
          </header>
          <div class="diff-content">
            @for (line of file.lines; track $index) {
              <div
                class="diff-line"
                [class.line-removed]="line.type === 'removed'"
                [class.line-added]="line.type === 'added'"
                [class.line-context]="line.type === 'context'"
                [class.line-hunk]="line.type === 'hunk'"
                [class.line-selected]="isSelected(file.path, line)"
                (click)="toggleLine(file.path, line)"
              >
                <span class="line-number">
                  @if (line.oldLineNumber) { {{ line.oldLineNumber }} }
                </span>
                <span class="line-number">
                  @if (line.lineNumber) { {{ line.lineNumber }} }
                </span>
                <span class="line-content">{{ line.content }}</span>
              </div>
            }
          </div>
        </section>
      }

      @if (selection(); as selection) {
        <div class="comment-composer">
          <h3>Add Comment</h3>
          <div class="composer-grid">
            <generic-select
              [label]="'reviewAuthoring.severityLabel' | t"
              [options]="severityOptions"
              [value]="commentDraft().severity"
              (valueChange)="updateDraft({ severity: $event })"
            />
            <generic-input
              [label]="'reviewAuthoring.bodyLabel' | t"
              [required]="true"
              [value]="commentDraft().body"
              (valueChange)="updateDraft({ body: $event })"
            />
            <generic-input
              [label]="'reviewAuthoring.fixLabel' | t"
              [value]="commentDraft().suggestedFix"
              (valueChange)="updateDraft({ suggestedFix: $event })"
            />
          </div>
          <div class="composer-actions">
            <generic-button variant="ghost" size="sm" (click)="clearSelection()">
              {{ 'common.cancel' | t }}
            </generic-button>
            <generic-button variant="primary" size="sm" (click)="submitComment()">
              {{ 'common.add' | t }}
            </generic-button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .diff-viewer {
      display: flex;
      flex-direction: column;
      gap: 2rem;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.875rem;
    }
    .file-section {
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      overflow: hidden;
    }
    .file-header {
      background: var(--tpi-surface);
      padding: 0.5rem 1rem;
      border-bottom: 1px solid var(--tpi-border);
      font-weight: bold;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .diff-content {
      background: #fdfdfd;
      color: #333;
    }
    .diff-line {
      display: flex;
      cursor: pointer;
      white-space: pre-wrap;
      user-select: none;
    }
    .diff-line:hover {
      background: var(--tpi-bg-hover);
    }
    .line-number {
      width: 3rem;
      text-align: right;
      padding-right: 0.5rem;
      color: #999;
      border-right: 1px solid var(--tpi-border);
      background: #fafafa;
      flex-shrink: 0;
    }
    .line-content {
      padding: 0 0.5rem;
    }
    .line-removed {
      background: #ffeef0;
      color: #b31d28;
    }
    .line-added {
      background: #e6ffed;
      color: #22863a;
    }
    .line-context {
      background: transparent;
    }
    .line-hunk {
      background: #f1f8ff;
      color: #005cc5;
      font-style: italic;
    }
    .line-selected {
      background: var(--tpi-primary-light, #e1f5fe);
      outline: 2px solid var(--tpi-primary);
      z-index: 1;
    }
    .comment-composer {
      position: fixed;
      bottom: 2rem;
      right: 2rem;
      width: 400px;
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      padding: 1.5rem;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      z-index: 100;
    }
    .composer-grid {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      margin: 1rem 0;
    }
    .composer-actions {
      display: flex;
      justify-content: flex-end;
      gap: 1rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmissionCodeViewerComponent {
  readonly i18n = inject(I18nPort);

  readonly diff = input.required<string>();
  readonly commentAdded = output<ReviewCommentInput>();

  readonly files = computed(() => parseUnifiedDiff(this.diff()));

  readonly selection = signal<{ filePath: string; startLine: number; endLine: number; side: 'OLD' | 'NEW' } | null>(null);
  
  readonly commentDraft = signal({
    severity: 'INFO' as const,
    body: '',
    suggestedFix: '',
  });

  readonly severityOptions: GenericSelectOption[] = [
    { value: 'INFO', label: 'Info' },
    { value: 'WARNING', label: 'Warning' },
    { value: 'CRITICAL', label: 'Critical' },
  ];

  isSelected(filePath: string, line: DiffLine): boolean {
    const s = this.selection();
    if (!s || s.filePath !== filePath) return false;
    
    if (line.type === 'removed') {
      return line.oldLineNumber && line.oldLineNumber >= s.startLine && line.oldLineNumber <= s.endLine;
    } else if (line.type === 'added') {
      return line.lineNumber && line.lineNumber >= s.startLine && line.lineNumber <= s.endLine;
    } else if (line.type === 'context') {
      return (line.oldLineNumber && line.oldLineNumber >= s.startLine && line.oldLineNumber <= s.endLine) ||
             (line.lineNumber && line.lineNumber >= s.startLine && line.lineNumber <= s.endLine);
    }
    return false;
  }

  toggleLine(filePath: string, line: DiffLine) {
    if (line.type === 'hunk' || line.type === 'header') return;

    const current = this.selection();
    if (!current || current.filePath !== filePath) {
      const lineNum = line.type === 'removed' ? line.oldLineNumber : line.lineNumber;
      if (!lineNum) return;
      this.selection.set({
        filePath,
        startLine: lineNum,
        endLine: lineNum,
        side: line.type === 'removed' ? 'OLD' : 'NEW',
      });
      return;
    }

    const lineNum = line.type === 'removed' ? line.oldLineNumber : line.lineNumber;
    if (!lineNum) return;

    if (lineNum === current.startLine) {
      this.selection.set(null);
    } else {
      this.selection.update(s => ({
        ...s!,
        startLine: Math.min(s!.startLine, lineNum),
        endLine: Math.max(s!.endLine, lineNum),
      }));
    }
  }

  updateDraft(patch: Partial<typeof this.commentDraft()>) {
    this.commentDraft.update(d => ({ ...d, ...patch }));
  }

  submitComment() {
    const s = this.selection();
    if (!s || !this.commentDraft().body) return;

    this.commentAdded.emit({
      filePath: s.filePath,
      startLine: s.startLine,
      endLine: s.endLine,
      side: s.side,
      severity: this.commentDraft().severity,
      body: this.commentDraft().body,
      suggestedFix: this.commentDraft().suggestedFix,
    });

    this.clearSelection();
  }

  clearSelection() {
    this.selection.set(null);
    this.commentDraft.set({ severity: 'INFO', body: '', suggestedFix: '' });
  }
}
