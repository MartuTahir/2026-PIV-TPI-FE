import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { HistoryPage, HistoryRun } from '../../data-access/calibration.models';
import { CourseCalibrationRunsService, QUIET_WIRE } from '../../data-access/course-calibration-api';
import { GoldenSetRunsPanelComponent } from './golden-set-runs-panel.component';

const run = (id: string, goldenSet: string, extra: Partial<HistoryRun> = {}): HistoryRun => ({
  id,
  state: 'PASSED',
  golden_set_version_id: goldenSet,
  created_at: '2026-10-20T10:00:00Z',
  ...extra,
});

describe('GoldenSetRunsPanelComponent', () => {
  let fixture: ComponentFixture<GoldenSetRunsPanelComponent>;
  let asked: () => unknown;
  let askedOptions: unknown;

  function render(items: HistoryRun[], published = true): HTMLElement {
    TestBed.configureTestingModule({
      imports: [GoldenSetRunsPanelComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            historyResource: vi.fn((query: () => unknown, options?: unknown) => {
              asked = query;
              askedOptions = options;
              return fakeResource<HistoryPage | undefined>({
                items,
                page: 0,
                size: 100,
                total_elements: items.length,
              });
            }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GoldenSetRunsPanelComponent);
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.componentRef.setInput('goldenSetVersionId', 'g1');
    fixture.componentRef.setInput('published', published);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('reads the runs without the global toast: the panel says when they cannot be read', () => {
    render([]);

    expect(askedOptions).toBe(QUIET_WIRE);
  });

  it('lists only the latest runs that used this Golden Set, with their verdict in words', () => {
    render([
      run('a', 'g1', { mae_final: 3, max_individual_error: 8 }),
      run('b', 'g2'),
      run('c', 'g1', { state: 'RUNNING' }),
    ]);
    const panel = fixture.componentInstance;

    expect(asked()).toEqual({ courseId: 'c1', page: 0, size: 100 });
    expect(panel.used().map(item => item.id)).toEqual(['a', 'c']);
    expect(panel.stateText(panel.used()[0])).toBe(
      'courses.calibration.run.state.PASSED · courses.calibration.run.pass',
    );
    expect(panel.stateText(panel.used()[1])).toBe('courses.calibration.run.state.RUNNING');
    expect(panel.link(panel.used()[0])).toEqual([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'runs',
      'a',
    ]);
  });

  it('says when no recent run used it and offers to calibrate with a published version', () => {
    const host = render([run('b', 'g2')]);

    expect(host.textContent).toContain('courses.calibration.goldenSetRuns.none');
    expect(host.textContent).toContain('courses.calibration.goldenSetRuns.calibrate');
  });

  it('does not offer to calibrate with a draft', () => {
    const host = render([], false);

    expect(host.textContent).not.toContain('courses.calibration.goldenSetRuns.calibrate');
  });
});
