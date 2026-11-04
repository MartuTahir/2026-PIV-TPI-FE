import { HttpResourceRef } from '@angular/common/http';
import { Provider, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ExportService } from '../../../../../../core/services/export.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { ReportConfig } from '../../../../data-access/reports.models';
import {
  DEFAULT_PERIOD_DAYS,
  defaultPeriodStartIsoDate,
  periodDays,
  todayIsoDate,
} from '../../../../utils/date-range.util';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettings,
  SystemSettingsService,
} from '../../../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../../../core/config/system-settings/system-settings.testing';
import { validateReportConfig } from '../../../15-report-builder/data-access/report-config.validation';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { KpiDashboardPageComponent } from './kpi-dashboard-page.component';

/**
 * Cross-testing of Joaquin's S3-24 (date selector with 30 days by default and a block with a message
 * when the range is under 7 days, aligned with the backend and with the report builder). The page spec
 * checks the default, the 7 day minimum and the messages one case at a time; this one checks what that
 * spec does not: that the KPI page and the report builder give the same verdict on the same boundaries
 * (the backend answers 422 under 7 and over 180 days), that the default period always counts 30 days
 * with both ends included, that the verdict follows the user when the period is corrected, and that
 * the messages follow the language of the page. The selector no longer drives the KPI download (the
 * KPIs have no period, see the page spec), so these cases check the selector itself.
 */

const COURSE_KPI: CsatKpi = {
  courseId: 'C-101',
  distribution: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 },
  responses: 15,
  abstentions: 1,
  satisfiedPct: 60,
  detractorPct: 20,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

const PLATFORM_KPI: CsatKpi = { ...COURSE_KPI, courseId: null, responses: 300 };

/** Last day of every period of the boundary table: today for the report builder. */
const LAST_DAY = '2026-10-18';

/** Day that is `days - 1` before `lastDay`, so the period has `days` days with both ends included. */
function firstDayOf(days: number, lastDay: string = LAST_DAY): string {
  const [year, month, day] = lastDay.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - (days - 1))).toISOString().slice(0, 10);
}

describe('KpiDashboardPageComponent · S3-24 period (cross-testing Joaquin)', () => {
  let fixture: ComponentFixture<KpiDashboardPageComponent>;
  let component: KpiDashboardPageComponent;
  let settingsSignal: WritableSignal<SystemSettings>;

  async function setup(i18n: Provider): Promise<void> {
    const systemSettingsStub = createSystemSettingsStub();
    settingsSignal = systemSettingsStub.settings;
    await TestBed.configureTestingModule({
      imports: [KpiDashboardPageComponent],
      providers: [
        i18n,
        {
          provide: SystemSettingsService,
          useValue: systemSettingsStub,
        },
        {
          provide: KpiDashboardService,
          useValue: {
            kpi: signal<CsatKpi | null>(PLATFORM_KPI),
            courseKpis: signal<CsatKpi[]>([COURSE_KPI]),
            platformKpis: {
              value: signal([PLATFORM_KPI, COURSE_KPI]),
              isLoading: signal(false),
              error: signal<unknown>(undefined),
              reload: vi.fn(),
            } as unknown as HttpResourceRef<CsatKpi[] | undefined>,
            downloadKpisExport: vi.fn(),
          },
        },
        { provide: ExportService, useValue: { saveBlob: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: AdminCourseCatalogService,
          useValue: {
            names: signal(new Map([['C-101', 'Programación IV']])),
            entries: signal([]),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    })
      .overrideComponent(KpiDashboardPageComponent, {
        set: {
          providers: [
            {
              provide: CourseLookupService,
              useValue: {
                names: signal(new Map<string, string>()),
                request: vi.fn(),
                label: vi.fn((id: string) =>
                  id === 'C-101' ? 'Programación IV' : 'Curso sin nombre',
                ),
              },
            },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(KpiDashboardPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function pageText(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('the same verdict as the report builder and the backend', () => {
    // The backend (ReportPeriodResolver) answers 422 under 7 days and over 180, both ends included.
    const boundaries: { days: number; blocked: boolean }[] = [
      { days: 1, blocked: true },
      { days: 6, blocked: true },
      { days: 7, blocked: false },
      { days: 30, blocked: false },
      { days: 180, blocked: false },
      { days: 181, blocked: true },
    ];

    function reportBuilderBlocks(days: number): boolean {
      const config: ReportConfig = {
        courseId: null,
        metrics: ['WEEKLY_ACTIVITY'],
        groupBy: [],
        riskLevels: [],
        from: firstDayOf(days),
        to: LAST_DAY,
      };
      const errors = validateReportConfig(config, LAST_DAY);
      return errors.includes('PERIOD_TOO_SHORT') || errors.includes('PERIOD_TOO_LONG');
    }

    it.each(boundaries.filter(({ days }) => days <= 180))(
      'a period of $days days is blocked: $blocked, as the report builder says',
      async ({ days, blocked }) => {
        // GIVEN the KPI page mounted in Spanish
        await setup(provideSpanishI18n());

        // WHEN the user picks a period of that many days, both ends included
        component.fromDate.set(firstDayOf(days));
        component.toDate.set(LAST_DAY);

        // THEN the page counts the days like the backend and blocks like the report builder
        expect(component.periodDays()).toBe(days);
        expect(component.isPeriodInvalid()).toBe(blocked);
        expect(reportBuilderBlocks(days)).toBe(blocked);
      },
    );

    // The KPI page only checks the minimum: 181 days passes here, while the report builder and the
    // backend (422 PERIOD_TOO_LONG) refuse it. The selector is now cosmetic for the KPIs, so this is a
    // consistency finding, not a download that fails.
    it(
      'a period of 181 days is blocked by the KPI page, as the report builder and the backend do ' +
        '(finding: the KPI page has no maximum, see #1061)',
      async () => {
        // GIVEN the KPI page mounted in Spanish
        await setup(provideSpanishI18n());

        // WHEN the user picks 181 days
        component.fromDate.set(firstDayOf(181));
        component.toDate.set(LAST_DAY);

        // THEN it is blocked before asking the backend
        expect(reportBuilderBlocks(181)).toBe(true);
        expect(component.isPeriodInvalid()).toBe(true);
      },
    );
  });

  describe('the default period', () => {
    // Days where a month, a leap February and a year end meet: the count must not slip by one.
    const lastDays = [
      new Date(2026, 2, 1),
      new Date(2026, 9, 18),
      new Date(2026, 11, 31),
      new Date(2027, 0, 1),
      new Date(2028, 2, 1),
      new Date(2028, 1, 29),
    ];

    it.each(lastDays.map(date => ({ label: todayIsoDate(date), date })))(
      'ending on $label it covers exactly the default number of days, both ends included',
      ({ date }) => {
        // GIVEN a day, as the browser's today
        // WHEN the default period that ends on it is built
        const from = defaultPeriodStartIsoDate(date);
        const to = todayIsoDate(date);

        // THEN it has the default number of days, which is 30 as SYS-05 says today
        expect(DEFAULT_PERIOD_DAYS).toBe(30);
        expect(periodDays(from, to)).toBe(DEFAULT_PERIOD_DAYS);
      },
    );

    it('is a valid period on any day of the year, so the page never opens already blocked', async () => {
      // GIVEN each day of a leap year, one after the other, as today
      await setup(provideSpanishI18n());
      for (let offset = 0; offset < 366; offset++) {
        const today = new Date(2028, 0, 1 + offset);

        // WHEN the page takes the default period that ends on it
        component.fromDate.set(defaultPeriodStartIsoDate(today));
        component.toDate.set(todayIsoDate(today));

        // THEN the page counts the default length and does not block the user
        expect(component.periodDays()).toBe(DEFAULT_PERIOD_DAYS);
        expect(component.isPeriodInvalid()).toBe(false);
      }
    });

    it('keeps the period on screen when the user moves between the tabs', async () => {
      // GIVEN a period chosen by the user in General
      await setup(provideSpanishI18n());
      component.fromDate.set('2026-09-01');
      component.toDate.set('2026-09-30');

      // WHEN the user goes to Cursos and back
      component.selectTab('courses');
      fixture.detectChanges();
      component.selectTab('general');
      fixture.detectChanges();

      // THEN the period is the same one, not the default again
      expect(component.fromDate()).toBe('2026-09-01');
      expect(component.toDate()).toBe('2026-09-30');
    });

    it('updates default fromDate and min/max validation live when SYS-05 changes without reload', async () => {
      await setup(provideSpanishI18n());

      settingsSignal.set({
        ...DEFAULT_SYSTEM_SETTINGS,
        reportLimits: { minDays: 10, defaultDays: 14, maxDays: 90 },
      });
      fixture.detectChanges();

      expect(component.fromDate()).toBe(defaultPeriodStartIsoDate(new Date(), 14));
      expect(component.periodDays()).toBe(14);
      expect(component.isPeriodInvalid()).toBe(false);

      component.fromDate.set(firstDayOf(9));
      component.toDate.set(LAST_DAY);
      expect(component.isPeriodInvalid()).toBe(true);
      expect(component.periodError()).toContain('10');

      component.fromDate.set(firstDayOf(91));
      component.toDate.set(LAST_DAY);
      expect(component.isPeriodInvalid()).toBe(true);
      expect(component.periodError()).toContain('90');
    });

    it('preserves both fromDate and toDate when only toDate is edited and SYS-05 defaultDays changes, and re-links after resetDates', async () => {
      await setup(provideSpanishI18n());
      const initialFrom = component.fromDate();

      component.toDate.set('2026-10-15');
      settingsSignal.set({
        ...DEFAULT_SYSTEM_SETTINGS,
        reportLimits: { minDays: 7, defaultDays: 14, maxDays: 180 },
      });
      fixture.detectChanges();

      expect(component.fromDate()).toBe(initialFrom);
      expect(component.toDate()).toBe('2026-10-15');

      component.resetDates();
      expect(component.fromDate()).toBe(defaultPeriodStartIsoDate(new Date(), 14));
      expect(component.toDate()).toBe(todayIsoDate());

      settingsSignal.set({
        ...DEFAULT_SYSTEM_SETTINGS,
        reportLimits: { minDays: 7, defaultDays: 21, maxDays: 180 },
      });
      fixture.detectChanges();

      expect(component.fromDate()).toBe(defaultPeriodStartIsoDate(new Date(), 21));
    });
  });

  describe('correcting the period', () => {
    it('stops blocking the moment the end date moves the period to the minimum', async () => {
      // GIVEN 6 days
      await setup(provideSpanishI18n());
      component.fromDate.set('2026-10-13');
      component.toDate.set('2026-10-18');
      expect(component.isPeriodInvalid()).toBe(true);

      // WHEN the end date moves one day forward
      component.toDate.set('2026-10-19');

      // THEN 7 days are enough
      expect(component.periodDays()).toBe(7);
      expect(component.isPeriodInvalid()).toBe(false);
    });
  });

  describe('the language of the messages', () => {
    // The messages of the period come from constants in Spanish, not from the dictionary: in English the
    // page would explain the problem in Spanish.
    it(
      'in English, the period messages are not the Spanish ones ' +
        '(finding: periodError and the report builder messages are fixed Spanish texts, see #1062)',
      async () => {
        // GIVEN the page in English with a period of 4 days
        await setup(provideEnglishI18n());
        component.fromDate.set('2026-10-15');
        component.toDate.set('2026-10-18');
        fixture.detectChanges();

        // WHEN the page renders
        const text = pageText();

        // THEN the user does not read the Spanish message
        expect(text).not.toContain('El período debe cubrir al menos');
      },
    );

    it('in Spanish, the message of a period that is too short is shown under the end date', async () => {
      // GIVEN the page in Spanish with a period of 4 days
      await setup(provideSpanishI18n());
      component.fromDate.set('2026-10-15');
      component.toDate.set('2026-10-18');

      // WHEN the page renders
      fixture.detectChanges();

      // THEN the message that says how to fix it is on screen
      expect(pageText()).toContain('El período debe cubrir al menos 7 días');
    });
  });
});
