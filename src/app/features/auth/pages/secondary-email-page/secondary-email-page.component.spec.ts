import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { SecondaryEmailPageComponent } from './secondary-email-page.component';

describe('SecondaryEmailPageComponent', () => {
  let fixture: ComponentFixture<SecondaryEmailPageComponent>;
  let confirmSecondaryEmailLink: ReturnType<typeof vi.fn>;
  let toast: { error: ReturnType<typeof vi.fn> };

  function create(token: string | null): void {
    confirmSecondaryEmailLink = vi.fn(() => of(undefined));
    toast = { error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SecondaryEmailPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { confirmSecondaryEmailLink } },
        { provide: ToastService, useValue: toast },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
        },
      ],
    });
    fixture = TestBed.createComponent(SecondaryEmailPageComponent);
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('does not confirm when the page opens', () => {
    create('abc');
    expect(confirmSecondaryEmailLink).not.toHaveBeenCalled();
  });

  it('confirms the token on click', () => {
    create('abc');
    click('Confirmar correo');
    expect(confirmSecondaryEmailLink).toHaveBeenCalledWith({ token: 'abc' });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('quedó verificado');
  });

  it('writes an invalid link on the page and does not toast', () => {
    create('abc');
    confirmSecondaryEmailLink.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'https://tpi.utn.frc/errors/invalid-link',
              title: 'Invalid link',
              status: 400,
              detail: '',
              instance: '',
              requestId: '',
            },
            'invalid-link',
          ),
      ),
    );
    click('Confirmar correo');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('no es válido');
    expect(toast.error).not.toHaveBeenCalled();
  });

  function click(label: string): void {
    const host = fixture.nativeElement as HTMLElement;
    Array.from(host.querySelectorAll('button'))
      .find(item => item.textContent?.includes(label))
      ?.click();
    fixture.detectChanges();
  }
});
