import { computed, inject } from '@angular/core';

import { Subscription } from 'rxjs';

import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';

import { HttpGenericService } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';

import { GradingProfile, GradingProfilesWire, mapGradingProfiles } from './auto-grading.models';

/**
 * Base API path for Sandbox services.
 * `HttpGenericService` prepends `environment.apiUrl` (`/api`).
 */
export const SANDBOX_API_PATH = '/sandbox';

/**
 * Endpoint for fetching auto-grading execution profiles.
 * @returns the grading profiles endpoint path
 */
export const gradingProfilesEndpoint = (): string => `${SANDBOX_API_PATH}/grading/profiles`;

/**
 * Status of the grading profiles query.
 */
export type AutoGradingProfilesStatus = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * State contract for the auto-grading form store.
 */
export interface AutoGradingState {
  readonly profiles: GradingProfile[];
  readonly profilesStatus: AutoGradingProfilesStatus;
  readonly selectedProfileId: string | null;
  readonly timeoutSec: number | null;
  readonly memoryMb: number | null;
}

/**
 * Initial state of the auto-grading store.
 */
export const initialAutoGradingState: AutoGradingState = {
  profiles: [],
  profilesStatus: 'idle',
  selectedProfileId: null,
  timeoutSec: null,
  memoryMb: null,
};

/**
 * Filters numeric options up to a maximum upper bound.
 *
 * @param options list of option values
 * @param max maximum allowable value
 * @returns filtered options that do not exceed max
 */
export function validOptions(options: readonly number[], max: number): number[] {
  return options.filter(option => option <= max);
}

/**
 * NgRx SignalStore governing the state of the auto-grading profile-and-limits form.
 */
export const AutoGradingStore = signalStore(
  { providedIn: 'root' },
  withState<AutoGradingState>(initialAutoGradingState),
  withComputed(store => {
    const selectedProfile = computed(
      () => store.profiles().find(profile => profile.id === store.selectedProfileId()) ?? null,
    );

    const timeoutOptions = computed(() => {
      const profile = selectedProfile();
      if (!profile) {
        return [];
      }
      return validOptions(profile.limits.timeoutOptionsSec, profile.limits.maxTimeoutSec);
    });

    const memoryOptions = computed(() => {
      const profile = selectedProfile();
      if (!profile) {
        return [];
      }
      return validOptions(profile.limits.memoryOptionsMb, profile.limits.maxMemoryMb);
    });

    const imageOfSelectedProfile = computed(() => selectedProfile()?.image ?? null);

    return {
      selectedProfile,
      timeoutOptions,
      memoryOptions,
      imageOfSelectedProfile,
    };
  }),
  withMethods((store, httpService = inject(HttpGenericService)) => {
    let loadSubscription: Subscription | null = null;

    return {
      loadProfiles(): void {
        if (store.profilesStatus() === 'loading') {
          return;
        }

        patchState(store, { profilesStatus: 'loading' });

        loadSubscription?.unsubscribe();
        loadSubscription = httpService
          .get<GradingProfilesWire>(gradingProfilesEndpoint(), {
            context: skipCaseConversion(),
          })
          .subscribe({
            next: wire => {
              try {
                const profiles = mapGradingProfiles(wire);
                if (profiles.length === 0) {
                  patchState(store, {
                    profiles: [],
                    profilesStatus: 'loaded',
                    selectedProfileId: null,
                    timeoutSec: null,
                    memoryMb: null,
                  });
                  return;
                }

                const currentId = store.selectedProfileId();
                const existingSelectedProfile = currentId
                  ? profiles.find(profile => profile.id === currentId)
                  : null;

                if (existingSelectedProfile) {
                  const validTimeouts = validOptions(
                    existingSelectedProfile.limits.timeoutOptionsSec,
                    existingSelectedProfile.limits.maxTimeoutSec,
                  );
                  const validMemories = validOptions(
                    existingSelectedProfile.limits.memoryOptionsMb,
                    existingSelectedProfile.limits.maxMemoryMb,
                  );

                  const currentTimeout = store.timeoutSec();
                  const currentMemory = store.memoryMb();

                  const nextTimeout =
                    currentTimeout !== null && validTimeouts.includes(currentTimeout)
                      ? currentTimeout
                      : validTimeouts.includes(existingSelectedProfile.limits.defaultTimeoutSec)
                        ? existingSelectedProfile.limits.defaultTimeoutSec
                        : (validTimeouts[0] ?? null);

                  const nextMemory =
                    currentMemory !== null && validMemories.includes(currentMemory)
                      ? currentMemory
                      : validMemories.includes(existingSelectedProfile.limits.defaultMemoryMb)
                        ? existingSelectedProfile.limits.defaultMemoryMb
                        : (validMemories[0] ?? null);

                  patchState(store, {
                    profiles,
                    profilesStatus: 'loaded',
                    timeoutSec: nextTimeout,
                    memoryMb: nextMemory,
                  });
                } else {
                  const firstProfile = profiles[0];
                  const validTimeouts = validOptions(
                    firstProfile.limits.timeoutOptionsSec,
                    firstProfile.limits.maxTimeoutSec,
                  );
                  const validMemories = validOptions(
                    firstProfile.limits.memoryOptionsMb,
                    firstProfile.limits.maxMemoryMb,
                  );
                  const timeoutSec = validTimeouts.includes(firstProfile.limits.defaultTimeoutSec)
                    ? firstProfile.limits.defaultTimeoutSec
                    : (validTimeouts[0] ?? null);
                  const memoryMb = validMemories.includes(firstProfile.limits.defaultMemoryMb)
                    ? firstProfile.limits.defaultMemoryMb
                    : (validMemories[0] ?? null);

                  patchState(store, {
                    profiles,
                    profilesStatus: 'loaded',
                    selectedProfileId: firstProfile.id,
                    timeoutSec,
                    memoryMb,
                  });
                }
              } catch {
                patchState(store, { profilesStatus: 'error' });
              }
            },
            error: () => {
              patchState(store, { profilesStatus: 'error' });
            },
          });
      },

      selectProfile(id: string): void {
        const targetProfile = store.profiles().find(profile => profile.id === id);
        if (!targetProfile) {
          return;
        }

        const validTimeoutOptions = validOptions(
          targetProfile.limits.timeoutOptionsSec,
          targetProfile.limits.maxTimeoutSec,
        );
        const validMemoryOptions = validOptions(
          targetProfile.limits.memoryOptionsMb,
          targetProfile.limits.maxMemoryMb,
        );

        const currentTimeout = store.timeoutSec();
        const currentMemory = store.memoryMb();

        const timeoutIsValid =
          currentTimeout !== null && validTimeoutOptions.includes(currentTimeout);
        const memoryIsValid = currentMemory !== null && validMemoryOptions.includes(currentMemory);

        if (timeoutIsValid && memoryIsValid) {
          patchState(store, {
            selectedProfileId: id,
          });
        } else {
          const timeoutSec = validTimeoutOptions.includes(targetProfile.limits.defaultTimeoutSec)
            ? targetProfile.limits.defaultTimeoutSec
            : (validTimeoutOptions[0] ?? null);
          const memoryMb = validMemoryOptions.includes(targetProfile.limits.defaultMemoryMb)
            ? targetProfile.limits.defaultMemoryMb
            : (validMemoryOptions[0] ?? null);

          patchState(store, {
            selectedProfileId: id,
            timeoutSec,
            memoryMb,
          });
        }
      },

      setTimeoutSec(n: number): void {
        if (store.timeoutOptions().includes(n)) {
          patchState(store, { timeoutSec: n });
        }
      },

      setMemoryMb(n: number): void {
        if (store.memoryOptions().includes(n)) {
          patchState(store, { memoryMb: n });
        }
      },

      reset(): void {
        loadSubscription?.unsubscribe();
        loadSubscription = null;
        patchState(store, {
          profiles: [],
          profilesStatus: 'idle',
          selectedProfileId: null,
          timeoutSec: null,
          memoryMb: null,
        });
      },
    };
  }),
);

/**
 * Type representing the store instance.
 */
export type AutoGradingStore = InstanceType<typeof AutoGradingStore>;
