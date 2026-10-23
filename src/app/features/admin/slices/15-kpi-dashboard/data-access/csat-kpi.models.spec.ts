import { describe, expect, it } from 'vitest';

import { CsatKpi, csatKpiStatus } from './csat-kpi.models';

const AVAILABLE_KPI: CsatKpi = {
  courseId: 'C-101',
  distribution: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 },
  responses: 15,
  abstentions: 1,
  satisfiedPct: 60,
  detractorPct: 20,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

/** What the backend answers when no survey summary reached it: nothing to show, no flag raised. */
const EMPTY_KPI: CsatKpi = {
  courseId: null,
  distribution: {},
  responses: 0,
  abstentions: null,
  satisfiedPct: null,
  detractorPct: null,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

describe('csatKpiStatus', () => {
  it('trusts the status the backend sends', () => {
    expect(csatKpiStatus({ ...EMPTY_KPI, status: 'NO_DATA' })).toBe('NO_DATA');
    expect(csatKpiStatus({ ...AVAILABLE_KPI, status: 'AVAILABLE' })).toBe('AVAILABLE');
    expect(csatKpiStatus({ ...EMPTY_KPI, status: 'INSUFFICIENT_SAMPLE' })).toBe(
      'INSUFFICIENT_SAMPLE',
    );
    expect(csatKpiStatus({ ...EMPTY_KPI, status: 'AVAILABLE_AFTER_COURSE_CLOSE' })).toBe(
      'AVAILABLE_AFTER_COURSE_CLOSE',
    );
  });

  it('prefers the status over the flags when both come', () => {
    expect(csatKpiStatus({ ...EMPTY_KPI, status: 'NO_DATA', insufficientSample: true })).toBe(
      'NO_DATA',
    );
  });

  describe('against a backend that does not send the status yet', () => {
    it('reads the insufficient-sample flag', () => {
      expect(csatKpiStatus({ ...EMPTY_KPI, responses: 3, insufficientSample: true })).toBe(
        'INSUFFICIENT_SAMPLE',
      );
    });

    it('reads the available-after-close flag', () => {
      expect(csatKpiStatus({ ...EMPTY_KPI, responses: 20, availableAfterCourseClose: true })).toBe(
        'AVAILABLE_AFTER_COURSE_CLOSE',
      );
    });

    it('takes a KPI with values and no flag as available', () => {
      expect(csatKpiStatus(AVAILABLE_KPI)).toBe('AVAILABLE');
    });

    it('takes a KPI with no values and no flag as no data, not as a sample of zeros', () => {
      expect(csatKpiStatus(EMPTY_KPI)).toBe('NO_DATA');
    });

    it('does not call it no data while there are answers, even without values or a flag', () => {
      expect(csatKpiStatus({ ...EMPTY_KPI, responses: 7 })).toBe('AVAILABLE');
    });
  });
});
