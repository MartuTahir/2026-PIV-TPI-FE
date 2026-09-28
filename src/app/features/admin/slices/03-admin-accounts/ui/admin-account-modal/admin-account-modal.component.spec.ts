import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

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

  it('validates required userId field with minLength 3', () => {
    const userId = component.form.get('userId');

    expect(userId?.valid).toBe(false);

    userId?.setValue('ab');
    expect(userId?.valid).toBe(false);

    userId?.setValue('usr-admin-test');
    expect(userId?.valid).toBe(true);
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
      userId: '  usr-promoted-01  ',
    });

    component.onSubmit();

    expect(submittedPayload).toEqual({
      userId: 'usr-promoted-01',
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
