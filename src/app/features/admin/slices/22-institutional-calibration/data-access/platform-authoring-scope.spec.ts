import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, Subject } from 'rxjs';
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

  it('puts the previous target back when the confirmation is refused', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await firstValueFrom(choice.apply('d2'));
    choice.undo();
    expect(selectForCalibration).toHaveBeenLastCalledWith('d1');
    selectForCalibration.mockClear();
    choice.undo();
    expect(selectForCalibration).not.toHaveBeenCalled();
  });

  it('waits for the revert before a new choice, and selects that choice again', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await firstValueFrom(choice.apply('d2'));
    const revert = new Subject<unknown>();
    selectForCalibration.mockReturnValueOnce(revert);
    choice.undo();
    selectForCalibration.mockClear();
    const retry = firstValueFrom(choice.apply('d2'));
    // The target shown still reads d2, but the revert to d1 is on its way: nothing is sent yet.
    expect(selectForCalibration).not.toHaveBeenCalled();
    revert.next({});
    revert.complete();
    await expect(retry).resolves.toEqual({});
    expect(selectForCalibration).toHaveBeenCalledWith('d2');
  });

  it('says the chosen model stays selected when there was no target to put back', async () => {
    const { choice, selectForCalibration } = mount(null);
    await firstValueFrom(choice.apply('d2'));
    selectForCalibration.mockClear();
    expect(choice.undo()).toBe('kept');
    expect(selectForCalibration).not.toHaveBeenCalled();
    expect(choice.undo()).toBe('none');
  });

  it('keeps the change to undo when the same model is tried again before a confirmation', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await firstValueFrom(choice.apply('d2'));
    // The first confirmation was uncertain, so nothing was undone; the retry uses d2 again.
    await firstValueFrom(choice.apply('d2'));
    selectForCalibration.mockClear();
    expect(choice.undo()).toBe('reverted');
    expect(selectForCalibration).toHaveBeenCalledWith('d1');
  });

  it('has nothing to undo once the confirmation is saved', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await firstValueFrom(choice.apply('d2'));
    choice.commit();
    selectForCalibration.mockClear();
    expect(choice.undo()).toBe('none');
    expect(selectForCalibration).not.toHaveBeenCalled();
  });

  it('trusts what it set only while the target is read again, then the server rules', async () => {
    const { choice, selectForCalibration, targetValue, targetLoading } = mount({ id: 'd1' });
    targetLoading.set(true);
    await firstValueFrom(choice.apply('d2'));
    selectForCalibration.mockClear();
    // Still reading: d2 is the target, nothing to select.
    await firstValueFrom(choice.apply('d2'));
    expect(selectForCalibration).not.toHaveBeenCalled();
    // Read again: another admin had set d1, so d2 is selected again.
    targetValue.set({ id: 'd1' });
    targetLoading.set(false);
    await firstValueFrom(choice.apply('d2'));
    expect(selectForCalibration).toHaveBeenCalledWith('d2');
  });

  it('has nothing to undo when the model already was the target', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await firstValueFrom(choice.apply('d1'));
    choice.undo();
    expect(selectForCalibration).not.toHaveBeenCalled();
  });

  it('selects another model for the calibration before confirming', async () => {
    const { choice, selectForCalibration, reloadTarget } = mount({ id: 'd1' });
    await expect(firstValueFrom(choice.apply('d2'))).resolves.toEqual({});
    expect(selectForCalibration).toHaveBeenCalledWith('d2');
    expect(reloadTarget).toHaveBeenCalledOnce();
  });

  it('does not select again the model that already is the target', async () => {
    const { choice, selectForCalibration } = mount({ id: 'd1' });
    await expect(firstValueFrom(choice.apply('d1'))).resolves.toEqual({});
    expect(selectForCalibration).not.toHaveBeenCalled();
  });
});
