import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { AdminAccountModalComponent } from './admin-account-modal.component';
import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';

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

  it('validates required fields', () => {
    const userId = component.form.get('userId');
    const username = component.form.get('username');
    const fullName = component.form.get('fullName');
    const email = component.form.get('email');

    expect(userId?.valid).toBe(false);
    expect(username?.valid).toBe(false);
    expect(fullName?.valid).toBe(false);
    expect(email?.valid).toBe(false);

    email?.setValue('invalid-email');
    expect(email?.valid).toBe(false);

    email?.setValue('valid@test.com');
    expect(email?.valid).toBe(true);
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

  it('emits submitted with trimmed data when form is valid', () => {
    let submittedPayload: GrantAdminRoleRequest | undefined;
    component.submitted.subscribe(p => {
      submittedPayload = p;
    });

    component.form.setValue({
      userId: ' admin-005 ',
      username: ' 412055-Parodi ',
      fullName: ' Pedro Parodi ',
      email: '412055@tecnicatura.frc.utn.edu.ar',
    });

    component.onSubmit();

    expect(submittedPayload).toEqual({
      userId: 'admin-005',
      username: '412055-Parodi',
      fullName: 'Pedro Parodi',
      email: '412055@tecnicatura.frc.utn.edu.ar',
    });
  });

  it('emits closed event and resets form on cancel', () => {
    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.form.get('username')?.setValue('test');
    component.setError('Some error');

    component.onClose();

    expect(closedEmitted).toBe(true);
    expect(component.errorMessage()).toBeNull();
    expect(component.form.get('username')?.value).toBe('');
  });

  it('displays error message when setError is called', () => {
    component.setError('El usuario ya es administrador.');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('El usuario ya es administrador.');
  });
});
