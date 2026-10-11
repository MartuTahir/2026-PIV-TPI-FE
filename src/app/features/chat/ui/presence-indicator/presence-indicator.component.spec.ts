import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { PresenceParticipant } from '../../data-access/chat-connection.models';
import { PresenceIndicatorComponent } from './presence-indicator.component';

const p = (userId: string): PresenceParticipant => ({ userId, displayName: userId });

describe('PresenceIndicatorComponent', () => {
  let fixture: ComponentFixture<PresenceIndicatorComponent>;

  function create(
    opts: {
      status?: 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED';
      participants?: PresenceParticipant[];
      available?: boolean;
      maxVisible?: number;
    } = {},
  ): void {
    fixture = TestBed.createComponent(PresenceIndicatorComponent);
    fixture.componentRef.setInput('status', opts.status ?? 'CONNECTED');
    fixture.componentRef.setInput('participants', opts.participants ?? []);
    fixture.componentRef.setInput('available', opts.available ?? true);
    if (opts.maxVisible !== undefined) {
      fixture.componentRef.setInput('maxVisible', opts.maxVisible);
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  // ── Connection dot ──────────────────────────────────────────────────────────

  it('renders the connection dot', () => {
    create();
    expect(elementOf(fixture).querySelector('.presence__dot')).not.toBeNull();
  });

  it('applies connected class to dot when CONNECTED', () => {
    create({ status: 'CONNECTED' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.classList.contains('presence__dot--connected')).toBe(true);
  });

  it('applies connecting class to dot when CONNECTING', () => {
    create({ status: 'CONNECTING' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.classList.contains('presence__dot--connecting')).toBe(true);
  });

  it('applies disconnected class to dot when DISCONNECTED', () => {
    create({ status: 'DISCONNECTED' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.classList.contains('presence__dot--disconnected')).toBe(true);
  });

  it('dot title shows "Conectado" when CONNECTED', () => {
    create({ status: 'CONNECTED' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.getAttribute('title')).toBe('Conectado');
  });

  it('dot title shows "Reconectando…" when CONNECTING', () => {
    create({ status: 'CONNECTING' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.getAttribute('title')).toBe('Reconectando…');
  });

  it('dot title shows "Sin conexión" when DISCONNECTED', () => {
    create({ status: 'DISCONNECTED' });
    const dot = elementOf(fixture).querySelector('.presence__dot');
    expect(dot?.getAttribute('title')).toBe('Sin conexión');
  });

  // ── Participant list visibility ─────────────────────────────────────────────

  it('shows participant avatars when CONNECTED and available', () => {
    create({ participants: [p('alice'), p('bob')], available: true });
    const avatars = elementOf(fixture).querySelectorAll('.presence__avatar');
    expect(avatars.length).toBe(2);
  });

  it('hides participant list when not available (degraded mode)', () => {
    create({ participants: [p('alice')], available: false });
    expect(elementOf(fixture).querySelector('.presence__avatars')).toBeNull();
  });

  it('hides participant list when CONNECTING even if available', () => {
    create({ status: 'CONNECTING', participants: [p('alice')], available: true });
    expect(elementOf(fixture).querySelector('.presence__avatars')).toBeNull();
  });

  it('hides participant list when DISCONNECTED even if available', () => {
    create({ status: 'DISCONNECTED', participants: [p('alice')], available: true });
    expect(elementOf(fixture).querySelector('.presence__avatars')).toBeNull();
  });

  // ── Overflow badge ──────────────────────────────────────────────────────────

  it('shows overflow badge when participants exceed maxVisible', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map(p);
    create({ participants: many, maxVisible: 4 });
    const overflow = elementOf(fixture).querySelector('.presence__overflow');
    expect(overflow).not.toBeNull();
    expect(overflow?.textContent?.trim()).toBe('+2');
  });

  it('does not show overflow badge when participants fit', () => {
    create({ participants: [p('a'), p('b')], maxVisible: 5 });
    expect(elementOf(fixture).querySelector('.presence__overflow')).toBeNull();
  });

  it('overflow badge title lists the hidden participant names', () => {
    const many = ['alice', 'bob', 'carol', 'dave'].map(p);
    create({ participants: many, maxVisible: 2 });
    const overflow = elementOf(fixture).querySelector('.presence__overflow');
    expect(overflow?.getAttribute('title')).toBe('carol, dave');
  });

  // ── aria labels ─────────────────────────────────────────────────────────────

  it('marks the avatar list with aria-live="polite"', () => {
    create({ participants: [p('a')] });
    const list = elementOf(fixture).querySelector('.presence__avatars');
    expect(list?.getAttribute('aria-live')).toBe('polite');
  });

  it('avatar list aria-label lists participant names when no overflow', () => {
    create({ participants: [p('alice'), p('bob')], maxVisible: 5 });
    const list = elementOf(fixture).querySelector('.presence__avatars');
    expect(list?.getAttribute('aria-label')).toBe('alice, bob');
  });

  it('avatar list aria-label includes overflow count when present', () => {
    const many = ['alice', 'bob', 'carol'].map(p);
    create({ participants: many, maxVisible: 2 });
    const list = elementOf(fixture).querySelector('.presence__avatars');
    expect(list?.getAttribute('aria-label')).toBe('alice, bob y 1 más');
  });

  it('avatar list aria-label says "Sin participantes presentes" when empty', () => {
    create({ participants: [], available: true });
    const list = elementOf(fixture).querySelector('.presence__avatars');
    expect(list?.getAttribute('aria-label')).toBe('Sin participantes presentes');
  });

  // ── Empty state ─────────────────────────────────────────────────────────────

  it('shows "Sin participantes" when list is empty and connected', () => {
    create({ participants: [], available: true });
    expect(textOf(fixture)).toContain('Sin participantes');
  });

  // ── initials() ─────────────────────────────────────────────────────────────

  it('extracts correct initials from display name', () => {
    const component = TestBed.createComponent(PresenceIndicatorComponent).componentInstance;
    expect(component.initials('Alice Doe')).toBe('AD');
    expect(component.initials('Bob')).toBe('B');
  });
});
