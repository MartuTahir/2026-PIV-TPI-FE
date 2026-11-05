import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TPipe } from '../../../../../../core/i18n';

import { VpcrDiffFile } from '../../data-access';
import { VpcrDiffPreviewComponent } from './vpcr-diff-preview.component';

describe('VpcrDiffPreviewComponent', () => {
  let fixture: ComponentFixture<VpcrDiffPreviewComponent>;
  let component: VpcrDiffPreviewComponent;

  const files: VpcrDiffFile[] = [
    {
      path: 'src/Main.java',
      status: 'MODIFIED',
      additions: 3,
      deletions: 2,
      hunks: [
        {
          oldStart: 1,
          oldCount: 2,
          newStart: 1,
          newCount: 3,
          lines: [
            { kind: 'CTX', oldLine: 1, newLine: 1, content: 'package main;', noNewlineAtEndOfFile: false },
            { kind: 'DEL', oldLine: 2, newLine: null, content: 'old line', noNewlineAtEndOfFile: false },
            { kind: 'ADD', oldLine: null, newLine: 2, content: 'new line', noNewlineAtEndOfFile: false },
            { kind: 'ADD', oldLine: null, newLine: 3, content: 'another line', noNewlineAtEndOfFile: false },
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
          ],
        },
      ],
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, TPipe],
    });
    fixture = TestBed.createComponent(VpcrDiffPreviewComponent);
    component = fixture.componentInstance;
    component.files = files;
    fixture.detectChanges();
  });

  it('should render all diff files', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const fileElements = nativeElement.querySelectorAll('.diff-file');
    expect(fileElements.length).toBe(2);
    expect(fileElements[0]?.textContent).toContain('src/Main.java');
    expect(fileElements[1]?.textContent).toContain('src/Util.java');
  });

  it('should show file additions and deletions', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const additions = nativeElement.querySelectorAll('.additions');
    const deletions = nativeElement.querySelectorAll('.deletions');

    expect(additions[0]?.textContent).toContain('+5');
    expect(deletions[0]?.textContent).toContain('-3');
  });

  it('should render file status badge', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const badges = nativeElement.querySelectorAll('generic-badge');
    expect(badges.length).toBe(2);
  });

  it('should render hunk headers', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const hunkHeaders = nativeElement.querySelectorAll('.hunk-header');
    expect(hunkHeaders.length).toBe(2);
    expect(hunkHeaders[0]?.textContent).toContain('1,2 → 1,3');
  });

  it('should render diff lines with correct prefixes', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const addedLines = nativeElement.querySelectorAll('.prefix-add');
    const deletedLines = nativeElement.querySelectorAll('.prefix-del');

    expect(addedLines.length).toBeGreaterThan(0);
    expect(deletedLines.length).toBeGreaterThan(0);
  });

  it('should render line numbers', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const oldLineNumbers = nativeElement.querySelectorAll('.old-line');
    const newLineNumbers = nativeElement.querySelectorAll('.new-line');

    expect(oldLineNumbers.length).toBeGreaterThan(0);
    expect(newLineNumbers.length).toBeGreaterThan(0);
  });

  it('should show no files message when files array is empty', () => {
    component.files = [];
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const noFiles = nativeElement.querySelector('.no-files');
    expect(noFiles).toBeTruthy();
    expect(noFiles?.textContent).toContain('No preview available');
  });

  it('should handle files with no hunks', () => {
    component.files = [
      {
        path: 'src/Empty.java',
        status: 'UNCHANGED',
        additions: 0,
        deletions: 0,
        hunks: [],
      },
    ];
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const fileElement = nativeElement.querySelector('.diff-file');
    expect(fileElement).toBeTruthy();
    expect(fileElement?.textContent).toContain('src/Empty.java');
  });

  it('should show status-specific border color', () => {
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const addedFile = nativeElement.querySelector('.status-added');
    expect(addedFile).toBeTruthy();
  });
}
);
