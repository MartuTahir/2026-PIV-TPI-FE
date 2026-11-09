import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { PrivacyElevationService } from './privacy-elevation.service';

describe('PrivacyElevationService', () => {
  it('keeps one expiry per console and forgets it when cleared', () => {
    const service = TestBed.inject(PrivacyElevationService);
    expect(service.expiresAt('admin')).toBeNull();
    service.set('admin', '2026-11-10T12:10:00Z');
    expect(service.expiresAt('admin')).toBe('2026-11-10T12:10:00Z');
    // Unlocking the organization console never unlocks the platform one.
    expect(service.expiresAt('platform')).toBeNull();
    service.clear('admin');
    expect(service.expiresAt('admin')).toBeNull();
  });

  it('never writes the expiry to browser storage', () => {
    const service = TestBed.inject(PrivacyElevationService);
    service.set('platform', '2026-11-10T12:10:00Z');
    expect(JSON.stringify({ ...localStorage })).not.toContain('2026-11-10T12:10');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('2026-11-10T12:10');
  });
});
