import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ProfileDetails } from '../../data-access/profile-details.models';
import { ProfileActivityCardComponent } from './profile-activity-card.component';

const BASE: ProfileDetails = {
  country: null,
  city: null,
  timeZone: null,
  description: null,
  emailVisibleToCourse: false,
  firstAccessAt: null,
  lastAccessAt: null,
  workplace: null,
  socialLinks: [],
};

describe('ProfileActivityCardComponent', () => {
  let fixture: ComponentFixture<ProfileActivityCardComponent>;

  function setUp(details: ProfileDetails): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ProfileActivityCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ProfileActivityCardComponent);
    fixture.componentRef.setInput('details', details);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the activity with relative dates', () => {
    const root = setUp({
      ...BASE,
      lastAccessAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      firstAccessAt: '2026-03-03T09:15:00Z',
    });
    const text = root.textContent ?? '';

    expect(text).toContain('Actividad de la cuenta');
    expect(text).toContain('Último acceso');
    expect(text).toContain('hace 2 horas');
    expect(text).toContain('Miembro desde');
  });

  it('omits the card when the user has not signed in yet', () => {
    const root = setUp(BASE);

    expect(root.textContent).not.toContain('Actividad de la cuenta');
  });

  it('asks to see the access history', () => {
    const root = setUp({ ...BASE, lastAccessAt: new Date().toISOString() });
    let requested = false;
    fixture.componentInstance.historyRequested.subscribe(() => (requested = true));

    const button = Array.from(root.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes('Ver historial de accesos'),
    );
    button?.click();

    expect(requested).toBe(true);
  });

  it('keeps "hace X" current while the card stays open, without a page reload', () => {
    vi.useFakeTimers();
    try {
      const root = setUp({
        ...BASE,
        lastAccessAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      });
      expect(root.textContent).toContain('hace 2 horas');

      vi.advanceTimersByTime(60 * 60 * 1000);
      fixture.detectChanges();

      expect(root.textContent).toContain('hace 3 horas');
    } finally {
      vi.useRealTimers();
    }
  });
});
