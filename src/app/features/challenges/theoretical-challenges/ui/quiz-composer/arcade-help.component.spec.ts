import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ARCADE_PREVIEW_IMAGE, ArcadeHelpComponent } from './arcade-help.component';

describe('ArcadeHelpComponent', () => {
  let fixture: ComponentFixture<ArcadeHelpComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ArcadeHelpComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ArcadeHelpComponent);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
    fixture.detectChanges();
  });

  afterEach(() => {
    element.remove();
  });

  const trigger = (): HTMLButtonElement =>
    element.querySelector<HTMLButtonElement>('.help-trigger button')!;

  const panel = (): HTMLElement | null => element.querySelector('.help-panel');

  it('shows only a small "?" until asked, named for screen readers', () => {
    expect(panel()).toBeNull();
    expect(trigger().textContent?.trim()).toBe('?');
    expect(element.querySelector('.help-trigger')?.getAttribute('aria-expanded')).toBe('false');
    expect(element.textContent).not.toContain('Modo arcade');
  });

  it('explains the arcade mode with a capture of how the student sees it', () => {
    trigger().click();
    fixture.detectChanges();

    expect(element.querySelector('.help-trigger')?.getAttribute('aria-expanded')).toBe('true');
    expect(panel()?.textContent).toContain('Modo arcade');
    expect(panel()?.textContent).toContain('cada pregunta aparece como un personaje');
    const image = panel()?.querySelector('img');
    expect(image?.getAttribute('src')).toBe(ARCADE_PREVIEW_IMAGE);
    expect(image?.getAttribute('alt')).toContain('Captura del modo arcade');
  });

  it('closes with the same button', () => {
    trigger().click();
    fixture.detectChanges();
    trigger().click();
    fixture.detectChanges();

    expect(panel()).toBeNull();
  });

  it('closes with a click outside, but not with one inside', () => {
    trigger().click();
    fixture.detectChanges();

    panel()?.click();
    fixture.detectChanges();
    expect(panel()).not.toBeNull();

    document.body.click();
    fixture.detectChanges();
    expect(panel()).toBeNull();
  });

  it('closes with Escape and gives the focus back to the button', () => {
    trigger().click();
    fixture.detectChanges();

    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });
});
