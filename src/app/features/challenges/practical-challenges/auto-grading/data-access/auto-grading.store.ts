import { computed, inject, linkedSignal, signal } from '@angular/core';

import {
  patchState,
  signalStore,
  withComputed,
  withLinkedState,
  withMethods,
  withProps,
} from '@ngrx/signals';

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

type ProfilesResourceOutcome =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'loaded'; readonly profiles: GradingProfile[] };

interface AutoGradingSelectionState {
  readonly profiles: GradingProfile[];
  readonly selectedProfileId: string | null;
  readonly timeoutSec: number | null;
  readonly memoryMb: number | null;
}

const initialSelectionState: AutoGradingSelectionState = {
  profiles: [],
  selectedProfileId: null,
  timeoutSec: null,
  memoryMb: null,
};

function parseProfiles(wire: GradingProfilesWire | undefined): GradingProfile[] {
  const rawProfiles = wire?.profiles;
  if (!rawProfiles || rawProfiles.some(profile => !profile?.limits)) {
    throw new Error('Missing execution limits in grading profile');
  }
  return mapGradingProfiles(wire);
}

function resolveSelectionOnLoad(
  profiles: GradingProfile[],
  previous: AutoGradingSelectionState,
): AutoGradingSelectionState {
  if (profiles.length === 0) {
    return initialSelectionState;
  }

  const currentId = previous.selectedProfileId;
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

    const currentTimeout = previous.timeoutSec;
    const currentMemory = previous.memoryMb;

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

    return {
      profiles,
      selectedProfileId: existingSelectedProfile.id,
      timeoutSec: nextTimeout,
      memoryMb: nextMemory,
    };
  }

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

  return {
    profiles,
    selectedProfileId: firstProfile.id,
    timeoutSec,
    memoryMb,
  };
}

/**
 * NgRx SignalStore governing the state of the auto-grading profile-and-limits form.
 */
export const AutoGradingStore = signalStore(
  { providedIn: 'root' },
  withProps((_store, httpService = inject(HttpGenericService)) => {
    const _enabled = signal(false);
    const _profilesResource = httpService.resource<GradingProfilesWire>(() =>
      _enabled()
        ? {
            url: gradingProfilesEndpoint(),
            context: skipCaseConversion(),
          }
        : undefined,
    );
    const _resourceOutcome = computed<ProfilesResourceOutcome>(() => {
      if (_profilesResource.isLoading()) {
        return { status: 'loading' };
      }
      if (_profilesResource.error()) {
        return { status: 'error' };
      }
      if (!_enabled() || !_profilesResource.hasValue()) {
        return { status: 'idle' };
      }
      try {
        return {
          status: 'loaded',
          profiles: parseProfiles(_profilesResource.value()),
        };
      } catch {
        return { status: 'error' };
      }
    });

    return {
      _enabled,
      _profilesResource,
      _resourceOutcome,
    };
  }),
  withLinkedState(({ _resourceOutcome }) => ({
    _selection: linkedSignal<ProfilesResourceOutcome, AutoGradingSelectionState>({
      source: _resourceOutcome,
      computation: (outcome, previous): AutoGradingSelectionState => {
        const prev = previous?.value ?? initialSelectionState;
        switch (outcome.status) {
          case 'idle':
            return initialSelectionState;
          case 'loading':
          case 'error':
            return prev;
          case 'loaded':
            return resolveSelectionOnLoad(outcome.profiles, prev);
        }
      },
    }),
  })),
  withComputed(store => {
    const profiles = computed((): GradingProfile[] => store._selection().profiles);
    const profilesStatus = computed<AutoGradingProfilesStatus>(
      () => store._resourceOutcome().status,
    );
    const selectedProfileId = computed((): string | null => store._selection().selectedProfileId);
    const timeoutSec = computed((): number | null => store._selection().timeoutSec);
    const memoryMb = computed((): number | null => store._selection().memoryMb);

    const selectedProfile = computed(
      (): GradingProfile | null =>
        profiles().find(profile => profile.id === selectedProfileId()) ?? null,
    );

    const timeoutOptions = computed((): number[] => {
      const profile = selectedProfile();
      if (!profile) {
        return [];
      }
      return validOptions(profile.limits.timeoutOptionsSec, profile.limits.maxTimeoutSec);
    });

    const memoryOptions = computed((): number[] => {
      const profile = selectedProfile();
      if (!profile) {
        return [];
      }
      return validOptions(profile.limits.memoryOptionsMb, profile.limits.maxMemoryMb);
    });

    const imageOfSelectedProfile = computed((): string | null => selectedProfile()?.image ?? null);

    return {
      profiles,
      profilesStatus,
      selectedProfileId,
      timeoutSec,
      memoryMb,
      selectedProfile,
      timeoutOptions,
      memoryOptions,
      imageOfSelectedProfile,
    };
  }),
  withMethods(store => ({
    loadProfiles(): void {
      store._selection();
      if (!store._enabled()) {
        store._enabled.set(true);
      } else {
        store._profilesResource.reload();
      }
      store._selection();
    },

    selectProfile(id: string): void {
      const current = store._selection();
      const targetProfile = current.profiles.find(profile => profile.id === id);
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

      const currentTimeout = current.timeoutSec;
      const currentMemory = current.memoryMb;

      const timeoutIsValid =
        currentTimeout !== null && validTimeoutOptions.includes(currentTimeout);
      const memoryIsValid = currentMemory !== null && validMemoryOptions.includes(currentMemory);

      if (timeoutIsValid && memoryIsValid) {
        patchState(store, {
          _selection: {
            ...current,
            selectedProfileId: id,
          },
        });
      } else {
        const timeoutSec = validTimeoutOptions.includes(targetProfile.limits.defaultTimeoutSec)
          ? targetProfile.limits.defaultTimeoutSec
          : (validTimeoutOptions[0] ?? null);
        const memoryMb = validMemoryOptions.includes(targetProfile.limits.defaultMemoryMb)
          ? targetProfile.limits.defaultMemoryMb
          : (validMemoryOptions[0] ?? null);

        patchState(store, {
          _selection: {
            ...current,
            selectedProfileId: id,
            timeoutSec,
            memoryMb,
          },
        });
      }
    },

    setTimeoutSec(n: number): void {
      if (store.timeoutOptions().includes(n)) {
        const current = store._selection();
        patchState(store, {
          _selection: {
            ...current,
            timeoutSec: n,
          },
        });
      }
    },

    setMemoryMb(n: number): void {
      if (store.memoryOptions().includes(n)) {
        const current = store._selection();
        patchState(store, {
          _selection: {
            ...current,
            memoryMb: n,
          },
        });
      }
    },

    reset(): void {
      store._enabled.set(false);
      patchState(store, {
        _selection: initialSelectionState,
      });
    },
  })),
);

/**
 * Type representing the store instance.
 */
export type AutoGradingStore = InstanceType<typeof AutoGradingStore>;
