import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AccessDeniedPageComponent } from './access-denied-page.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('AccessDeniedPageComponent', () => {
  let fixture: ComponentFixture<AccessDeniedPageComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccessDeniedPageComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(AccessDeniedPageComponent);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  it('renders a heading announcing the denial', () => {
    const heading = root.querySelector('h1');
    expect(heading?.textContent).toContain('Acceso denegado');
  });

  it('moves keyboard focus to the heading so the redirect does not lose it', () => {
    const heading = root.querySelector('h1');
    expect(heading?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(heading);
  });

  it('explains the denial in plain text, not only through an icon', () => {
    expect(root.textContent).toContain('No tenés permisos para acceder a esta cohorte');
  });

  it('navigates to the courses list when the action button is clicked', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    const button = root.querySelector('generic-button');
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(navigateSpy).toHaveBeenCalledWith(['/courses']);
  });
});
