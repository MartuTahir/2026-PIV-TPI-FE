import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseAiSettingsComponent } from '../../../courses/pages/course-ai-settings/course-ai-settings.component';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
} from '../../data-access/course-calibration-api';
import { AuthoringStartModalComponent } from '../../ui/authoring-start-modal/authoring-start-modal.component';
import { CalibrationHubPageComponent } from './calibration-hub-page.component';

@Component({ selector: 'app-course-ai-settings', template: '' })
class SettingsStub {}

const resource = <T>(value: T | undefined, error?: unknown) => ({
  value: signal(value),
  error: signal(error),
  isLoading: signal(false),
  reload: vi.fn(),
});

describe('CalibrationHubPageComponent', () => {
  let fixture: ComponentFixture<CalibrationHubPageComponent>;
  let canWrite: ReturnType<typeof signal<boolean>>;
  let active: ReturnType<typeof resource>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const create = (activeValue: unknown, activeError?: unknown, permitted = true): void => {
    canWrite = signal(true);
    active = resource(activeValue, activeError);
    TestBed.configureTestingModule({
      imports: [CalibrationHubPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1', aiEnabled: true }), canWrite },
        },
        { provide: PermissionsService, useValue: { can: () => permitted } },
        { provide: CourseCalibrationRunsService, useValue: { activeResource: () => active } },
        {
          provide: ChallengeCalibrationService,
          useValue: { runResource: () => resource({ id: 'r1', rubric_version_id: 'p1' }) },
        },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: () =>
              resource({
                items: [
                  { id: 'p1', name: 'Entrega TP1', version: 2, state: 'PUBLISHED', dimensions: [] },
                ],
              }),
          },
        },
      ],
    }).overrideComponent(CalibrationHubPageComponent, {
      remove: { imports: [CourseAiSettingsComponent] },
      add: { imports: [SettingsStub] },
    });
    fixture = TestBed.createComponent(CalibrationHubPageComponent);
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('shows the active calibration in green with its rubric', () => {
    create({ course_id: 'c1', calibration_run_id: 'r1', activated_at: '' });
    expect(host().querySelector('h2')?.textContent).toContain('Calibración');
    expect(host().querySelector('generic-badge')?.textContent).toContain('Activa');
    expect(host().querySelector('.current')?.textContent).toContain('Entrega TP1 · v2');
  });

  it('says in red that there is no calibration when the server answers 404', () => {
    create(undefined, new HttpErrorResponse({ status: 404 }));
    expect(host().querySelector('generic-badge')?.textContent).toContain('Inactiva');
    expect(host().querySelector('.none')?.textContent).toContain('No existe calibración');
  });

  it('offers the four ways in, with "Armar a mano" not available yet', () => {
    create(undefined, new HttpErrorResponse({ status: 404 }));
    const titles = [...host().querySelectorAll('.option-title')].map(item =>
      item.textContent?.trim(),
    );
    expect(titles).toEqual([
      'Armar a mano',
      'Con IA de la plataforma',
      'Con IA externa',
      'Lanzar calibración',
    ]);
    const actions = [...host().querySelectorAll<HTMLButtonElement>('.option-action')];
    expect(actions.map(action => action.disabled)).toEqual([true, false, false, false]);
    expect(host().querySelectorAll('.option')[0].textContent).toContain('Todavía no disponible.');
    expect(host().textContent).not.toMatch(/golden set|preset/i);
  });

  it('asks where to start and then opens the creation flow of that mode', () => {
    create(undefined, new HttpErrorResponse({ status: 404 }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    host().querySelectorAll<HTMLButtonElement>('.option-action')[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.startOpen()).toBe(true);
    expect(fixture.componentInstance.startMode()).toBe('external');
    (
      fixture.debugElement.query(
        item => item.componentInstance instanceof AuthoringStartModalComponent,
      ).componentInstance as AuthoringStartModalComponent
    ).started.emit({ source: 'blank', baseId: null });
    expect(navigate).toHaveBeenCalledWith(
      ['/courses', 'c1', 'ai-consumption', 'calibration', 'create'],
      { queryParams: { mode: 'external', from: undefined } },
    );
  });

  it('keeps the authoring cards off, with the reason, for a read-only teacher', () => {
    create(undefined, new HttpErrorResponse({ status: 404 }), false);
    const actions = [...host().querySelectorAll<HTMLButtonElement>('.option-action')];
    expect(actions.map(action => action.disabled)).toEqual([true, true, true, false]);
    expect(host().querySelectorAll('.option')[1].textContent).toContain(
      'Necesitás permiso de escritura en el curso.',
    );
  });

  it('remembers the list or cards view', () => {
    create(undefined, new HttpErrorResponse({ status: 404 }));
    fixture.componentInstance.setView('list');
    fixture.detectChanges();
    expect(host().querySelector('.options-list')).not.toBeNull();
    expect(localStorage.getItem('tpi.view.courseCalibration.hub')).toBe('list');
  });
});
