import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { DyslexiaModeService } from '../../a11y/dyslexia-mode.service';
import { VisionService } from '../../a11y/vision.service';
import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { AccountPreferencesComponent } from './account-preferences.component';

describe('AccountPreferencesComponent', () => {
  let fixture: ComponentFixture<AccountPreferencesComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-dyslexia');
    document.documentElement.removeAttribute('data-vision');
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

  it('keeps the color blind and dyslexia modes on at the same time', () => {
    const dyslexia = host.querySelector<HTMLInputElement>('.dyslexia-switch input[role="switch"]');
    const colorblind = [...host.querySelectorAll<HTMLInputElement>('generic-switch input')].find(
      input => input !== dyslexia,
    );

    colorblind?.click();
    dyslexia?.click();
    expect(TestBed.inject(VisionService).mode()).toBe('colorblind');
    expect(TestBed.inject(DyslexiaModeService).enabled()).toBe(true);
    expect(document.documentElement.getAttribute('data-vision')).toBe('colorblind');
    expect(document.documentElement.getAttribute('data-dyslexia')).toBe('on');

    dyslexia?.click();
    expect(TestBed.inject(DyslexiaModeService).enabled()).toBe(false);
    expect(TestBed.inject(VisionService).mode()).toBe('colorblind');
  });

  it('tells its menu to close when the palette link is followed', () => {
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    let navigated = false;
    fixture.componentInstance.navigated.subscribe(() => (navigated = true));

    host.querySelector<HTMLAnchorElement>('a.pref-link')?.click();

    expect(navigated).toBe(true);
  });
});
