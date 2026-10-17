import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import { AppearanceService, GenericSegmented, ThemeService } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthShell } from './auth-shell';

@Component({
  imports: [AuthShell],
  template: `
    <app-auth-shell title="Activar cuenta" subtitle="Último paso">
      <p class="body">Formulario</p>
    </app-auth-shell>
  `,
})
class Host {}

describe('AuthShell', () => {
  const render = (): HTMLElement => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders the title and the subtitle', () => {
    const root = render();
    expect(root.querySelector('generic-title')?.textContent).toContain('Activar cuenta');
    expect(root.textContent).toContain('Último paso');
  });

  it('projects the content inside the card', () => {
    expect(render().querySelector('.card .body')?.textContent).toContain('Formulario');
  });

  it('offers the theme and appearance switches before signing in', () => {
    const root = render();
    const prefs = root.querySelector('app-auth-prefs');
    expect(prefs?.getAttribute('role')).toBe('group');
    expect(prefs?.querySelectorAll('generic-segmented').length).toBe(2);
  });

  it('switches the theme and the appearance of the app', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const theme = TestBed.inject(ThemeService);
    const appearance = TestBed.inject(AppearanceService);
    const setTheme = vi.spyOn(theme, 'set');
    const setAppearance = vi.spyOn(appearance, 'set');
    const [themeSwitch, appearanceSwitch] = fixture.debugElement
      .queryAll(By.directive(GenericSegmented))
      .map(element => element.componentInstance as GenericSegmented);

    // A model only emits on a change, and both services keep their state between specs.
    const nextTheme = theme.theme() === 'light' ? 'dark' : 'light';
    const nextAppearance = appearance.appearance() === 'sober' ? 'arcade' : 'sober';

    themeSwitch.value.set(nextTheme);
    appearanceSwitch.value.set(nextAppearance);

    expect(setTheme).toHaveBeenCalledWith(nextTheme);
    expect(setAppearance).toHaveBeenCalledWith(nextAppearance);
  });
});
