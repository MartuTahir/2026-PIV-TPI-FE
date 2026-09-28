import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericButton } from '@2026-p4-fe/ui';

import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';
import { AdminAccountModalComponent } from './admin-account-modal.component';

describe('AdminAccountModalComponent', () => {
  let component: AdminAccountModalComponent;
  let fixture: ComponentFixture<AdminAccountModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAccountModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('initializes with an invalid empty form', () => {
    expect(component.form.valid).toBe(false);
  });

  it('only accepts a users-service UUID as userId', () => {
    const userId = component.form.get('userId');

    expect(userId?.valid).toBe(false);

    userId?.setValue('usr-admin-test');
    expect(userId?.valid).toBe(false);

    userId?.setValue('3f1c2b7e-8a4d-4f0e-9b61-2d5c7a9e1f00');
    expect(userId?.valid).toBe(true);
  });

  it('disables the submit button while the role change is in flight', () => {
    component.form.get('userId')?.setValue('3f1c2b7e-8a4d-4f0e-9b61-2d5c7a9e1f00');
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    const submit = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(button => button.attributes['type'] === 'submit');
    expect((submit?.componentInstance as GenericButton | undefined)?.disabled()).toBe(true);
  });

  it('does not emit submitted when form is invalid', () => {
    let submittedPayload: GrantAdminRoleRequest | undefined;
    component.submitted.subscribe(p => {
      submittedPayload = p;
    });

    component.onSubmit();
    expect(submittedPayload).toBeUndefined();
    expect(component.form.touched).toBe(true);
  });

  it('emits submitted with trimmed userId when form is valid', () => {
    let submittedPayload: GrantAdminRoleRequest | undefined;
    component.submitted.subscribe(p => {
      submittedPayload = p;
    });

    component.form.setValue({
      userId: '  3f1c2b7e-8a4d-4f0e-9b61-2d5c7a9e1f00  ',
    });

    component.onSubmit();

    expect(submittedPayload).toEqual({
      userId: '3f1c2b7e-8a4d-4f0e-9b61-2d5c7a9e1f00',
    });
  });

  it('emits closed event and resets form on cancel or close', () => {
    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.form.get('userId')?.setValue('usr-some-user');
    component.setError('Some error');

    component.onClose();

    expect(closedEmitted).toBe(true);
    expect(component.errorMessage()).toBeNull();
    expect(component.form.get('userId')?.value).toBe('');
  });

  it('resets form and error message when reset is called', () => {
    component.form.get('userId')?.setValue('usr-some-user');
    component.setError('Some error');

    component.reset();

    expect(component.errorMessage()).toBeNull();
    expect(component.form.get('userId')?.value).toBe('');
  });

  it('displays error message when setError is called', () => {
    component.setError('El usuario ya es administrador.');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('El usuario ya es administrador.');
  });
});
