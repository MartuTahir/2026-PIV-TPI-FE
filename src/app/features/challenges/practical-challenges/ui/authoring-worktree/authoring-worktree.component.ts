import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterEveryRender,
  inject,
  input,
  output,
} from '@angular/core';

import { MonacoTreeElement, NgxMonacoTreeComponent } from 'ngx-monaco-tree';

import { TPipe } from '../../../../../core/i18n';

export interface WorktreeContext {
  readonly directory: string;
  readonly x: number;
  readonly y: number;
  readonly origin: HTMLElement;
}

/** Keep the library's nested tree and folder expansion, adding keyboard and context integration. */
@Component({
  selector: 'app-authoring-worktree',
  imports: [NgxMonacoTreeComponent, TPipe],
  host: { '(keydown)': 'onKeydown($event)' },
  template: `
    <div role="tree" [attr.aria-label]="'practicalAuthoringV2.projectFiles' | t">
      <monaco-tree
        [tree]="tree()"
        [currentFile]="selectedPath()"
        (currentFileChange)="onSelection($event)"
        [theme]="theme()"
        width="100%"
        height="100%"
      />
    </div>
  `,
  styles: [
    `
      :host,
      [role='tree'] {
        display: block;
        height: 100%;
        min-height: 0;
      }
      :host ::ng-deep .monaco-tree {
        background: var(--tpi-surface);
        color: var(--tpi-text);
        overflow: auto;
      }
      :host ::ng-deep monaco-tree-icons,
      :host ::ng-deep monaco-tree-context-menu {
        display: none;
      }
      :host ::ng-deep .monaco-tree-row:focus-visible {
        outline: 2px solid var(--tpi-warning);
        outline-offset: -2px;
      }
      @media (prefers-reduced-motion: reduce) {
        :host ::ng-deep .monaco-tree-arrow {
          transition: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthoringWorktreeComponent {
  readonly tree = input.required<MonacoTreeElement[]>();
  readonly selectedPath = input<string | null>(null);
  readonly theme = input<'vs-dark' | 'vs-light'>('vs-dark');
  readonly selected = output<string>();
  readonly contextRequested = output<WorktreeContext>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const element = this.host.nativeElement;
    const contextListener = (event: MouseEvent): void => {
      const row =
        event.target instanceof HTMLElement
          ? event.target.closest<HTMLElement>('.monaco-tree-row')
          : null;
      if (!row) return;
      event.preventDefault();
      event.stopPropagation();
      const path = this.pathOf(row);
      const isFolder = !!row.querySelector('.monaco-tree-arrow');
      this.contextRequested.emit({
        directory: isFolder ? path : path.slice(0, Math.max(0, path.lastIndexOf('/'))),
        x: event.clientX,
        y: event.clientY,
        origin: row,
      });
    };
    element.addEventListener('contextmenu', contextListener, { capture: true });
    inject(DestroyRef).onDestroy(() =>
      element.removeEventListener('contextmenu', contextListener, { capture: true }),
    );
    afterEveryRender(() => this.decorateRows());
  }

  onSelection(path: string | null): void {
    if (path) this.selected.emit(path);
  }
  private rows(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.monaco-tree-row'));
  }
  private pathOf(row: HTMLElement): string {
    const parts: string[] = [];
    let element: HTMLElement | null = row.parentElement;
    while (element && element !== this.host.nativeElement) {
      if (element.tagName.toLowerCase() === 'monaco-tree-file') {
        const name = element.querySelector(
          ':scope > .monaco-tree-row .monaco-tree-name',
        )?.textContent;
        if (name) parts.unshift(name);
      }
      element = element.parentElement;
    }
    return parts.join('/');
  }
  private decorateRows(): void {
    const rows = this.rows();
    const focused = rows.find(row => row === document.activeElement);
    const active = rows.find(row => this.pathOf(row) === this.selectedPath());
    for (const row of rows) {
      const path = this.pathOf(row);
      row.setAttribute('role', 'treeitem');
      row.setAttribute('aria-label', path);
      row.setAttribute('aria-level', String(path.split('/').length));
      row.setAttribute('aria-selected', String(path === this.selectedPath()));
      row.tabIndex = row === (focused ?? active ?? rows[0]) ? 0 : -1;
      const arrow = row.querySelector('.monaco-tree-arrow');
      if (arrow) row.setAttribute('aria-expanded', String(arrow.classList.contains('open')));
      row.querySelector('img')?.setAttribute('alt', '');
    }
  }
  onKeydown(event: KeyboardEvent): void {
    const row =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('.monaco-tree-row')
        : null;
    if (!row) return;
    const rows = this.rows();
    const index = rows.indexOf(row);
    let target: HTMLElement | undefined;
    if (event.key === 'ArrowDown') target = rows[Math.min(index + 1, rows.length - 1)];
    else if (event.key === 'ArrowUp') target = rows[Math.max(index - 1, 0)];
    else if (event.key === 'Home') target = rows[0];
    else if (event.key === 'End') target = rows.at(-1);
    else if (event.key === 'Enter' || event.key === ' ') row.click();
    else if (event.key === 'ArrowRight') {
      if (row.getAttribute('aria-expanded') === 'false') row.click();
      else if (row.getAttribute('aria-expanded') === 'true') target = rows[index + 1];
    } else if (event.key === 'ArrowLeft') {
      if (row.getAttribute('aria-expanded') === 'true') row.click();
      else
        target =
          row.parentElement?.parentElement
            ?.closest('monaco-tree-file')
            ?.querySelector<HTMLElement>(':scope > .monaco-tree-row') ?? undefined;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    if (target) {
      rows.forEach(item => (item.tabIndex = item === target ? 0 : -1));
      target.focus();
    }
  }
}
