import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppearanceService } from '@2026-p4-fe/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API } from '../config/api.config';
import { MeResponse, Role } from '../models/auth.model';
import { AuthService } from './auth.service';

const APPEARANCE_KEY = 'generic-ui-appearance';

function meFor(role: Role): MeResponse {
  return {
    id: '1',
    firstNames: 'Ana',
    lastNames: 'Pérez',
    email: 'ana@example.com',
    role,
  } as MeResponse;
}

describe('AuthService role appearance', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-appearance');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  /** Loads the current user the way startup does, which stores it and applies the role default. */
  function loadUser(role: Role): void {
    TestBed.inject(AuthService)
      .restoreSession()
      .subscribe({ error: () => undefined });
    httpMock.expectOne(API.me).flush(meFor(role));
  }

  it('starts staff in the sober appearance without persisting the default', () => {
    loadUser('PROFESSOR');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('sober');
    expect(document.documentElement.getAttribute('data-appearance')).toBe('sober');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBeNull();
  });

  it('starts students in the arcade appearance, even after staff used the app on the same browser', () => {
    loadUser('ADMIN');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);

    loadUser('STUDENT');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('arcade');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBeNull();
  });

  it('keeps an appearance the user picked explicitly', () => {
    localStorage.setItem(APPEARANCE_KEY, 'arcade');
    loadUser('GESTOR');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('arcade');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('arcade');
  });
});
