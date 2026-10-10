import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { ConnectionStatusBannerComponent } from './connection-status-banner.component';

describe('ConnectionStatusBannerComponent', () => {
  let fixture: ComponentFixture<ConnectionStatusBannerComponent>;

  function create(status: 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED', attempt = 0): void {
    fixture = TestBed.createComponent(ConnectionStatusBannerComponent);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('attempt', attempt);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── Static states ───────────────────────────────────────────────────────────

  it('renders nothing when CONNECTED (no prior failure)', () => {
    create('CONNECTED');
    expect(elementOf(fixture).querySelector('.banner')).toBeNull();
  });

  it('shows banner with role="status" live region when CONNECTING', () => {
    create('CONNECTING');
    // role/aria-live are on .live-region (always in DOM); .banner is the child
    const liveRegion = elementOf(fixture).querySelector('.live-region');
    expect(liveRegion?.getAttribute('role')).toBe('status');
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');
    expect(elementOf(fixture).querySelector('.banner')).not.toBeNull();
  });

  it('shows banner with role="status" live region when DISCONNECTED', () => {
    create('DISCONNECTED');
    const liveRegion = elementOf(fixture).querySelector('.live-region');
    expect(liveRegion?.getAttribute('role')).toBe('status');
    expect(elementOf(fixture).querySelector('.banner')).not.toBeNull();
  });

  it('shows "Reconectando…" text when CONNECTING', () => {
    create('CONNECTING');
    expect(textOf(fixture)).toContain('Reconectando');
  });

  it('shows "Sin conexión" text when DISCONNECTED', () => {
    create('DISCONNECTED');
    expect(textOf(fixture)).toContain('Sin conexión');
  });

  it('shows attempt number when attempt > 1', () => {
    create('CONNECTING', 3);
    expect(textOf(fixture)).toContain('3');
  });

  it('does not show attempt number when attempt <= 1', () => {
    create('CONNECTING', 1);
    expect(elementOf(fixture).querySelector('.banner__attempt')).toBeNull();
  });

  it('applies reconnecting class when CONNECTING', () => {
    create('CONNECTING');
    const banner = elementOf(fixture).querySelector('.banner');
    expect(banner?.classList.contains('banner--reconnecting')).toBe(true);
  });

  it('applies disconnected class when DISCONNECTED', () => {
    create('DISCONNECTED');
    const banner = elementOf(fixture).querySelector('.banner');
    expect(banner?.classList.contains('banner--disconnected')).toBe(true);
  });

  // ── live region is always present ───────────────────────────────────────────

  it('always renders the live-region div so screen readers stay subscribed', () => {
    create('CONNECTED');
    expect(elementOf(fixture).querySelector('.live-region')).not.toBeNull();
  });

  // ── "Reconectado ✓" transient success announcement ──────────────────────────

  it('shows "Reconectado" briefly after CONNECTING → CONNECTED transition', () => {
    vi.useFakeTimers();

    create('CONNECTING');
    fixture.componentRef.setInput('status', 'CONNECTED');
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Reconectado');
    expect(elementOf(fixture).querySelector('.banner--reconnected')).not.toBeNull();

    vi.useRealTimers();
  });

  it('"Reconectado" disappears after the 2500 ms timer expires', () => {
    vi.useFakeTimers();

    create('CONNECTING');
    fixture.componentRef.setInput('status', 'CONNECTED');
    fixture.detectChanges();

    vi.advanceTimersByTime(2500);
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('.banner--reconnected')).toBeNull();

    vi.useRealTimers();
  });

  it('"Reconectado" is cancelled immediately when the connection drops again', () => {
    vi.useFakeTimers();

    create('CONNECTING');
    fixture.componentRef.setInput('status', 'CONNECTED');
    fixture.detectChanges();

    // Connection drops again before the 2.5 s timer fires
    fixture.componentRef.setInput('status', 'DISCONNECTED');
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('.banner--reconnected')).toBeNull();
    expect(elementOf(fixture).querySelector('.banner--disconnected')).not.toBeNull();

    vi.useRealTimers();
  });

  it('does NOT show "Reconectado" on the initial CONNECTED state (no prior failure)', () => {
    vi.useFakeTimers();

    // Start directly in CONNECTED without going through a failure state
    create('CONNECTED');

    expect(elementOf(fixture).querySelector('.banner--reconnected')).toBeNull();

    vi.useRealTimers();
  });
});
