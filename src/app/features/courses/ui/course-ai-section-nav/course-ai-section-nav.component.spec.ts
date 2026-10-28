import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseAiSectionNavComponent } from './course-ai-section-nav.component';

describe('CourseAiSectionNavComponent', () => {
  it('links Consumption and Credits of the course and marks the section on display', () => {
    TestBed.configureTestingModule({
      imports: [CourseAiSectionNavComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(CourseAiSectionNavComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('active', 'credits');
    fixture.detectChanges();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];
    expect(links.map(link => link.textContent?.trim())).toEqual(['Consumo', 'Créditos']);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/courses/cohort-1/settings/ai-consumption',
      '/courses/cohort-1/settings/ai-consumption/credits',
    ]);
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('courses.');
  });
});
