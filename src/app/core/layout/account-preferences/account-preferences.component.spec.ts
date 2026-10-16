import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { AccountPreferencesComponent } from './account-preferences.component';

describe('AccountPreferencesComponent', () => {
  let fixture: ComponentFixture<AccountPreferencesComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountPreferencesComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountPreferencesComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('offers the appearance switch, the language and the palette link', () => {
    expect(host.querySelector('generic-segmented')).not.toBeNull();
    expect(host.querySelector('app-language-switcher')).not.toBeNull();
    expect(host.querySelector('a.pref-link')?.getAttribute('href')).toBe('/profile?tab=appearance');
  });

  it('tells its menu to close when the palette link is followed', () => {
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    let navigated = false;
    fixture.componentInstance.navigated.subscribe(() => (navigated = true));

    host.querySelector<HTMLAnchorElement>('a.pref-link')?.click();

    expect(navigated).toBe(true);
  });
});
