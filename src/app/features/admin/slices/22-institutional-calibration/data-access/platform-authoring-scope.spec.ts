import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CalibrationModelChoice } from '../../../../course-calibration/data-access/calibration-models';
import { CalibrationRunsService } from '../../13-golden-set-runs/data-access/calibration-runs.service';
import { platformCalibrationModels } from './platform-authoring-scope';

const CANDIDATES = {
  items: [
    { id: 'd1', provider_key: 'anthropic', model_id: 'claude-a' },
    { id: 'd2', provider_key: 'openai', model_id: 'gpt-b' },
  ],
};

function mount(target: unknown): {
  choice: CalibrationModelChoice;
  selectForCalibration: ReturnType<typeof vi.fn>;
  reloadTarget: ReturnType<typeof vi.fn>;
  targetValue: ReturnType<typeof signal<unknown>>;
  targetLoading: ReturnType<typeof signal<boolean>>;
} {
  const reloadTarget = vi.fn();
  const targetValue = signal<unknown>(target);
  const targetLoading = signal(false);
  const selectForCalibration = vi.fn(() => of({}));
  const runs = {
    selectForCalibration,
    candidatesResource: () => ({
      hasValue: () => true,
      value: signal(CANDIDATES),
      isLoading: signal(false),
      error: signal(undefined),
      reload: vi.fn(),
    }),
    calibrationTargetResource: () => ({
      hasValue: () => true,
      value: targetValue,
      isLoading: targetLoading,
      error: signal(undefined),
      reload: reloadTarget,
    }),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: CalibrationRunsService, useValue: runs }],
  });
  return {
    choice: TestBed.runInInjectionContext(() => platformCalibrationModels()),
    selectForCalibration,
    reloadTarget,
    targetValue,
    targetLoading,
  };
}

describe('platformCalibrationModels', () => {
  it('lists the candidates as "provider · model" and starts on the calibration target', () => {
    const { choice } = mount({ id: 'd2' });
    expect(choice.options().map(item => item.label)).toEqual([
      'anthropic · claude-a',
      'openai · gpt-b',
    ]);
    expect(choice.defaultId()).toBe('d2');
  });

  it('assumes no model when no target is set: the admin has to choose one', () => {
    expect(mount(null).choice.defaultId()).toBe('');
  });

  it('sends the chosen model in the confirmation without touching the calibration target', async () => {
    const { choice, selectForCalibration, reloadTarget } = mount({ id: 'd1' });
    await expect(firstValueFrom(choice.apply('d2'))).resolves.toEqual({ deployment_id: 'd2' });
    await expect(firstValueFrom(choice.apply('d1'))).resolves.toEqual({ deployment_id: 'd1' });
    expect(selectForCalibration).not.toHaveBeenCalled();
    expect(reloadTarget).not.toHaveBeenCalled();
  });

  it('has nothing to undo or commit: the global target is never changed from here', () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    choice.commit();
    expect(choice.undo()).toBe('none');
    expect(selectForCalibration).not.toHaveBeenCalled();
  });
});
