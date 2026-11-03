import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AccentService } from '@2026-p4-fe/ui';

import { API } from '../config/api.config';
import { OrganizationContextService } from './organization-context.service';

describe('OrganizationContextService', () => {
  let context: OrganizationContextService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('generic-ui-accent');
    document.documentElement.removeAttribute('style');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    context = TestBed.inject(OrganizationContextService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('generic-ui-accent');
    document.documentElement.removeAttribute('style');
    TestBed.resetTestingModule();
  });

  it('cancels an older public lookup when the requested organization changes', async () => {
    const first = context.load('tup').subscribe({ error: () => undefined });
    TestBed.flushEffects();
    const firstRequest = http.expectOne(API.publicOrganization('tup'));
    context.load('facultad-demo').subscribe();
    TestBed.flushEffects();
    expect(firstRequest.cancelled).toBe(true);

    http.expectOne(API.publicOrganization('facultad-demo')).flush({
      slug: 'facultad-demo',
      name: 'Facultad Demo',
      logoUrl: null,
      primaryColor: '#7c3aed',
      accessMethods: ['PASSWORD'],
      selfRegistration: false,
    });
    TestBed.flushEffects();
    await vi.waitFor(() => expect(context.slug()).toBe('facultad-demo'));
    expect(TestBed.inject(AccentService).active()).toBe('#7c3aed');
    first.unsubscribe();
  });

  it("clears organization branding while retaining the person's saved accent", () => {
    const accent = TestBed.inject(AccentService);
    accent.set('#16a34a');
    context.load('tup').subscribe();
    TestBed.flushEffects();
    http.expectOne(API.publicOrganization('tup')).flush({
      slug: 'tup',
      name: 'TUP',
      logoUrl: null,
      primaryColor: '#0b7285',
      accessMethods: ['PASSWORD'],
      selfRegistration: true,
    });

    context.clear();

    expect(context.slug()).toBeNull();
    expect(accent.accent()).toBe('#16a34a');
    expect(accent.active()).toBe('#16a34a');
  });

  describe('accent priority', () => {
    const loadTup = (): void => {
      context.load('tup').subscribe();
      TestBed.flushEffects();
      http.expectOne(API.publicOrganization('tup')).flush({
        slug: 'tup',
        name: 'TUP',
        logoUrl: null,
        primaryColor: '#0b7285',
        accessMethods: ['PASSWORD'],
        selfRegistration: true,
      });
      TestBed.flushEffects();
    };

    it('shows the organization colour when there is no personal accent', () => {
      const accent = TestBed.inject(AccentService);
      loadTup();

      expect(accent.accent()).toBeNull();
      expect(accent.active()).toBe('#0b7285');
    });

    it('keeps the personal accent over the organization colour', () => {
      const accent = TestBed.inject(AccentService);
      accent.set('#16a34a');
      loadTup();

      expect(accent.active()).toBe('#16a34a');
    });

    it('goes back to the organization colour after resetting the personal accent', () => {
      const accent = TestBed.inject(AccentService);
      accent.set('#16a34a');
      loadTup();

      accent.reset();
      TestBed.flushEffects();

      expect(accent.accent()).toBeNull();
      expect(accent.active()).toBe('#0b7285');
    });
  });
});
