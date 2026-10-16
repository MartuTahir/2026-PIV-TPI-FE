import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AutoGradingPageComponent } from './auto-grading-page.component';

describe('AutoGradingPageComponent', () => {
  let fixture: ComponentFixture<AutoGradingPageComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AutoGradingPageComponent],
      providers: [
        provideFakeI18n({
          'autoGrading.title': 'Corrección automática',
        }),
      ],
    });
    fixture = TestBed.createComponent(AutoGradingPageComponent);
    fixture.detectChanges();
  });

  it('renders the translated title', () => {
    // GenericTitle renders its text inside an element with role="heading" (not a native h1).
    const heading = (fixture.nativeElement as HTMLElement).querySelector(
      'generic-title [role="heading"]',
    );
    expect(heading).not.toBeNull();
    expect(heading?.textContent?.trim()).toBe('Corrección automática');
  });

  it('allows leaving the page immediately (canLeave returns true)', () => {
    expect(fixture.componentInstance.canLeave('/challenges')).toBe(true);
  });
});
