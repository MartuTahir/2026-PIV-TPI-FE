import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { VpcrDiffFile } from '../../data-access/review-challenge.models';
import { VpcrDiffViewerComponent } from './vpcr-diff-viewer.component';

const file: VpcrDiffFile = {
  path: 'src/Main.java',
  status: 'MODIFIED',
  additions: 1,
  deletions: 1,
  hunks: [
    {
      oldStart: 1,
      oldCount: 1,
      newStart: 1,
      newCount: 1,
      lines: [
        { kind: 'DEL', oldLine: 1, newLine: null, content: 'old', noNewlineAtEndOfFile: false },
        { kind: 'ADD', oldLine: null, newLine: 1, content: 'new', noNewlineAtEndOfFile: true },
        { kind: 'CTX', oldLine: 2, newLine: 2, content: 'same', noNewlineAtEndOfFile: false },
      ],
    },
  ],
};

describe('VpcrDiffViewerComponent', () => {
  let fixture: ComponentFixture<VpcrDiffViewerComponent>;
  let component: VpcrDiffViewerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VpcrDiffViewerComponent],
      providers: [provideFakeI18n()],
    })
      .overrideComponent(VpcrDiffViewerComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(VpcrDiffViewerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('files', [file]);
    fixture.detectChanges();
  });

  function call<T>(name: string, ...args: unknown[]): T {
    return (component as unknown as Record<string, (...values: unknown[]) => T>)[name](...args);
  }

  it('emits the line side and numbers without inventing missing values', () => {
    const emitted = vi.fn();
    component.linePicked.subscribe(emitted);

    call('pick', 'src/Main.java', file.hunks[0].lines[1]);

    expect(emitted).toHaveBeenCalledWith({
      filePath: 'src/Main.java',
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });
  });

  it('highlights the inclusive selected range on the chosen side', () => {
    fixture.componentRef.setInput('selection', {
      filePath: 'src/Main.java',
      side: 'NEW',
      startLine: 1,
      endLine: 1,
    });
    fixture.detectChanges();

    expect(call('isSelected', 'src/Main.java', file.hunks[0].lines[1])).toBe(true);
    expect(call('isSelected', 'src/Main.java', file.hunks[0].lines[0])).toBe(false);
  });

  it('disables deleted lines when only NEW-side selection is allowed', () => {
    fixture.componentRef.setInput('allowedSides', ['NEW']);

    expect(call('isLinePickable', file.hunks[0].lines[0])).toBe(false);
    expect(call('isLinePickable', file.hunks[0].lines[1])).toBe(true);
    expect(call('isLinePickable', file.hunks[0].lines[2])).toBe(true);
  });

  it('describes every line kind and file status', () => {
    expect(call('signOf', 'ADD')).toBe('+');
    expect(call('signOf', 'DEL')).toBe('-');
    expect(call('signOf', 'CTX')).toBe(' ');
    expect(call('kindKey', 'ADD')).toBe('vpcr.diffLineAdded');
    expect(call('kindKey', 'DEL')).toBe('vpcr.diffLineRemoved');
    expect(call('kindKey', 'CTX')).toBeNull();
    expect(call('statusKey', 'ADDED')).toBe('vpcr.fileStatusAdded');
    expect(call('statusTone', 'DELETED')).toBe('danger');
  });
});

describe('VpcrDiffViewerComponent focus', () => {
  let fixture: ComponentFixture<VpcrDiffViewerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VpcrDiffViewerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(VpcrDiffViewerComponent);
    fixture.componentRef.setInput('files', [file]);
    fixture.detectChanges();
  });

  const buttons = (): HTMLButtonElement[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button.line'),
    );

  it('offers the whole diff as one Tab stop and walks it with the arrow keys', () => {
    expect(buttons()).toHaveLength(3);
    const stops = buttons().filter(button => button.getAttribute('tabindex') === '0');
    expect(stops).toHaveLength(1);

    stops[0].focus();
    fixture.detectChanges();
    stops[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();

    const after = buttons().filter(button => button.getAttribute('tabindex') === '0');
    expect(after).toHaveLength(1);
    expect(after[0]).not.toBe(stops[0]);
    expect(document.activeElement).toBe(after[0]);
  });

  it('says what the colour of the line says, for a screen reader', () => {
    const [deleted, added] = buttons();

    expect(deleted.textContent).toContain('Eliminada');
    expect(added.textContent).toContain('Agregada');
    // The sign stays out of the name: the word carries the meaning.
    expect(deleted.querySelector('[aria-hidden="true"]')?.textContent).toBe('-');
  });
});
