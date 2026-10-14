import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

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
});
