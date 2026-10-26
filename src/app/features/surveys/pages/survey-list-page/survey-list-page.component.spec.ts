import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyListPageComponent } from './survey-list-page.component';

describe('SurveyListPageComponent', () => {
  function setUp(): { root: HTMLElement; reload: ReturnType<typeof vi.fn> } {
    const reload = vi.fn();
    const items = {
      isLoading: signal(false),
      error: signal<unknown>(new Error('network')),
      value: signal<unknown[] | undefined>(undefined),
      reload,
    };
    TestBed.configureTestingModule({
      imports: [SurveyListPageComponent],
      providers: [provideSpanishI18n(), { provide: SurveysService, useValue: { items } }],
    });
    const fixture = TestBed.createComponent(SurveyListPageComponent);
    fixture.detectChanges();
    return { root: fixture.nativeElement as HTMLElement, reload };
  }

  it('shows a load error as a danger callout with the retry in its action slot', () => {
    const { root, reload } = setUp();

    const callout = root.querySelector('generic-callout');
    expect(callout?.querySelector('.tone-danger')).not.toBeNull();
    const retry = callout?.querySelector<HTMLButtonElement>('generic-button[action] button');
    retry?.click();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('shows the survey title and never its raw id', () => {
    const items = {
      isLoading: signal(false),
      error: signal<unknown>(undefined),
      value: signal<unknown[]>([
        { id: '3f2b8c1e-aaaa-bbbb-cccc-111122223333', title: 'Encuesta de cierre' },
      ]),
      reload: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [SurveyListPageComponent],
      providers: [provideSpanishI18n(), { provide: SurveysService, useValue: { items } }],
    });
    const fixture = TestBed.createComponent(SurveyListPageComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Encuesta de cierre');
    expect(text).not.toContain('3f2b8c1e');
  });
});
