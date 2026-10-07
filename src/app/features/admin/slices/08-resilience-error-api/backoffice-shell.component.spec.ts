import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { BackofficeShellComponent } from './backoffice-shell.component';
import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { createErrorApiFixture } from './data-access/error-api.fixtures';

describe('BackofficeShellComponent', () => {
  let fixture: ComponentFixture<BackofficeShellComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BackofficeShellComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(BackofficeShellComponent);
  });

  it('places the notification center above the routed Backoffice screen', () => {
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const center = host.querySelector('app-admin-notification-center');
    const outlet = host.querySelector('router-outlet');

    expect(center).not.toBeNull();
    expect(outlet).not.toBeNull();
    expect(center?.compareDocumentPosition(outlet as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the message of an ErrorApi notification published by the interceptor', () => {
    const notificationService = TestBed.inject(AdminErrorNotificationService);
    notificationService.showError(createErrorApiFixture(409, 'El modelo no está aprobado'));

    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El modelo no está aprobado');
  });

  it('lists the Backoffice sections as tabs and navigates when one is picked', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();

    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'),
    );
    const audit = tabs.find(tab => tab.textContent?.includes('Auditoría'));
    audit?.click();

    expect(tabs.length).toBeGreaterThan(1);
    expect(navigate).toHaveBeenCalledWith('/admin/audit');
  });
});
