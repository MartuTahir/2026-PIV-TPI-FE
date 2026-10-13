import '@angular/compiler';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { DirectoryUser } from '../../data-access/admin-support.models';
import { AdminSupportService } from '../../data-access/admin-support.service';
import { AdminSupportPageComponent } from './admin-support-page.component';

class MockAdminSupportService {
  readonly directoryValue = signal<DirectoryUser[]>([
    { id: 'u-1', firstNames: 'Ana', lastNames: 'Pérez', email: 'ana@utn.edu.ar', role: 'STUDENT' },
    {
      id: 'u-2',
      firstNames: 'Bruno',
      lastNames: 'Gómez',
      email: 'bruno@utn.edu.ar',
      role: 'PROFESSOR',
    },
  ]);

  readonly directory = {
    value: this.directoryValue,
    isLoading: signal(false),
    error: signal(null),
    reload: vi.fn(),
  };

  readonly openSupportConversation = vi.fn(() => of({ id: 'conv-1' }));
}

describe('AdminSupportPageComponent', () => {
  let fixture: ComponentFixture<AdminSupportPageComponent>;
  let service: MockAdminSupportService;
  let router: Router;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    service = new MockAdminSupportService();

    await TestBed.configureTestingModule({
      imports: [AdminSupportPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AdminSupportService, useValue: service },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(AdminSupportPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('filters the directory in the client', () => {
    fixture.componentInstance.search.set('bruno');
    expect(fixture.componentInstance.filteredUsers()).toEqual([
      {
        id: 'u-2',
        firstNames: 'Bruno',
        lastNames: 'Gómez',
        email: 'bruno@utn.edu.ar',
        role: 'PROFESSOR',
      },
    ]);
  });

  it('opens the support conversation and navigates to it', () => {
    fixture.componentInstance.selectUser('u-1');
    fixture.componentInstance.reason.set('verificar incidente');

    fixture.componentInstance.openSupport();

    expect(service.openSupportConversation).toHaveBeenCalledWith(
      {
        id: 'u-1',
        firstNames: 'Ana',
        lastNames: 'Pérez',
        email: 'ana@utn.edu.ar',
        role: 'STUDENT',
      },
      'verificar incidente',
    );
    expect(router.navigate).toHaveBeenCalledWith(['/chat/direct', 'conv-1']);
  });

  it('does not open while there is no reason', () => {
    fixture.componentInstance.selectUser('u-1');
    fixture.componentInstance.openSupport();

    expect(service.openSupportConversation).not.toHaveBeenCalled();
  });
});
