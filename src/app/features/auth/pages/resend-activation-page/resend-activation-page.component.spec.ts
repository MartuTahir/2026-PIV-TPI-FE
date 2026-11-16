import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ResendActivationPageComponent } from './resend-activation-page.component';

describe('ResendActivationPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('focuses the email field on an invalid submit and never calls the API', () => {
    const resendActivation = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ResendActivationPageComponent],
      providers: [
        provideRouter([]),
        provideFakeI18n(),
        { provide: AuthService, useValue: { resendActivation } },
      ],
    });
    const fixture = TestBed.createComponent(ResendActivationPageComponent);
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    fixture.detectChanges();

    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(document.activeElement).toBe(root.querySelector('input[type="email"]'));
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
    expect(resendActivation).not.toHaveBeenCalled();
    root.remove();
  });
});
