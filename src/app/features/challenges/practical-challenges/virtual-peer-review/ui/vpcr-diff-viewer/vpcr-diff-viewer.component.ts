import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';

import { TPipe } from '../../../../../core/i18n';
import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import {
  VpcrDiffFile,
  VpcrDiffLine,
  VpcrReviewCommentResponse,
} from '../../data-access';
import type { VpcrSide, VpcrFileStatus } from '../../data-access';

/** Event emitted when a line is selected in the diff. */
export interface VpcrLineSelectEvent {
  filePath: string;
  lineNumber: number;
  side: VpcrSide;
}

@Component({
  selector: 'app-vpcr-diff-viewer',
  standalone: true,
  imports: [CommonModule, TPipe, GenericBadge, GenericButton],
  template: `
    <div class="vpcr-diff-viewer">
      @if (files().length === 0) {
        <div class="no-files">
          <p>{{ 'vpcr.noFilesToDisplay' | t }}</p>
        </div>
      }

      @for (file of files(); track file.path) {
        <div class="diff-file" [class]="'status-' + file.status?.toLowerCase()">
          <!-- File header -->
          <div class="file-header">
            <div class="file-info">
              <span class="file-path">{{ file.path }}</span>
              <span class="file-stats">
                @if (file.additions !== null && file.additions !== undefined) {
                  <span class="additions">+{{ file.additions }}</span>
                }
                @if (file.deletions !== null && file.deletions !== undefined) {
                  <span class="deletions">-{{ file.deletions }}</span>
                }
              </span>
            </div>
            <div class="file-status-badge">
              <generic-badge variant="secondary">
                {{ getStatusLabel(file.status) | t }}
              </generic-badge>
            </div>
          </div>

          <!-- File diff content -->
          @if (file.hunks?.length) {
            <div class="file-diff">
              @for (hunk of file.hunks; track $index) {
                <div class="diff-hunk">
                  <!-- Hunk header -->
                  <div class="hunk-header">
                    @if (hunk.oldStart !== null && hunk.oldCount !== null && hunk.newStart !== null && hunk.newCount !== null) {
                      <span class="hunk-range">
                        {{ hunk.oldStart }},{{ hunk.oldCount }} → {{ hunk.newStart }},{{ hunk.newCount }}
                      </span>
                    }
                  </div>

                  <!-- Hunk lines -->
                  <div class="hunk-lines">
                    @for (line of hunk.lines || []; track $index) {
                      <div
                        class="diff-line"
                        [class]="'line-' + line.kind?.toLowerCase()"
                        (click)="onLineClick(file.path!, line, file)"
                        (keydown.enter)="onLineClick(file.path!, line, file)"
                        tabindex="0"
                      >
                        <span class="line-prefix">
                          @if (line.kind === 'ADD') {
                            <span class="prefix-add">+</span>
                          } @else if (line.kind === 'DEL') {
                            <span class="prefix-del">-</span>
                          } @else {
                            <span class="prefix-ctx"> </span>
                          }
                        </span>
                        <span class="line-number">
                          @if (line.oldLine !== null && line.oldLine !== undefined) {
                            <span class="old-line">{{ line.oldLine }}</span>
                          } @else {
                            <span class="empty-line"> </span>
                          }
                        </span>
                        <span class="line-number">
                          @if (line.newLine !== null && line.newLine !== undefined) {
                            <span class="new-line">{{ line.newLine }}</span>
                          } @else {
                            <span class="empty-line"> </span>
                          }
                        </span>
                        <span class="line-content">{{ line.content || ' ' }}</span>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .vpcr-diff-viewer {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .no-files {
      text-align: center;
      padding: 2rem;
      color: var(--tpi-text-secondary);
    }

    .diff-file {
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      overflow: hidden;
      background: var(--tpi-surface);
    }

    .diff-file.status-added {
      border-left: 4px solid var(--tpi-success);
    }

    .diff-file.status-removed {
      border-left: 4px solid var(--tpi-danger);
    }

    .diff-file.status-modified {
      border-left: 4px solid var(--tpi-warning);
    }

    .file-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.75rem 1rem;
      background: var(--tpi-bg);
      border-bottom: 1px solid var(--tpi-border);
      font-weight: 500;
    }

    .file-info {
      display: flex;
      align-items: center;
      gap: 1rem;
    }

    .file-path {
      font-family: monospace;
      font-size: 0.875rem;
    }

    .file-stats {
      display: flex;
      gap: 0.5rem;
      font-size: 0.75rem;
    }

    .additions {
      color: var(--tpi-success);
    }

    .deletions {
      color: var(--tpi-danger);
    }

    .file-diff {
      padding: 0.5rem 0;
      font-family: monospace;
      font-size: 0.875rem;
    }

    .diff-hunk {
      margin-bottom: 1rem;
    }

    .hunk-header {
      background: var(--tpi-bg);
      padding: 0.25rem 1rem;
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .hunk-lines {
      display: flex;
      flex-direction: column;
    }

    .diff-line {
      display: grid;
      grid-template-columns: 24px 40px 40px 1fr;
      gap: 0.5rem;
      padding: 0.125rem 1rem;
      white-space: pre;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }

    .diff-line:hover {
      background: var(--tpi-bg);
    }

    .diff-line.line-add {
      background: rgba(0, 200, 83, 0.1);
    }

    .diff-line.line-del {
      background: rgba(220, 53, 69, 0.1);
    }

    .line-prefix {
      text-align: center;
      font-weight: bold;
    }

    .prefix-add {
      color: var(--tpi-success);
    }

    .prefix-del {
      color: var(--tpi-danger);
    }

    .prefix-ctx {
      color: var(--tpi-text-secondary);
    }

    .line-number {
      text-align: right;
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
      min-width: 30px;
    }

    .old-line {
      color: var(--tpi-danger);
    }

    .new-line {
      color: var(--tpi-success);
    }

    .empty-line {
      visibility: hidden;
    }

    .line-content {
      overflow-x: auto;
    }

    /* Responsive adjustments */
    @media (max-width: 600px) {
      .file-header {
        flex-direction: column;
        align-items: flex-start;
        gap: 0.5rem;
      }

      .diff-line {
        grid-template-columns: 20px 30px 30px 1fr;
        font-size: 0.75rem;
      }

      .line-number {
        min-width: 20px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcrDiffViewerComponent {
  readonly files = input<readonly VpcrDiffFile[]>([]);
  readonly comments = input<readonly VpcrReviewCommentResponse[]>([]);

  readonly lineSelected = output<VpcrLineSelectEvent>();
  readonly commentSelected = output<VpcrReviewCommentResponse>();

  onLineClick(filePath: string, line: VpcrDiffLine, _file: VpcrDiffFile): void {
    // Determine which side this line belongs to
    let side: VpcrSide = 'NEW';
    if (line.kind === 'DEL') {
      side = 'OLD';
    } else if (line.kind === 'ADD') {
      side = 'NEW';
    } else if (line.kind === null || line.kind === 'CTX') {
      // For context lines, prefer the side that has a line number
      if (line.oldLine !== null && line.oldLine !== undefined) {
        side = 'OLD';
      } else if (line.newLine !== null && line.newLine !== undefined) {
        side = 'NEW';
      }
    }

    // Get the actual line number
    const lineNumber = side === 'OLD' ? line.oldLine ?? line.newLine ?? 0 : line.newLine ?? line.oldLine ?? 0;

    this.lineSelected.emit({
      filePath,
      lineNumber,
      side,
    });
  }

  getStatusLabel(status: VpcrFileStatus | null | undefined): string {
    switch (status?.toLowerCase()) {
      case 'added':
        return 'vpcr.fileStatusAdded';
      case 'removed':
        return 'vpcr.fileStatusRemoved';
      case 'modified':
        return 'vpcr.fileStatusModified';
      case 'unchanged':
        return 'vpcr.fileStatusUnchanged';
      default:
        return 'vpcr.fileStatusUnknown';
    }
  }
}
