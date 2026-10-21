import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericDateTimeField } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { AssignModeratorRequest } from '../../data-access/community.models';
import { ModeratorAssignDrawerComponent } from './moderator-assign-drawer.component';

describe('ModeratorAssignDrawerComponent', () => {
  let fixture: ComponentFixture<ModeratorAssignDrawerComponent>;
  let host: HTMLElement;
  let submitted: AssignModeratorRequest[];
  let closed: number;
  let edited: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModeratorAssignDrawerComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ModeratorAssignDrawerComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('studentOptions', [
      { value: 'u-1', label: 'Ana Perez' },
      { value: 'u-2', label: 'Luis Gomez' },
    ]);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    submitted = [];
    closed = 0;
    edited = 0;
    fixture.componentInstance.submitted.subscribe(request => submitted.push(request));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.componentInstance.edited.subscribe(() => edited++);
  });

  const select = (): HTMLSelectElement =>
    host.querySelector<HTMLSelectElement>('generic-select select')!;
  const textarea = (): HTMLTextAreaElement =>
    host.querySelector<HTMLTextAreaElement>('generic-textarea textarea')!;
  const dateField = (): GenericDateTimeField =>
    fixture.debugElement.query(By.directive(GenericDateTimeField))
      .componentInstance as GenericDateTimeField;

  function button(key: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === key,
    );
    if (!found) throw new Error(`Button "${key}" not rendered`);
    return found;
  }

  function pickStudent(value: string): void {
    select().value = value;
    select().dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function type(text: string): void {
    textarea().value = text;
    textarea().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function setExpiry(value: string): void {
    dateField().value.set(value);
    fixture.detectChanges();
  }

  function submit(): void {
    button('community.moderators.assign.submit').click();
    fixture.detectChanges();
  }

  const text = (): string => host.textContent ?? '';

  it('renders a drawer dialog with a visible label per field and required in text', () => {
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(text()).toContain('community.moderators.assign.title');
    expect(text()).toContain('community.moderators.assign.studentLabel');
    expect(text()).toContain('community.moderators.assign.reasonLabel');
    expect(text()).toContain('community.moderators.assign.expiresAtLabel');
    expect(text()).toContain('community.moderators.assign.requiredText');
  });

  it('shows the student required error on an empty submit and emits nothing', () => {
    submit();

    expect(text()).toContain('community.moderators.assign.errors.studentRequired');
    expect(select().getAttribute('aria-invalid')).toBe('true');
    expect(submitted).toEqual([]);
  });

  it('recomputes the error from the current values after the first attempt (no second submit)', () => {
    submit();
    expect(text()).toContain('community.moderators.assign.errors.studentRequired');

    pickStudent('u-1');

    expect(text()).not.toContain('community.moderators.assign.errors.studentRequired');
    expect(select().getAttribute('aria-invalid')).toBeNull();
  });

  it('does not show errors before the first attempt', () => {
    type('x'.repeat(1001));

    expect(text()).not.toContain('community.moderators.assign.errors.');
  });

  it('moves focus to the first invalid field after a failed submit', async () => {
    submit();
    await fixture.whenStable();

    expect(document.activeElement).toBe(select());
  });

  describe('focus after a failed save', () => {
    async function failSave(errors: Record<string, string>): Promise<void> {
      pickStudent('u-1');
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur();
      fixture.componentRef.setInput('serverErrors', errors);
      fixture.componentRef.setInput('saving', false);
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('focuses the first field with a server error', async () => {
      await failSave({
        expiresAt: 'community.errors.field.expiresAt',
        reason: 'community.errors.field.reason',
      });

      expect(document.activeElement).toBe(textarea());
    });

    it('focuses the student select when it has the server error', async () => {
      await failSave({ student: 'community.errors.field.student' });

      expect(document.activeElement).toBe(select());
    });

    it('does not steal the focus when the save ends without server errors', async () => {
      await failSave({});

      expect(document.activeElement).not.toBe(select());
      expect(document.activeElement).not.toBe(textarea());
    });

    it('does not move the focus when the user edits a field', async () => {
      await failSave({ student: 'community.errors.field.student' });
      textarea().focus();

      type('typing');
      fixture.componentRef.setInput('serverErrors', {});
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(textarea());
    });
  });

  it('flags a reason over 1000 characters and a past expiry', () => {
    pickStudent('u-1');
    type('x'.repeat(1001));
    setExpiry('2000-01-01T10:00');
    submit();

    expect(text()).toContain('community.moderators.assign.errors.reasonTooLong');
    expect(text()).toContain('community.moderators.assign.errors.expiresAtPast');
    expect(submitted).toEqual([]);
  });

  it('emits the request with only the filled optionals, ISO expiry', () => {
    pickStudent('u-2');
    submit();
    expect(submitted).toEqual([{ studentUserId: 'u-2' }]);

    type('  trusted  ');
    setExpiry('2999-01-01T10:00');
    submit();
    expect(submitted[1]).toEqual({
      studentUserId: 'u-2',
      reason: 'trusted',
      expiresAt: new Date('2999-01-01T10:00').toISOString(),
    });
  });

  it('shows server field errors until the user edits that field, and emits edited', () => {
    pickStudent('u-1');
    fixture.componentRef.setInput('serverErrors', {
      student: 'community.errors.field.student',
      expiresAt: 'community.errors.field.expiresAt',
    });
    fixture.detectChanges();
    expect(text()).toContain('community.errors.field.student');
    expect(text()).toContain('community.errors.field.expiresAt');
    const before = edited;

    pickStudent('u-2');

    expect(edited).toBeGreaterThan(before);
    expect(text()).not.toContain('community.errors.field.student');
    expect(text()).toContain('community.errors.field.expiresAt');
  });

  it('shows the action error in a danger callout and keeps what the user typed', () => {
    pickStudent('u-1');
    type('keep me');
    fixture.componentRef.setInput('actionError', 'community.errors.assign.server');
    fixture.detectChanges();

    expect(host.querySelector('generic-callout')?.textContent).toContain(
      'community.errors.assign.server',
    );
    expect(textarea().value).toBe('keep me');
    expect(select().value).toBe('u-1');
  });

  it('disables submit and swaps the label while saving, without closing', () => {
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();

    const busy = button('community.moderators.assign.submitting');
    expect(busy.disabled).toBe(true);
    expect(closed).toBe(0);
  });

  it('emits closed on cancel', () => {
    button('community.moderators.assign.cancel').click();
    fixture.detectChanges();

    expect(closed).toBe(1);
  });

  it('emits closed on Escape', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(closed).toBe(1);
  });

  it('shows a live character counter for the reason', () => {
    type('abc');

    expect(text()).toContain('3');
    expect(text()).toContain('1000');
  });
});
