import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { CommonModule } from '@angular/common';

import { GenericBadge } from '@2026-p4-fe/ui';

import { VpcrFileInput, VpcrDiffLineKind } from '../../data-access';

/** Simple diff line for preview. */
interface DiffPreviewLine {
  readonly kind: VpcrDiffLineKind;
  readonly lineNumber: number | null;
  readonly content: string;
}

/** Simple hunk for preview. */
interface DiffPreviewHunk {
  readonly oldStart: number;
  readonly oldCount: number;
  readonly newStart: number;
  readonly newCount: number;
  readonly lines: readonly DiffPreviewLine[];
}

/** Simple file diff for preview. */
interface DiffPreviewFile {
  readonly path: string;
  readonly status: string;
  readonly hunks: readonly DiffPreviewHunk[];
}

@Component({
  selector: 'app-vpcr-diff-preview',
  standalone: true,
  imports: [CommonModule, GenericBadge],
  template: `
    <div class="diff-preview">
      @if (previewFiles().length === 0) {
        <p class="no-preview">{{ 'vpcr.authoring.noPreview' | t }}</p>
      }

      @for (file of previewFiles(); track file.path) {
        <div class="preview-file">
          <div class="file-header">
            <span class="file-path">{{ file.path }}</span>
            <generic-badge variant="secondary">{{ getStatusLabel(file.status) }}</generic-badge>
          </div>

          @for (hunk of file.hunks; track $index) {
            <div class="hunk">
              <div class="hunk-header">
                {{ hunk.oldStart }},{{ hunk.oldCount }} → {{ hunk.newStart }},{{ hunk.newCount }}
              </div>

              @for (line of hunk.lines; track $index) {
                <div class="diff-line line-{{ line.kind.toLowerCase() }}">
                  <span class="line-prefix">
                    @if (line.kind === 'ADD') {
                      <span class="prefix-add">+</span>
                    } @else if (line.kind === 'DEL') {
                      <span class="prefix-del">-</span>
                    } @else {
                      <span class="prefix-ctx"> </span>
                    }
                  </span>
                  <span class="line-content">{{ line.content || ' ' }}</span>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .diff-preview {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      font-family: monospace;
      font-size: 0.875rem;
    }

    .no-preview {
      text-align: center;
      color: var(--tpi-text-secondary);
      font-style: italic;
    }

    .preview-file {
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      overflow: hidden;
    }

    .file-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 0.75rem;
      background: var(--tpi-bg);
      border-bottom: 1px solid var(--tpi-border);
      font-weight: 500;
    }

    .file-path {
      font-family: monospace;
    }

    .hunk {
      padding: 0.25rem 0;
    }

    .hunk-header {
      background: var(--tpi-bg);
      padding: 0.25rem 0.75rem;
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }

    .diff-line {
      display: flex;
      gap: 0.5rem;
      padding: 0.125rem 0.75rem;
      white-space: pre;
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
      min-width: 16px;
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

    .line-content {
      flex: 1;
      overflow-x: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcrDiffPreviewComponent {
  readonly files = input<readonly VpcrFileInput[]>([]);

  readonly previewFiles = computed<readonly DiffPreviewFile[]>(() => {
    const inputFiles = this.files();
    if (inputFiles.length === 0) return [];

    return inputFiles.map(file => {
      const oldLines = file.originalContent?.split('\n') ?? [];
      const newLines = file.modifiedContent?.split('\n') ?? [];

      // Simple diff: mark lines that differ
      const hunks: DiffPreviewHunk[] = [];
      const maxLength = Math.max(oldLines.length, newLines.length);

      if (maxLength === 0) {
        return {
          path: file.path,
          status: 'UNCHANGED',
          hunks: [],
        };
      }

      // For simplicity, create one hunk for the entire file
      const hunkLines: DiffPreviewLine[] = [];
      let oldLineNum = 1;
      let newLineNum = 1;

      for (let i = 0; i < maxLength; i++) {
        const oldLine = oldLines[i] ?? null;
        const newLine = newLines[i] ?? null;

        if (oldLine === newLine) {
          // Context line
          if (oldLine !== null) {
            hunkLines.push({
              kind: 'CTX',
              lineNumber: oldLineNum,
              content: oldLine,
            });
            oldLineNum++;
            newLineNum++;
          }
        } else {
          // Different lines
          if (oldLine !== null) {
            hunkLines.push({
              kind: 'DEL',
              lineNumber: oldLineNum,
              content: oldLine,
            });
            oldLineNum++;
          }
          if (newLine !== null) {
            hunkLines.push({
              kind: 'ADD',
              lineNumber: newLineNum,
              content: newLine,
            });
            newLineNum++;
          }
        }
      }

      // Determine file status
      let status = 'UNCHANGED';
      if (file.originalContent === null && file.modifiedContent !== null) {
        status = 'ADDED';
      } else if (file.originalContent !== null && file.modifiedContent === null) {
        status = 'REMOVED';
      } else if (file.originalContent !== file.modifiedContent) {
        status = 'MODIFIED';
      }

      hunks.push({
        oldStart: 1,
        oldCount: oldLines.length,
        newStart: 1,
        newCount: newLines.length,
        lines: hunkLines,
      });

      return {
        path: file.path,
        status,
        hunks,
      };
    });
  });

  getStatusLabel(status: string): string {
    switch (status) {
      case 'ADDED':
        return 'Added';
      case 'REMOVED':
        return 'Removed';
      case 'MODIFIED':
        return 'Modified';
      default:
        return 'Unchanged';
    }
  }
}
