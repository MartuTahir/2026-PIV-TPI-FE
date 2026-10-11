import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ThemeService } from '@2026-p4-fe/ui';

import { NOTIFICATION_EVENT_SOURCE_FACTORY } from '../../../features/notifications/data-access/services/notifications.service';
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
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeI18n({ 'navbar.roles.PROFESSOR': 'Profesor' }),
        {
          // The bell opens an SSE stream on creation; jsdom has no EventSource.
          provide: NOTIFICATION_EVENT_SOURCE_FACTORY,
          useValue: (): EventSource =>
            ({
              addEventListener: (): void => undefined,
              close: (): void => undefined,
            }) as unknown as EventSource,
        },
      ],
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

  it('switches the theme with the topbar button, not from the account menu', () => {
    const theme = TestBed.inject(ThemeService);
    theme.set('dark');
    fixture.detectChanges();
    const toggle = host().querySelector<HTMLButtonElement>('button[genericIconButton]')!;

    expect(toggle.getAttribute('aria-label')).toBe('navbar.account.themeToLight');
    toggle.click();
    fixture.detectChanges();

    expect(theme.theme()).toBe('light');
    expect(toggle.getAttribute('aria-label')).toBe('navbar.account.themeToDark');
    trigger().click();
    fixture.detectChanges();
    expect(menu()?.querySelector('[aria-label="auth.stage.theme"]')).toBeNull();
  });

  it('puts the community chat next to the notifications for students and professors', () => {
    const chatLink = (): Element | null => host().querySelector('.actions > a[href="/chat"]');
    expect(chatLink()).not.toBeNull();

    fixture.componentRef.setInput('user', {
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: 'ADMIN',
    });
    fixture.detectChanges();
    expect(chatLink()).toBeNull();
  });

  it('keeps the gamification shortcuts out of the staff menu', () => {
    trigger().click();
    fixture.detectChanges();

    expect(menu()?.querySelector('a[href="/roadmap/student/avatar"]')).toBeNull();
    expect(menu()?.querySelector('a[href="/accounting"]')).toBeNull();
  });

  it('offers the character, inventory and wallet shortcuts to students', () => {
    fixture.componentRef.setInput('user', {
      firstName: 'Matías',
      lastName: 'Peralta',
      role: 'STUDENT',
      legajo: '40510',
    });
    trigger().click();
    fixture.detectChanges();

    expect(menu()?.querySelector('a[href="/roadmap/student/avatar"]')).not.toBeNull();
    expect(menu()?.querySelectorAll('a[href="/accounting"]')).toHaveLength(2);
    expect(menu()?.querySelector('.legajo')).not.toBeNull();
    expect(menu()?.querySelector('a[href="/profile?tab=appearance"]')).not.toBeNull();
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
