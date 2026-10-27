import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';

/** Compose kit controls until GenericTabs supports a close action for each file. */
@Component({
  selector: 'app-authoring-open-files',
  imports: [GenericButtonStyle, TPipe],
  template: `
    <!-- UI kit extension draft: docs/design/ui-kit-authoring-extensions.md -->
    <nav class="open-files" [attr.aria-label]="'practicalAuthoringV2.openFiles' | t">
      @if (explorerCollapsed()) {
        <button
          genericButton
          variant="ghost"
          class="explorer-toggle"
          size="sm"
          type="button"
          [title]="'practicalAuthoringV2.expandExplorer' | t"
          aria-controls="authoring-explorer"
          aria-expanded="false"
          (click)="explorerToggled.emit()"
        >
          <i class="codicon codicon-layout-sidebar-left" aria-hidden="true"></i>
          {{ 'practicalAuthoringV2.expandExplorerShort' | t }}
        </button>
      }
      @for (file of files(); track file.path) {
        <div class="open-file" [class.open-file--active]="file.path === selectedPath()">
          <button
            genericButton
            variant="quiet"
            size="sm"
            type="button"
            [title]="file.path"
            [attr.aria-pressed]="file.path === selectedPath()"
            (click)="selected.emit(file.path)"
          >
            <i class="codicon codicon-file-code" aria-hidden="true"></i>
            <span>{{ file.path.split('/').pop() }}</span>
            @if (modifiedPaths().includes(file.path)) {
              <span class="modified" [attr.aria-label]="'practicalAuthoringV2.modified' | t">
                •
              </span>
            }
          </button>
          <button
            genericButton
            variant="ghost"
            size="sm"
            iconOnly
            type="button"
            [attr.aria-label]="'practicalAuthoringV2.closeFile' | t: { path: file.path }"
            [title]="'practicalAuthoringV2.closeFile' | t: { path: file.path }"
            (click)="closed.emit(file.path)"
          >
            <i class="codicon codicon-close" aria-hidden="true"></i>
          </button>
        </div>
      }
    </nav>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .open-files {
        display: flex;
        min-height: 2.5rem;
        overflow-x: auto;
        padding-inline: 0.25rem;
        border-bottom: 1px solid var(--tpi-border);
      }
      .open-file {
        display: flex;
        flex: none;
        align-items: center;
        gap: 0.125rem;
        padding: 0.125rem 0.25rem;
        border-right: 1px solid var(--tpi-border);
        border-top: 2px solid transparent;
      }
      .open-file--active {
        border-top-color: var(--tpi-warning);
        background: var(--tpi-bg);
      }
      .open-file span {
        max-width: 16rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .modified {
        color: var(--tpi-warning);
      }
      .explorer-toggle {
        flex: none;
        align-self: center;
        margin-right: 0.25rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthoringOpenFilesComponent {
  readonly files = input.required<readonly WorkspaceFileDto[]>();
  readonly selectedPath = input<string | null>(null);
  readonly modifiedPaths = input<readonly string[]>([]);
  readonly explorerCollapsed = input(false);
  readonly selected = output<string>();
  readonly closed = output<string>();
  readonly explorerToggled = output<void>();
}
