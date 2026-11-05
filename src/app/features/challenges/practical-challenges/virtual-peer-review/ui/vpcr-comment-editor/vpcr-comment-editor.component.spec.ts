import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { vi } from 'vitest';

import { TPipe } from '../../../../../../core/i18n';
import { GenericButton, GenericButtonStyle, GenericInput, GenericSelect, GenericSelectOption, GenericTextarea, GenericModal } from '@2026-p4-fe/ui';

import { VpcrCommentEditorComponent } from './vpcr-comment-editor.component';

describe('VpcrCommentEditorComponent', () => {
  let fixture: ComponentFixture<VpcrCommentEditorComponent>;
  let component: VpcrCommentEditorComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, TPipe, GenericButton, GenericButtonStyle, GenericInput, GenericSelect, GenericSelectOption, GenericTextarea, GenericModal],
    });
    fixture = TestBed.createComponent(VpcrCommentEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('filePath', 'src/Main.java');
    fixture.componentRef.setInput('startLine', 10);
    fixture.componentRef.setInput('endLine', 15);
    fixture.componentRef.setInput('side', 'NEW');
    fixture.componentRef.setInput('severities', ['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION']);
    fixture.detectChanges();
  });

  it('should render file, lines, and side info', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const fileInfo = nativeElement.querySelector('.file-path');
    const lineInfo = nativeElement.querySelector('.line-range');
    const sideInfo = nativeElement.querySelector('.side-info');

    expect(fileInfo?.textContent).toContain('src/Main.java');
    expect(lineInfo?.textContent).toContain('10-15');
    expect(sideInfo?.textContent).toContain('NEW');
  });

  it('should render target type options', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const targetTypeSelect = nativeElement.querySelector('generic-select');
    expect(targetTypeSelect).toBeTruthy();
  });

  it('should show file options when target type is FILE', () => {
    component.targetType.set('FILE');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const selects = nativeElement.querySelectorAll('generic-select');
    expect(selects[1]).toBeTruthy();
    expect(selects[2]).toBeTruthy();
    expect(selects[3]).toBeTruthy();
  });

  it('should show PR options when target type is PR_MESSAGE', () => {
    component.targetType.set('PR_MESSAGE');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const selects = nativeElement.querySelectorAll('generic-select');
    expect(selects[1]).toBeTruthy();
  });

  it('should require body to enable save', () => {
    component.body.set('');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(saveButton?.disabled).toBeTrue();
  });

  it('should enable save when body has content', () => {
    component.body.set('This is a comment');
    component.severity.set('MINOR');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(saveButton?.disabled).toBeFalse();
  });

  it('should emit commentSaved when saving', () => {
    const commentSavedSpy = vi.spyOn(component.commentSaved, 'emit');
    component.body.set('This is a comment');
    component.severity.set('MINOR');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    saveButton?.click();

    expect(commentSavedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        filePath: 'src/Main.java',
        startLine: 10,
        endLine: 15,
        side: 'NEW',
        severity: 'MINOR',
        body: 'This is a comment',
      })
    );
  });

  it('should emit cancelled when cancel is clicked', () => {
    const cancelledSpy = vi.spyOn(component.cancelled, 'emit');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const cancelButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="ghost"]')!;
    cancelButton?.click();

    expect(cancelledSpy).toHaveBeenCalled();
  });

  it('should require severity for FILE target type', () => {
    component.targetType.set('FILE');
    component.body.set('This is a comment');
    component.severity.set(null);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(saveButton?.disabled).toBeTrue();
  });

  it('should set prPart to null for FILE target type', () => {
    const commentSavedSpy = vi.spyOn(component.commentSaved, 'emit');
    component.targetType.set('FILE');
    component.prPart.set('TITLE');
    component.body.set('Comment');
    component.severity.set('MINOR');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    saveButton?.click();

    expect(commentSavedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        prPart: null,
      })
    );
  });

  it('should set branchRole to null for PR_MESSAGE target type', () => {
    const commentSavedSpy = vi.spyOn(component.commentSaved, 'emit');
    component.targetType.set('PR_MESSAGE');
    component.branchRole.set('SOURCE');
    component.body.set('Comment');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    saveButton?.click();

    expect(commentSavedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        branchRole: null,
        severity: 'MINOR',
      })
    );
  });

  it('should emit comment with suggested fix', () => {
    const commentSavedSpy = vi.spyOn(component.commentSaved, 'emit');
    component.body.set('This is a comment');
    component.suggestedFix.set('Use null check');
    component.severity.set('MAJOR');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const saveButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    saveButton?.click();

    expect(commentSavedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedFix: 'Use null check',
      })
    );
  });
});
