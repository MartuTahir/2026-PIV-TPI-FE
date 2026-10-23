import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { AuthoringWorktreeComponent } from './authoring-worktree.component';

describe('AuthoringWorktreeComponent', () => {
  let fixture: ComponentFixture<AuthoringWorktreeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AuthoringWorktreeComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AuthoringWorktreeComponent);
    fixture.componentRef.setInput('tree', []);
    fixture.detectChanges();
  });

  it('keeps the full repository path on segments nested below a branching parent', () => {
    const host = fixture.nativeElement as HTMLElement;
    host.insertAdjacentHTML(
      'beforeend',
      `<monaco-tree-file>
        <div class="monaco-tree-row"><div class="monaco-tree-name">src</div></div>
        <monaco-tree-file>
          <div class="monaco-tree-row"><div class="monaco-tree-name">main/java/ar</div></div>
        </monaco-tree-file>
      </monaco-tree-file>`,
    );

    const component = fixture.componentInstance as unknown as { decorateRows(): void };
    component.decorateRows();

    const paths = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[data-tree-segment-path]'),
      button => button.dataset['treeSegmentPath'],
    );
    expect(paths).toEqual(['src/main', 'src/main/java', 'src/main/java/ar']);
  });

  it('moves from a compressed folder segment to files and back with arrows', () => {
    const host = fixture.nativeElement as HTMLElement;
    host.insertAdjacentHTML(
      'beforeend',
      `<monaco-tree-file>
        <div class="monaco-tree-row"><i class="monaco-tree-arrow open"></i><div class="monaco-tree-name">src/main</div></div>
        <monaco-tree-file><div class="monaco-tree-row"><div class="monaco-tree-name">Main.java</div></div></monaco-tree-file>
        <monaco-tree-file><div class="monaco-tree-row"><div class="monaco-tree-name">Other.java</div></div></monaco-tree-file>
      </monaco-tree-file>`,
    );
    (fixture.componentInstance as unknown as { decorateRows(): void }).decorateRows();
    const rows = Array.from(host.querySelectorAll<HTMLElement>('.monaco-tree-row'));
    const segment = host.querySelector<HTMLButtonElement>('[data-tree-segment-path]')!;
    const key = (element: HTMLElement, value: string): void => {
      element.dispatchEvent(
        new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }),
      );
    };
    segment.focus();
    key(segment, 'ArrowDown');
    expect(document.activeElement).toBe(rows[1]);
    key(rows[1], 'ArrowDown');
    expect(document.activeElement).toBe(rows[2]);
    key(rows[2], 'ArrowUp');
    expect(document.activeElement).toBe(rows[1]);
    key(rows[1], 'ArrowLeft');
    expect(document.activeElement).toBe(rows[0]);
    key(rows[0], 'ArrowRight');
    expect(document.activeElement).toBe(rows[1]);
    expect(segment.tabIndex).toBe(-1);
    expect(rows.filter(row => row.tabIndex === 0)).toEqual([rows[1]]);
  });
});
