import { TestBed } from '@angular/core/testing';

import { VisionService } from './vision.service';

describe('VisionService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('data-vision');
    TestBed.configureTestingModule({});
  });

  it('starts in the default mode without touching <html>', () => {
    const service = TestBed.inject(VisionService);
    expect(service.mode()).toBe('default');
    expect(root.hasAttribute('data-vision')).toBe(false);
  });

  it('applies and persists the colorblind mode, and clears it when turned off', () => {
    const service = TestBed.inject(VisionService);
    service.set('colorblind');
    expect(root.getAttribute('data-vision')).toBe('colorblind');
    expect(localStorage.getItem('tpi-vision')).toBe('colorblind');

    service.set('default');
    expect(root.hasAttribute('data-vision')).toBe(false);
    expect(localStorage.getItem('tpi-vision')).toBeNull();
  });

  it('lifts the safe palette from <html> for a branded screen and puts it back afterwards', () => {
    const service = TestBed.inject(VisionService);
    service.set('colorblind');
    expect(service.safePalette()).toBe(true);

    service.setBrandOverride(true);
    expect(service.safePalette()).toBe(false);
    expect(root.hasAttribute('data-vision')).toBe(false);
    // The person's choice is kept: only the palette on screen changes.
    expect(service.mode()).toBe('colorblind');
    expect(localStorage.getItem('tpi-vision')).toBe('colorblind');

    service.setBrandOverride(false);
    expect(service.safePalette()).toBe(true);
    expect(root.getAttribute('data-vision')).toBe('colorblind');
  });

  it('does nothing about the override when the safe palette was never chosen', () => {
    const service = TestBed.inject(VisionService);

    service.setBrandOverride(true);
    expect(root.hasAttribute('data-vision')).toBe(false);
    expect(service.safePalette()).toBe(false);

    service.setBrandOverride(false);
    expect(root.hasAttribute('data-vision')).toBe(false);
  });

  it('does not bring the safe palette back while the override holds and the mode is set again', () => {
    const service = TestBed.inject(VisionService);
    service.setBrandOverride(true);

    service.set('colorblind');

    expect(root.hasAttribute('data-vision')).toBe(false);
    service.setBrandOverride(false);
    expect(root.getAttribute('data-vision')).toBe('colorblind');
  });

  it('restores the saved mode on creation and ignores unknown values', () => {
    localStorage.setItem('tpi-vision', 'colorblind');
    expect(TestBed.inject(VisionService).mode()).toBe('colorblind');
    expect(root.getAttribute('data-vision')).toBe('colorblind');

    TestBed.resetTestingModule();
    root.removeAttribute('data-vision');
    TestBed.configureTestingModule({});
    localStorage.setItem('tpi-vision', 'garbage');
    expect(TestBed.inject(VisionService).mode()).toBe('default');
    expect(root.hasAttribute('data-vision')).toBe(false);
  });
});
