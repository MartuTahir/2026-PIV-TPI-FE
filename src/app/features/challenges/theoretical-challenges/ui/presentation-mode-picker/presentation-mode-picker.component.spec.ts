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
    // The scene comes from the roadmap world: there is nothing to choose for it here.
    expect(host.querySelectorAll('input[type="radio"]').length).toBe(2);
    expect(host.querySelector('select')).toBeNull();
  });

  it('goes back to the classic mode from the arcade', () => {
    const host = render();
    radio(host, 'ARCADE').click();

    radio(host, 'CLASSIC').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('CLASSIC');
    expect(radio(host, 'ARCADE').checked).toBe(false);
  });

  describe('a quiz saved as classic never becomes arcade', () => {
    const renderSaved = (saved: 'CLASSIC' | 'ARCADE' | null): HTMLElement => {
      fixture = TestBed.createComponent(PresentationModePickerComponent);
      fixture.componentRef.setInput('savedMode', saved);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('disables the arcade card and ignores a choice of it', () => {
      const host = renderSaved('CLASSIC');

      expect(radio(host, 'ARCADE').disabled).toBe(true);
      expect(radio(host, 'CLASSIC').disabled).toBe(false);
      fixture.componentInstance.choose(fixture.componentInstance.options[1]);
      expect(fixture.componentInstance.value()).toBe('CLASSIC');
    });

    it('lets an arcade quiz go to the classic mode and back', () => {
      const host = renderSaved('ARCADE');

      expect(radio(host, 'ARCADE').disabled).toBe(false);
      radio(host, 'CLASSIC').click();
      fixture.detectChanges();
      expect(fixture.componentInstance.value()).toBe('CLASSIC');
      radio(host, 'ARCADE').click();
      fixture.detectChanges();
      expect(fixture.componentInstance.value()).toBe('ARCADE');
    });

    it('offers both modes for a new quiz', () => {
      const host = renderSaved(null);

      expect(radio(host, 'ARCADE').disabled).toBe(false);
      expect(radio(host, 'CLASSIC').disabled).toBe(false);
    });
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
