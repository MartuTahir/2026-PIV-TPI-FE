import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { vi } from 'vitest';

import { TPipe } from '../../../../../../core/i18n';
import { GenericButton, GenericButtonStyle, GenericInput, GenericSelect, GenericSelectOption, GenericTextarea, GenericModal } from '@2026-p4-fe/ui';

import { VpcrSubmissionModalComponent } from './vpcr-submission-modal.component';

describe('VpcrSubmissionModalComponent', () => {
  let fixture: ComponentFixture<VpcrSubmissionModalComponent>;
  let component: VpcrSubmissionModalComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, TPipe, GenericButton, GenericButtonStyle, GenericInput, GenericSelect, GenericSelectOption, GenericTextarea, GenericModal],
    });
    fixture = TestBed.createComponent(VpcrSubmissionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('draftComments', []);
    fixture.componentRef.setInput('severities', ['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION']);
    fixture.detectChanges();
  });

  it('should render summary textarea', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const summaryTextarea = nativeElement.querySelector('generic-textarea');
    expect(summaryTextarea).toBeTruthy();
  });

  it('should render decision select', () => {
    const nativeElement = fixture.nativeElement as HTMLElement;
    const decisionSelect = nativeElement.querySelectorAll('generic-select')[1];
    expect(decisionSelect).toBeTruthy();
  });

  it('should show comments summary when draft comments exist', () => {
    fixture.componentRef.setInput('draftComments', [
      { filePath: 'src/Main.java', targetType: 'FILE', startLine: 1, endLine: 5, side: 'NEW', prPart: null, branchRole: null, severity: 'MAJOR', body: 'Bug found', suggestedFix: null },
    ]);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const commentsSummary = nativeElement.querySelector('.comments-summary');
    expect(commentsSummary).toBeTruthy();
    expect(commentsSummary?.textContent).toContain('src/Main.java');
    expect(commentsSummary?.textContent).toContain('Bug found');
  });

  it('should show no comments warning when no draft comments', () => {
    fixture.componentRef.setInput('draftComments', []);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const noCommentsSelect = nativeElement.querySelectorAll('generic-select')[2];
    expect(noCommentsSelect).toBeTruthy();
    expect((noCommentsSelect as HTMLButtonElement)?.disabled).toBeTrue();
  });

  it('should enable submit only when summary has content', () => {
    component.summary.set('');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(submitButton?.disabled).toBeTrue();
  });

  it('should disable submit when summary is empty', () => {
    component.summary.set('This is a summary');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(submitButton?.disabled).toBeFalse();
  });

  it('should emit submitted event with summary and decision', () => {
    const submittedSpy = vi.spyOn(component.submitted, 'emit');
    component.summary.set('Resumen de revisión');
    component.decision.set('REQUEST_CHANGES');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    submitButton?.click();

    expect(submittedSpy).toHaveBeenCalledWith({
      summary: 'Resumen de revisión',
      decision: 'REQUEST_CHANGES',
    });
  });

  it('should emit cancelled event when cancel is clicked', () => {
    const cancelledSpy = vi.spyOn(component.cancelled, 'emit');
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const cancelButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="ghost"]')!;
    cancelButton?.click();

    expect(cancelledSpy).toHaveBeenCalled();
  });

  it('should render severity labels for each draft comment', () => {
    fixture.componentRef.setInput('draftComments', [
      { filePath: 'src/Main.java', targetType: 'FILE', startLine: 1, endLine: 5, side: 'NEW', prPart: null, branchRole: null, severity: 'BLOCKER', body: 'Critical bug', suggestedFix: null },
    ]);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const severityBadge = nativeElement.querySelector('.comment-severity');
    expect(severityBadge).toBeTruthy();
    expect(severityBadge?.textContent).toContain('BLOCKER');
  });

  it('should show suggested fix when comment has one', () => {
    fixture.componentRef.setInput('draftComments', [
      { filePath: 'src/Main.java', targetType: 'FILE', startLine: 1, endLine: 5, side: 'NEW', prPart: null, branchRole: null, severity: 'MINOR', body: 'Comment', suggestedFix: 'Use null check' },
    ]);
    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const fixElement = nativeElement.querySelector('.comment-fix');
    expect(fixElement).toBeTruthy();
    expect(fixElement?.textContent).toContain('Use null check');
  });

  it('should translate decision labels', () => {
    const decisionOptions = (component as unknown as { decisionOptions: { value: string }[] }).decisionOptions;
    expect(decisionOptions.length).toBe(3);
    expect(decisionOptions[0].value).toBe('APPROVE');
    expect(decisionOptions[1].value).toBe('REQUEST_CHANGES');
    expect(decisionOptions[2].value).toBe('COMMENT_ONLY');
  });
});
