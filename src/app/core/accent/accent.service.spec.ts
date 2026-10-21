import { TestBed } from '@angular/core/testing';
import { AppearanceService } from '@2026-p4-fe/ui';

import { VisionService } from '../a11y/vision.service';
import { AccentService } from './accent.service';

describe('AccentService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('style');
    root.removeAttribute('data-vision');
    TestBed.configureTestingModule({});
  });

  it('applies and persists an accent, and clears it on reset', () => {
    const service = TestBed.inject(AccentService);
    service.set('#10B981');
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#10b981');
    expect(root.style.getPropertyValue('--on-accent-primary')).toBeTruthy();
    expect(localStorage.getItem('generic-ui-accent')).toBe('#10b981');

    service.reset();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('');
    expect(localStorage.getItem('generic-ui-accent')).toBeNull();
    expect(service.accent()).toBeNull();
  });

  it('previews without saving', () => {
    const service = TestBed.inject(AccentService);
    service.preview('#ef4444');
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#ef4444');
    expect(service.accent()).toBeNull();
    expect(localStorage.getItem('generic-ui-accent')).toBeNull();
    service.discardPreview();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('');
  });

  it('restores the saved accent when a preview is discarded', () => {
    const service = TestBed.inject(AccentService);
    service.set('#10b981');
    service.preview('#ef4444');
    service.discardPreview();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#10b981');
    expect(service.active()).toBe('#10b981');
  });

  it('reads the saved accent on creation and tolerates a corrupt value', () => {
    localStorage.setItem('generic-ui-accent', '#8b5cf6');
    expect(TestBed.inject(AccentService).accent()).toBe('#8b5cf6');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    localStorage.setItem('generic-ui-accent', 'garbage');
    expect(TestBed.inject(AccentService).accent()).toBeNull();
  });

  it('tints the rail with the accent', () => {
    TestBed.inject(AccentService).set('#10b981');
    expect(root.style.getPropertyValue('--sidebar-bg')).toContain('#10b981');
    expect(root.style.getPropertyValue('--sidebar-active')).toBe('#10b981');
  });

  it('ignores invalid colours', () => {
    const service = TestBed.inject(AccentService);
    service.set('nope');
    expect(service.accent()).toBeNull();
  });

  it('keeps the accent when switching between arcade and sober', () => {
    const service = TestBed.inject(AccentService);
    const appearance = TestBed.inject(AppearanceService);
    service.set('#10b981');

    appearance.set('sober');
    TestBed.tick();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#10b981');

    appearance.set('arcade');
    TestBed.tick();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#10b981');
  });

  it('drops the accent in color blind mode and puts it back when the mode is off', () => {
    const service = TestBed.inject(AccentService);
    const vision = TestBed.inject(VisionService);
    service.set('#10b981');
    TestBed.tick();

    vision.set('colorblind');
    TestBed.tick();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('');
    expect(root.style.getPropertyValue('--sidebar-bg')).toBe('');
    expect(service.accent()).toBe('#10b981');
    expect(localStorage.getItem('generic-ui-accent')).toBe('#10b981');

    service.preview('#ef4444');
    expect(root.style.getPropertyValue('--accent-primary')).toBe('');

    vision.set('default');
    TestBed.tick();
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#ef4444');
  });
});
