import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../i18n/i18n-testing';
import { TopbarComponent } from './topbar.component';

describe('TopbarComponent', () => {
  let fixture: ComponentFixture<TopbarComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const trigger = (): HTMLButtonElement => host().querySelector<HTMLButtonElement>('.me-chip')!;
  const menu = (): HTMLElement | null => host().querySelector('#account-menu');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TopbarComponent],
      providers: [provideRouter([]), provideFakeI18n({ 'navbar.roles.PROFESSOR': 'Profesor' })],
    });
    fixture = TestBed.createComponent(TopbarComponent);
    fixture.componentRef.setInput('user', {
      firstName: 'Fabio',
      lastName: 'Bruschetti',
      role: 'PROFESSOR',
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows the initials, short name and role of the user', () => {
    expect(trigger().textContent).toContain('FB');
    expect(trigger().textContent).toContain('Fabio B.');
    expect(trigger().textContent).toContain('Profesor');
  });

  it('opens and closes the account menu, exposing its state', () => {
    expect(menu()).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    trigger().click();
    fixture.detectChanges();
    expect(menu()).not.toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');

    trigger().click();
    fixture.detectChanges();
    expect(menu()).toBeNull();
  });

  it('closes the menu with Escape and returns the focus to its button', () => {
    trigger().click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes the menu when clicking outside of it', () => {
    trigger().click();
    fixture.detectChanges();

    document.body.click();
    fixture.detectChanges();

    expect(menu()).toBeNull();
  });

  it('emits signOut from the menu', () => {
    let signedOut = 0;
    fixture.componentInstance.signOut.subscribe(() => signedOut++);
    trigger().click();
    fixture.detectChanges();

    host().querySelector<HTMLButtonElement>('.menu-item.danger')!.click();

    expect(signedOut).toBe(1);
  });
});
