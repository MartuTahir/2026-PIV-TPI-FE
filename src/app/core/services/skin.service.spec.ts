import { TestBed } from '@angular/core/testing';
import { SkinService } from './skin.service';

describe('SkinService', () => {
  const STORAGE_KEY = 'tpi-skin';

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    document.documentElement.removeAttribute('data-skin');
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    document.documentElement.removeAttribute('data-skin');
  });

  it('defaults to sobrio when localStorage is empty', () => {
    const service = TestBed.inject(SkinService);
    TestBed.flushEffects();

    expect(service.skin()).toBe('sobrio');
    expect(document.documentElement.getAttribute('data-skin')).toBe('sobrio');
  });

  it('reads initial value from localStorage if set to gamer', () => {
    localStorage.setItem(STORAGE_KEY, 'gamer');
    const service = TestBed.inject(SkinService);
    TestBed.flushEffects();

    expect(service.skin()).toBe('gamer');
    expect(document.documentElement.getAttribute('data-skin')).toBe('gamer');
  });

  it('toggles between sobrio and gamer', () => {
    const service = TestBed.inject(SkinService);
    TestBed.flushEffects();
    expect(service.skin()).toBe('sobrio');

    service.toggle();
    TestBed.flushEffects();
    expect(service.skin()).toBe('gamer');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('gamer');
    expect(document.documentElement.getAttribute('data-skin')).toBe('gamer');

    service.toggle();
    TestBed.flushEffects();
    expect(service.skin()).toBe('sobrio');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('sobrio');
    expect(document.documentElement.getAttribute('data-skin')).toBe('sobrio');
  });
});
