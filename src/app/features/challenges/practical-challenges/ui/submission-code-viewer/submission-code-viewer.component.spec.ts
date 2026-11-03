import { TestBed } from '@angular/core/testing';
import { ComponentFixture } from '@angular/core/testing';
import { I18nPort, provideFakeI18n } from '../../../../../core/i18n';
import {
  SubmissionCodeViewerComponent,
  ReviewCommentInput,
} from './submission-code-viewer.component';

describe('SubmissionCodeViewerComponent', () => {
  let component: SubmissionCodeViewerComponent;
  let fixture: ComponentFixture<SubmissionCodeViewerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmissionCodeViewerComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(SubmissionCodeViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should parse and render the diff', () => {
    const diff = '--- a\n+++ b\n@@ -1,1 +1,1 @@\n- old\n+ new';
    fixture.componentRef.setInput('diff', diff);
    fixture.detectChanges();
    
    expect(component.files().length).toBe(1);
    expect(component.files()[0].lines.length).toBe(3); // hunk, removed, added
  });

  it('should select a line on click', () => {
    const diff = '--- a\n+++ b\n@@ -1,1 +1,1 @@\n- old\n+ new';
    fixture.componentRef.setInput('diff', diff);
    fixture.detectChanges();

    // The first real line is the removed line (line 1)
    const removedLine = component.files()[0].lines[1];
    component.toggleLine(component.files()[0].path, removedLine);

    expect(component.selection()).toEqual({
      filePath: component.files()[0].path,
      startLine: 1,
      endLine: 1,
      side: 'OLD',
    });
  });

  it('should emit a comment when submitted', () => {
    const diff = '--- a\n+++ b\n@@ -1,1 +1,1 @@\n- old\n+ new';
    fixture.componentRef.setInput('diff', diff);
    fixture.detectChanges();

    const removedLine = component.files()[0].lines[1];
    component.toggleLine(component.files()[0].path, removedLine);
    
    component.updateDraft({ body: 'Bug here', severity: 'CRITICAL' });
    
    spyOn(component.commentAdded, 'emit');
    component.submitComment();

    expect(component.commentAdded).toHaveBeenCalledWith({
      filePath: component.files()[0].path,
      startLine: 1,
      endLine: 1,
      side: 'OLD',
      severity: 'CRITICAL',
      body: 'Bug here',
      suggestedFix: undefined,
    });
    expect(component.selection()).toBeNull();
  });
});
