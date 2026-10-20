import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CommunityAccessDeniedPageComponent } from './community-access-denied-page.component';

describe('CommunityAccessDeniedPageComponent', () => {
  let component: CommunityAccessDeniedPageComponent;
  let fixture: ComponentFixture<CommunityAccessDeniedPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommunityAccessDeniedPageComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CommunityAccessDeniedPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders access denied state', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    const emptyState = compiled.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();
  });

  it('provides a link back to courses', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const actionButton = compiled.querySelector('a[genericbutton]');
    expect(actionButton).toBeTruthy();
    expect(actionButton?.getAttribute('href')).toBe('/courses');
  });
});
