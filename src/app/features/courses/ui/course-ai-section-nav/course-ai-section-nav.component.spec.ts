import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiSettingsComponent } from '../course-ai-settings/course-ai-settings.component';
import { CourseAiSectionNavComponent } from './course-ai-section-nav.component';

@Component({ selector: 'app-course-ai-settings', template: '' })
class SettingsStub {}

describe('CourseAiSectionNavComponent', () => {
  it('links the sections in order and shows all sections when AI is disabled or enabled', () => {
    const cohort = signal({ aiEnabled: false });
    TestBed.configureTestingModule({
      imports: [CourseAiSectionNavComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortContextFacade, useValue: { cohort } },
      ],
    }).overrideComponent(CourseAiSectionNavComponent, {
      remove: { imports: [CourseAiSettingsComponent] },
      add: { imports: [SettingsStub] },
    });
    const fixture = TestBed.createComponent(CourseAiSectionNavComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('active', 'rubric');
    fixture.detectChanges();
    const links = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];
    const labels = [
      'Proveedores LLM',
      'Modelos LLM',
      'Calibraci\u00f3n',
      'R\u00fabrica',
      'Golden Set',
      'Cr\u00e9ditos',
      'Consumo',
    ];
    expect(links().map(link => link.textContent?.trim())).toEqual(labels);
    expect(links()[3].getAttribute('href')).toBe(
      '/courses/cohort-1/ai-consumption/calibration?tab=rubric',
    );
    expect(links()[3].getAttribute('aria-current')).toBe('page');
    expect(links()[1].getAttribute('href')).toBe('/courses/cohort-1/ai-consumption/models');
    cohort.set({ aiEnabled: true });
    fixture.detectChanges();
    expect(links().map(link => link.textContent?.trim())).toEqual(labels);
  });
});
