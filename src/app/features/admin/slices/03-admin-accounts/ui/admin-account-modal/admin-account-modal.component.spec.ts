import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton } from '@2026-p4-fe/ui';

import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';
import { AdminAccountModalComponent } from './admin-account-modal.component';

/**
 * Stands in for the real trigger on `admin-accounts-page`
 * ("+ Asignar Administrador"); the modal itself is the real component.
 */
@Component({
  selector: 'app-admin-account-modal-host',
  imports: [AdminAccountModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button id="grant-trigger" type="button" (click)="open.set(true)">
      + Asignar Administrador
    </button>
    <app-admin-account-modal [open]="open()" (closed)="open.set(false)" />
  `,
})
class HostComponent {
  readonly open = signal(false);
}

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

  // Keyboard-only pass over the real drawer, wired exactly as
  // `admin-accounts-page` wires it, per the accessibility skill's DoD: open,
  // focus inside, Tab/Shift+Tab cycles, Esc closes and returns focus to the
  // trigger. jsdom has no layout, so CDK would treat every element as hidden
  // and find nothing to focus.
  describe('keyboard navigation (real overlay)', () => {
    let hostFixture: ComponentFixture<HostComponent>;
    let host: HTMLElement;

    beforeEach(async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(10);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(10);

      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
      hostFixture = TestBed.createComponent(HostComponent);
      host = hostFixture.nativeElement as HTMLElement;
      document.body.appendChild(host);
      hostFixture.detectChanges();
    });

    afterEach(() => {
      vi.restoreAllMocks();
      host.remove();
    });

    async function settle(): Promise<void> {
      hostFixture.detectChanges();
      await hostFixture.whenStable();
      hostFixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve));
    }

    function press(key: string): void {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }

    it('opens with Enter, traps Tab, and Esc returns focus to the trigger', async () => {
      const trigger = host.querySelector<HTMLButtonElement>('#grant-trigger')!;
      trigger.focus();
      trigger.click(); // Enter/Space on a focused native <button> activates it the same way.
      await settle();

      const panel = host.querySelector('generic-drawer [role="dialog"]');
      expect(panel).not.toBeNull();
      expect(panel?.contains(document.activeElement)).toBe(true);

      const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
      expect(anchors.length).toBeGreaterThan(0);
      anchors[anchors.length - 1].dispatchEvent(new FocusEvent('focus'));
      expect(panel?.contains(document.activeElement)).toBe(true);

      press('Escape');
      await settle();

      expect(host.querySelector('generic-drawer [role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });
});
