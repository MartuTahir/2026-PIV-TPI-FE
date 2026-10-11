import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import { ArcadeWalkwayComponent } from '../arcade-walkway/arcade-walkway.component';

import { PresentationModePickerComponent } from './presentation-mode-picker.component';

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
});

describe('PresentationModePickerComponent', () => {
  let fixture: ComponentFixture<PresentationModePickerComponent>;

  const render = (): HTMLElement => {
    fixture = TestBed.createComponent(PresentationModePickerComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const radio = (host: HTMLElement, value: string): HTMLInputElement =>
    host.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;

  it('starts in the classic mode', () => {
    const host = render();

    expect(fixture.componentInstance.value()).toBe('CLASSIC');
    expect(radio(host, 'CLASSIC').checked).toBe(true);
  });

  it('picks the arcade mode, without choosing a scene (HU74 CA1)', () => {
    const host = render();

    radio(host, 'ARCADE').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('ARCADE');
    expect(radio(host, 'ARCADE').checked).toBe(true);
    expect(host.textContent).toContain('mundo del roadmap');
  });

  it('goes back to the classic mode from the arcade', () => {
    const host = render();
    radio(host, 'ARCADE').click();

    radio(host, 'CLASSIC').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('CLASSIC');
    expect(radio(host, 'ARCADE').checked).toBe(false);
  });

  it('previews each mode once, with the real walkway and no controls (HU74 CA2)', () => {
    const host = render();
    const screens = host.querySelectorAll('.mini-screen');

    expect(screens.length).toBe(2);
    const walkways = host.querySelectorAll('app-arcade-walkway');
    expect(walkways.length).toBe(1);
    walkways.forEach(walkway => expect(walkway.querySelector('.hud')).toBeNull());
    screens.forEach(screen => expect(screen.getAttribute('aria-hidden')).toBe('true'));
  });

  it('draws the arcade preview with the world the challenge is in (HU74)', () => {
    fixture = TestBed.createComponent(PresentationModePickerComponent);
    fixture.componentRef.setInput('world', 'SNOW');
    fixture.detectChanges();

    const walkway = fixture.debugElement.query(By.directive(ArcadeWalkwayComponent))
      .componentInstance as ArcadeWalkwayComponent;
    expect(walkway.world()).toBe('SNOW');
  });
});
