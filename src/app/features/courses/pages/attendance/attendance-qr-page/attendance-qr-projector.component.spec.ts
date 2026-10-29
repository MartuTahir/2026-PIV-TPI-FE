import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { GenericQrCode } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../../../core/services/token-store.service';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { AttendanceQrProjectorComponent } from './attendance-qr-projector.component';

describe('AttendanceQrProjectorComponent', () => {
  let fixture: ComponentFixture<AttendanceQrProjectorComponent>;

  function create(routerUrl: string, sessionSlug: string | null): void {
    TestBed.configureTestingModule({
      imports: [AttendanceQrProjectorComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AttendanceService,
          useValue: { qrToken: () => of({ token: 'tok 1', expiresInSeconds: 30 }) },
        },
        { provide: Router, useValue: { url: routerUrl } },
        { provide: TokenStoreService, useValue: { organizationSlug: signal(sessionSlug) } },
      ],
    });
    fixture = TestBed.createComponent(AttendanceQrProjectorComponent);
    fixture.componentRef.setInput('classId', 'class-1');
    fixture.detectChanges();
  }

  function qrValue(): string {
    const qr = fixture.debugElement.query(By.directive(GenericQrCode)).injector.get(GenericQrCode);
    return qr.value();
  }

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('puts the organization of the class in the QR, so a student without session reaches its login', () => {
    create('/o/utn/courses/c1/attendance/class-1/qr', 'utn');

    expect(qrValue()).toBe(`${window.location.origin}/o/utn/attendance/scan#c=class-1&t=tok%201`);
  });

  it('uses the session organization when the page is not under an organization route', () => {
    create('/courses/c1/attendance/class-1/qr', 'fce');

    expect(qrValue()).toContain('/o/fce/attendance/scan#c=class-1');
  });

  it('does not generate an organization-less QR when there is no session slug', () => {
    create('/courses/c1/attendance/class-1/qr', null);

    expect(fixture.debugElement.query(By.directive(GenericQrCode))).toBeNull();
  });

  it('keeps the token in the fragment, out of the path and the query', () => {
    create('/o/utn/x', 'utn');

    const url = new URL(qrValue());
    expect(url.search).toBe('');
    expect(url.pathname).not.toContain('tok');
    expect(url.hash).toContain('t=tok%201');
  });
});
