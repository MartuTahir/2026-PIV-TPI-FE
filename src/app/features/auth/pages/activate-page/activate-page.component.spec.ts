import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ActivatePageComponent } from './activate-page.component';

describe('ActivatePageComponent', () => {
  async function create(
    token: string | null,
    activate = vi.fn(),
  ): Promise<ComponentFixture<ActivatePageComponent>> {
    await TestBed.configureTestingModule({
      imports: [ActivatePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { activate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ActivatePageComponent);
    fixture.detectChanges();
    return fixture;
  }

  const alert = (fixture: ComponentFixture<ActivatePageComponent>): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');

  it('announces right away that the link has no token, as an alert', async () => {
    const fixture = await create(null);

    expect(alert(fixture)?.textContent?.trim()).toBe('El enlace no tiene un token válido.');
  });

  it('shows nothing urgent before the person asks to activate', async () => {
    const fixture = await create('abc');

    expect(alert(fixture)).toBeNull();
  });

  it('announces a failed activation as an alert, once', async () => {
    const activate = vi.fn().mockReturnValue(throwError(() => new Error('boom')));
    const fixture = await create('abc', activate);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('generic-button')?.click();
    fixture.detectChanges();

    expect(activate).toHaveBeenCalledTimes(1);
    const alerts = (fixture.nativeElement as HTMLElement).querySelectorAll('[role="alert"]');
    expect(alerts.length).toBe(1);
    expect(alerts[0].textContent?.trim()).toBe('No pudimos activar la cuenta. Probá de nuevo.');
  });
});
