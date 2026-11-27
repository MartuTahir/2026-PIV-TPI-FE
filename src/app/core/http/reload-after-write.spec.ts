import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  createEnvironmentInjector,
  signal,
  WritableSignal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, Mock, vi } from 'vitest';

import { reloadAfterWrite } from './reload-after-write';

/** Behaves like Angular's resource: `reload()` is refused while a load is running. */
function fakeResource(loading: boolean): {
  isLoading: WritableSignal<boolean>;
  reload: Mock<() => boolean>;
} {
  const isLoading = signal(loading);
  const reload = vi.fn(() => {
    if (isLoading()) return false;
    isLoading.set(true);
    return true;
  });
  return { isLoading, reload };
}

describe('reloadAfterWrite', () => {
  it('readsAgainAtOnceWhenNothingIsLoading', () => {
    const resource = fakeResource(false);

    reloadAfterWrite(resource, TestBed.inject(Injector));

    expect(resource.reload).toHaveBeenCalledTimes(1);
    expect(resource.isLoading()).toBe(true);
  });

  it('aLoadThatLeftBeforeTheWrite_isFollowedByAnotherReadOnceItEnds', () => {
    const resource = fakeResource(true);

    reloadAfterWrite(resource, TestBed.inject(Injector));
    TestBed.tick();
    expect(resource.reload).toHaveBeenCalledTimes(1);

    // The old load lands: the read after the write starts now, and only once.
    resource.isLoading.set(false);
    TestBed.tick();
    expect(resource.reload).toHaveBeenCalledTimes(2);
    expect(resource.isLoading()).toBe(true);

    resource.isLoading.set(false);
    TestBed.tick();
    expect(resource.reload).toHaveBeenCalledTimes(2);
  });

  it('severalWritesDuringOneLoadShareASingleFollowUpRead', () => {
    const resource = fakeResource(true);
    const injector = TestBed.inject(Injector);

    reloadAfterWrite(resource, injector);
    reloadAfterWrite(resource, injector);
    reloadAfterWrite(resource, injector);
    TestBed.tick();

    resource.isLoading.set(false);
    TestBed.tick();
    resource.isLoading.set(false);
    TestBed.tick();

    // Three refused attempts, one read once the old load ended, and none after it.
    expect(resource.reload).toHaveBeenCalledTimes(4);
    expect(resource.isLoading()).toBe(false);
  });

  it('aWriteAfterTheFollowUpReadStartedWaitsForItsOwn', () => {
    const resource = fakeResource(true);
    const injector = TestBed.inject(Injector);

    reloadAfterWrite(resource, injector);
    resource.isLoading.set(false);
    TestBed.tick();
    expect(resource.isLoading()).toBe(true);

    reloadAfterWrite(resource, injector);
    resource.isLoading.set(false);
    TestBed.tick();

    expect(resource.isLoading()).toBe(true);
  });

  it('aWatcherDestroyedWithItsInjector_doesNotBlockLaterWrites', () => {
    const resource = fakeResource(true);
    const short = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));

    reloadAfterWrite(resource, short);
    short.destroy();
    resource.isLoading.set(false);
    TestBed.tick();
    // The load ended with nobody watching: it was not followed by a read.
    expect(resource.isLoading()).toBe(false);

    resource.isLoading.set(true);
    reloadAfterWrite(resource, TestBed.inject(Injector));
    resource.isLoading.set(false);
    TestBed.tick();

    expect(resource.isLoading()).toBe(true);
  });

  it('anIdleResourceIsNotWaitedFor', () => {
    const resource = { isLoading: signal(false), reload: vi.fn(() => false) };

    reloadAfterWrite(resource, TestBed.inject(Injector));
    TestBed.tick();

    expect(resource.reload).toHaveBeenCalledTimes(1);
  });

  it('anUnexpectedInjectorFailure_isNotSwallowed', () => {
    const resource = fakeResource(true);
    const broken = {
      get: () => {
        throw new Error('boom');
      },
    } as unknown as Injector;

    expect(() => reloadAfterWrite(resource, broken)).toThrow('boom');
  });

  it('aNonObjectInjectorFailure_isRethrownAsItIs', () => {
    const resource = fakeResource(true);
    const failure: unknown = undefined;
    const broken = {
      get: () => {
        throw failure;
      },
    } as unknown as Injector;

    let thrown: unknown = 'nothing';
    try {
      reloadAfterWrite(resource, broken);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeUndefined();
  });

  it('aWatcherThatCouldNotBeSetUp_doesNotLeaveTheResourceWaiting', () => {
    const resource = fakeResource(true);
    const failingSetup = {
      get: (): Pick<DestroyRef, 'destroyed' | 'onDestroy'> => ({
        destroyed: false,
        onDestroy: (): never => {
          throw new Error('setup failed');
        },
      }),
    } as unknown as Injector;

    expect(() => reloadAfterWrite(resource, failingSetup)).toThrow('setup failed');

    // A later write on a live injector still gets its follow-up read.
    reloadAfterWrite(resource, TestBed.inject(Injector));
    resource.isLoading.set(false);
    TestBed.tick();

    expect(resource.isLoading()).toBe(true);
  });

  it('anInjectorAlreadyDestroyed_isIgnoredWithoutThrowing', () => {
    const resource = fakeResource(true);
    const gone = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    gone.destroy();

    expect(() => reloadAfterWrite(resource, gone)).not.toThrow();
    resource.isLoading.set(false);
    TestBed.tick();
    expect(resource.isLoading()).toBe(false);

    // Nothing was left marked as waiting: a live injector still gets its follow-up read.
    resource.isLoading.set(true);
    reloadAfterWrite(resource, TestBed.inject(Injector));
    resource.isLoading.set(false);
    TestBed.tick();

    expect(resource.isLoading()).toBe(true);
  });
});
