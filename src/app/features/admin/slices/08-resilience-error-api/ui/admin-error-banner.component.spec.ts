// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed, getTestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

const testBed = getTestBed();
if (!testBed.platform) {
  testBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
}

import { AdminErrorNotificationService } from '../data-access/admin-error-notification.service';
import { ErrorApi } from '../data-access/error-api.model';
import { AdminErrorBannerComponent } from './admin-error-banner.component';

const testBadRequest: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 400,
  error: 'Bad Request',
  message: 'Invalid parameter value',
};

describe('AdminErrorBannerComponent', () => {
  let fixture: ComponentFixture<AdminErrorBannerComponent>;
  let component: AdminErrorBannerComponent;
  let notificationService: AdminErrorNotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminErrorBannerComponent],
      providers: [provideZonelessChangeDetection(), AdminErrorNotificationService],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminErrorBannerComponent);
    component = fixture.componentInstance;
    notificationService = TestBed.inject(AdminErrorNotificationService);
    notificationService.clear();
    fixture.detectChanges();
  });

  it('renders no callouts when there are no active notifications', () => {
    const rootElement = fixture.nativeElement as HTMLElement;
    const banner = rootElement.querySelector('.admin-error-banner');
    expect(banner).toBeTruthy();
    const callouts = rootElement.querySelectorAll('generic-callout');
    expect(callouts.length).toBe(0);
  });

  it('maps notification types to the correct GenericCallout tones', () => {
    expect(component.resolveTone('error')).toBe('red');
    expect(component.resolveTone('warning')).toBe('gold');
    expect(component.resolveTone('success')).toBe('green');
    expect(component.resolveTone('info')).toBe('neutral');
  });

  it('renders an active error notification and allows dismissing it', () => {
    const rootElement = fixture.nativeElement as HTMLElement;
    notificationService.showError(testBadRequest);
    fixture.detectChanges();

    const callouts = rootElement.querySelectorAll('generic-callout');
    expect(callouts.length).toBe(1);

    const message = rootElement.querySelector('.banner-message');
    expect(message?.textContent).toContain(testBadRequest.message);

    const dismissBtn: HTMLButtonElement | null = rootElement.querySelector('.banner-dismiss');
    expect(dismissBtn).toBeTruthy();

    dismissBtn?.click();
    fixture.detectChanges();

    expect(notificationService.notifications().length).toBe(0);
    const updatedCallouts = rootElement.querySelectorAll('generic-callout');
    expect(updatedCallouts.length).toBe(0);
  });

  it('renders multiple notifications of various types in order', () => {
    const rootElement = fixture.nativeElement as HTMLElement;
    notificationService.showError('First error occurred');
    notificationService.showWarning('Warning message');
    notificationService.showSuccess('Operation was successful');
    fixture.detectChanges();

    const callouts = rootElement.querySelectorAll('generic-callout');
    expect(callouts.length).toBe(3);

    const messages = rootElement.querySelectorAll('.banner-message');
    expect(messages[0]?.textContent).toContain('First error occurred');
    expect(messages[1]?.textContent).toContain('Warning message');
    expect(messages[2]?.textContent).toContain('Operation was successful');
  });
});
