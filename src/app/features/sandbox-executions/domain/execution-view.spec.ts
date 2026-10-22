import { describe, expect, it } from 'vitest';

import { SANDBOX_EXECUTION_STATUSES } from '../../../core/models/sandbox-execution.model';
import {
  MOTOR_WINDOW_MINUTES,
  causeKey,
  durationSeconds,
  isPastMotorWindow,
  statusFamily,
} from './execution-view';

describe('statusFamily', () => {
  it('maps every technical status to a family of the shared status map', () => {
    expect(statusFamily('QUEUED')).toBe('idle');
    expect(statusFamily('RUNNING')).toBe('running');
    expect(statusFamily('COMPLETED')).toBe('done');
    expect(statusFamily('TIMEOUT')).toBe('attention');
    expect(statusFamily('MEMORY_LIMIT')).toBe('attention');
    expect(statusFamily('INTERNAL_ERROR')).toBe('failed');
  });

  it('knows all the statuses of the contract', () => {
    for (const status of SANDBOX_EXECUTION_STATUSES) {
      expect(statusFamily(status)).toBeDefined();
    }
  });
});

describe('durationSeconds', () => {
  it('is the time between the queue and the end, in whole seconds', () => {
    expect(durationSeconds('2026-10-20T10:00:00Z', '2026-10-20T10:02:05.900Z')).toBe(125);
  });

  it('is null while the execution has not ended', () => {
    expect(durationSeconds('2026-10-20T10:00:00Z', null)).toBeNull();
  });

  it('is null when a date cannot be read', () => {
    expect(durationSeconds('nope', '2026-10-20T10:00:00Z')).toBeNull();
    expect(durationSeconds('2026-10-20T10:00:00Z', 'nope')).toBeNull();
  });

  it('is never negative', () => {
    expect(durationSeconds('2026-10-20T10:00:10Z', '2026-10-20T10:00:00Z')).toBe(0);
  });
});

describe('causeKey', () => {
  it('points to a translated text for the causes the Sandbox reports', () => {
    expect(causeKey('runner_unavailable')).toBe('sandboxExecutions.causes.runner_unavailable');
    expect(causeKey('download_failed')).toBe('sandboxExecutions.causes.download_failed');
    expect(causeKey('result_not_delivered')).toBe('sandboxExecutions.causes.result_not_delivered');
    expect(causeKey('run_folder_unavailable')).toBe(
      'sandboxExecutions.causes.run_folder_unavailable',
    );
  });

  it('never shows a cause code it does not know', () => {
    expect(causeKey('something_new')).toBe('sandboxExecutions.causes.unknown');
  });

  it('has no cause when there is no error', () => {
    expect(causeKey(null)).toBeNull();
  });
});

describe('isPastMotorWindow', () => {
  const now = Date.parse('2026-10-22T12:00:00Z');

  it('waits one hour, the time the Motor waits for a correction', () => {
    expect(MOTOR_WINDOW_MINUTES).toBe(60);
  });

  it('is false while the correction is inside the window', () => {
    expect(isPastMotorWindow('2026-10-22T11:30:00Z', now)).toBe(false);
  });

  it('is false exactly at the limit and true one second later', () => {
    expect(isPastMotorWindow('2026-10-22T11:00:00Z', now)).toBe(false);
    expect(isPastMotorWindow('2026-10-22T10:59:59Z', now)).toBe(true);
  });

  it('is false with a date that cannot be read, so nothing is announced by mistake', () => {
    expect(isPastMotorWindow('ayer', now)).toBe(false);
  });
});
