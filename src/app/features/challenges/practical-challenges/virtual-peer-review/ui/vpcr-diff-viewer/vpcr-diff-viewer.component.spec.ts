import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { TPipe } from '../../../../../../core/i18n';
import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import {
  VpcrDiffFile,
  VpcrDiffLine,
} from '../../data-access';
import { VpcrDiffViewerComponent } from './vpcr-diff-viewer.component';

describe('VpcrDiffViewerComponent', () => {
  let fixture: ComponentFixture<VpcrDiffViewerComponent>;
  let component: VpcrDiffViewerComponent;

  const files: VpcrDiffFile[] = [
    {
      path: 'src/Main.java',
      status: 'MODIFIED',
      additions: 5,
      deletions: 3,
      hunks: [
        {
          oldStart: 10,
          oldCount: 3,
          newStart: 10,
          newCount: 5,
          lines: [
            { kind: 'CTX', oldLine: 10, newLine: 10, content: 'ctx line', noNewlineAtEndOfFile: false },
            { kind: 'DEL', oldLine: 11, newLine: null, content: 'removed line', noNewlineAtEndOfFile: false },
            { kind: 'ADD', oldLine: null, newLine: 11, content: 'added line', noNewlineAtEndOfFile: false },
            { kind: 'CTX', oldLine: 12, newLine: 12, content: 'ctx line 2', noNewlineAtEndOfFile: false },
          ],
        },
      ],
    },
    {
      path: 'src/Util.java',
      status: 'ADDED',
      additions: 10,
      deletions: 0,
      hunks: [
        {
          oldStart: 0,
          oldCount: 0,
          newStart: 1,
          newCount: 10,
          lines: [
            { kind: 'ADD', oldLine: null, newLine: 1, content: 'package util;', noNewlineAtEndOfFile: false },
            { kind: 'ADD', oldLine: null, newLine: 2, content: 'public class Util {}', noNewlineAtEndOfFile: false },
          ],
        },
      ],
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, TPipe, GenericBadge, GenericButton],
    });
    fixture = TestBed.createComponent(VpcrDiffViewerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('files', files);
  });

  it('should render diff files with headers', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const fileHeaders = nativeElement.querySelectorAll('.diff-file');
    expect(fileHeaders.length).toBe(2);
    expect(fileHeaders[0]?.textContent).toContain('src/Main.java');
    expect(fileHeaders[0]?.textContent).toContain('+5');
    expect(fileHeaders[0]?.textContent).toContain('-3');
  });

  it('should render file status badge', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const badge = nativeElement.querySelector('generic-badge');
    expect(badge).toBeTruthy();
  });

  it('should render hunks with line numbers', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const hunkHeaders = nativeElement.querySelectorAll('.hunk-header');
    expect(hunkHeaders.length).toBe(2);
    expect(hunkHeaders[0]?.textContent).toContain('10,3 → 10,5');
  });

  it('should render diff lines with prefixes', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const diffLines = nativeElement.querySelectorAll('.diff-line');
    expect(diffLines.length).toBeGreaterThan(0);

    const addedLine = Array.from(diffLines).find((el) => (el as HTMLElement).classList.contains('line-add'));
    expect(addedLine).toBeTruthy();
    expect(addedLine?.textContent).toContain('added line');

    const deletedLine = Array.from(diffLines).find((el) => (el as HTMLElement).classList.contains('line-del'));
    expect(deletedLine).toBeTruthy();
    expect(deletedLine?.textContent).toContain('removed line');
  });

  it('should emit lineSelected event when clicking a diff line', () => {
    const lineSelectedSpy = vi.spyOn(component.lineSelected, 'emit');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const firstLine = nativeElement.querySelector<HTMLButtonElement>('.diff-line')!;
    firstLine.click();

    expect(lineSelectedSpy).toHaveBeenCalledWith({
      filePath: 'src/Main.java',
      lineNumber: 11,
      side: 'NEW',
    });
  });

  it('should determine side correctly for ADD lines', () => {
    const line: VpcrDiffLine = { kind: 'ADD', oldLine: null, newLine: 5, content: 'line', noNewlineAtEndOfFile: false };
    const lineSelectedSpy = vi.spyOn(component.lineSelected, 'emit');
    (component as unknown as { onLineClick: (path: string, line: VpcrDiffLine, file: VpcrDiffFile) => void }).onLineClick('src/Main.java', line, files[0]);
    expect(lineSelectedSpy).toHaveBeenCalledWith({
      filePath: 'src/Main.java',
      lineNumber: 5,
      side: 'NEW',
    });
  });

  it('should determine side correctly for DEL lines', () => {
    const line: VpcrDiffLine = { kind: 'DEL', oldLine: 3, newLine: null, content: 'line', noNewlineAtEndOfFile: false };
    const lineSelectedSpy = vi.spyOn(component.lineSelected, 'emit');
    (component as unknown as { onLineClick: (path: string, line: VpcrDiffLine, file: VpcrDiffFile) => void }).onLineClick('src/Main.java', line, files[0]);
    expect(lineSelectedSpy).toHaveBeenCalledWith({
      filePath: 'src/Main.java',
      lineNumber: 3,
      side: 'OLD',
    });
  });

  it('should translate file status labels', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const addedBadge = nativeElement.querySelector('.status-added');
    expect(addedBadge).toBeTruthy();

    const removedBadge = nativeElement.querySelector('.status-removed');
    expect(removedBadge).toBeFalsy();
  });

  it('should show no files message when files array is empty', () => {
    fixture.componentRef.setInput('files', []);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const noFiles = nativeElement.querySelector('.no-files');
    expect(noFiles).toBeTruthy();
    expect(noFiles?.textContent).toContain('No files to display');
  });

  it('should handle null line kind as context', () => {
    const line: VpcrDiffLine = { kind: null, oldLine: 5, newLine: 5, content: 'ctx', noNewlineAtEndOfFile: false };
    const lineSelectedSpy = vi.spyOn(component.lineSelected, 'emit');
    (component as unknown as { onLineClick: (path: string, line: VpcrDiffLine, file: VpcrDiffFile) => void }).onLineClick('src/Main.java', line, files[0]);
    expect(lineSelectedSpy).toHaveBeenCalledWith({
      filePath: 'src/Main.java',
      lineNumber: 5,
      side: 'OLD',
    });
  });
});
