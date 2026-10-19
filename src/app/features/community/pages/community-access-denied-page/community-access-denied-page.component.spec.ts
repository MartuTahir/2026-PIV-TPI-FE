import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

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

  it('renders generic-empty-state with action link back to courses', () => {
    const root = fixture.nativeElement as HTMLElement;
    const emptyState = root.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();

    const link = root.querySelector('a');
    expect(link).toBeTruthy();
    expect(link?.getAttribute('routerLink') ?? link?.getAttribute('href')).toBe('/courses');
  });

  it('sets focus on the container after view init for screen readers', () => {
    const container = component.container().nativeElement;
    expect(document.activeElement).toBe(container);
  });
});
