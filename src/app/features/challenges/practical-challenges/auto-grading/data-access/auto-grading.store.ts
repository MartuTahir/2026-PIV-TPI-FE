import { computed, inject, linkedSignal, signal } from '@angular/core';

import {
  patchState,
  signalStore,
  withComputed,
  withFeature,
  withLinkedState,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { HttpGenericService } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  GradingProfile,
  GradingProfilesWire,
  SANDBOX_API_PATH,
  mapGradingProfiles,
} from './auto-grading.models';
import { countCardErrors } from './cards/card-validation';
import { withTestCards } from './cards/cards.store-slice';
import { readGradingSuites } from './cards/grading-yaml-to-cards';
import { readGradingExecution } from './grading-yaml.util';
import { computeTotals, totalsLimitErrors } from './totals/grading-totals';
import { withGradingValidation } from './validation/grading-validation.store-slice';

/** Base API path for Sandbox services, defined in the models and kept here for its importers. */
export { SANDBOX_API_PATH };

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
 * Picks the default value when it is a valid option, otherwise the first valid option.
 *
 * @param options valid options of the selected profile
 * @param defaultValue default declared by the profile
 * @returns the value to select, or null when there are no options
 */
function defaultOrFirst(options: readonly number[], defaultValue: number): number | null {
  return options.includes(defaultValue) ? defaultValue : (options[0] ?? null);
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
  readonly yamlInvalid: boolean;
}

const initialSelectionState: AutoGradingSelectionState = {
  profiles: [],
  selectedProfileId: null,
  timeoutSec: null,
  memoryMb: null,
  yamlInvalid: false,
};

function parseProfiles(wire: GradingProfilesWire | undefined): GradingProfile[] {
  if (!wire) {
    throw new Error('Missing execution limits in grading profile');
  }
  return mapGradingProfiles(wire);
}

function checkYamlInvalid(gradingYaml?: string | null): boolean {
  if (gradingYaml === undefined || gradingYaml === null || gradingYaml.trim() === '') {
    return false;
  }
  try {
    readGradingExecution(gradingYaml);
    return false;
  } catch {
    return true;
  }
}

/**
 * Resolves the next timeout and memory limits for a given profile.
 * Keeps the current value when still valid, otherwise falls back to the profile's
 * default if valid, or the first valid option.
 *
 * @param profile grading profile with limits configuration
 * @param currentTimeout current timeout in seconds (or null)
 * @param currentMemory current memory in megabytes (or null)
 * @returns object containing the resolved timeoutSec and memoryMb
 */
export function resolveProfileLimits(
  profile: GradingProfile,
  currentTimeout: number | null,
  currentMemory: number | null,
): { timeoutSec: number | null; memoryMb: number | null } {
  const validTimeouts = validOptions(
    profile.limits.timeoutOptionsSec,
    profile.limits.maxTimeoutSec,
  );
  const validMemories = validOptions(profile.limits.memoryOptionsMb, profile.limits.maxMemoryMb);

  const timeoutSec =
    currentTimeout !== null && validTimeouts.includes(currentTimeout)
      ? currentTimeout
      : defaultOrFirst(validTimeouts, profile.limits.defaultTimeoutSec);

  const memoryMb =
    currentMemory !== null && validMemories.includes(currentMemory)
      ? currentMemory
      : defaultOrFirst(validMemories, profile.limits.defaultMemoryMb);

  return { timeoutSec, memoryMb };
}

function resolveSelectionOnLoad(
  profiles: GradingProfile[],
  previous: AutoGradingSelectionState,
  gradingYaml?: string | null,
): AutoGradingSelectionState {
  if (profiles.length === 0) {
    return {
      ...initialSelectionState,
      yamlInvalid: checkYamlInvalid(gradingYaml),
    };
  }

  let yamlInvalid = false;

  if (gradingYaml !== undefined && gradingYaml !== null && gradingYaml.trim() !== '') {
    try {
      const config = readGradingExecution(gradingYaml);
      if (config.profile) {
        const targetProfile = profiles.find(profile => profile.id === config.profile);
        if (targetProfile) {
          const { timeoutSec, memoryMb } = resolveProfileLimits(
            targetProfile,
            config.timeoutSec,
            config.memoryMb,
          );

          return {
            profiles,
            selectedProfileId: targetProfile.id,
            timeoutSec,
            memoryMb,
            yamlInvalid: false,
          };
        }
      }
    } catch {
      yamlInvalid = true;
    }
  }

  if (gradingYaml === undefined) {
    const currentId = previous.selectedProfileId;
    const existingSelectedProfile = currentId
      ? profiles.find(profile => profile.id === currentId)
      : null;

    if (existingSelectedProfile) {
      const { timeoutSec, memoryMb } = resolveProfileLimits(
        existingSelectedProfile,
        previous.timeoutSec,
        previous.memoryMb,
      );

      return {
        profiles,
        selectedProfileId: existingSelectedProfile.id,
        timeoutSec,
        memoryMb,
        yamlInvalid: false,
      };
    }
  }

  const firstProfile = profiles[0];
  const { timeoutSec, memoryMb } = resolveProfileLimits(firstProfile, null, null);

  return {
    profiles,
    selectedProfileId: firstProfile.id,
    timeoutSec,
    memoryMb,
    yamlInvalid,
  };
}

/**
 * NgRx SignalStore governing the state of the auto-grading profile-and-limits form.
 */
export const AutoGradingStore = signalStore(
  { providedIn: 'root' },
  withProps((_store, httpService = inject(HttpGenericService)) => {
    const _enabled = signal(false);
    const _gradingYaml = signal<string | null>(null);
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
      _gradingYaml,
      _profilesResource,
      _resourceOutcome,
    };
  }),
  withLinkedState(({ _resourceOutcome, _gradingYaml }) => ({
    _selection: linkedSignal<ProfilesResourceOutcome, AutoGradingSelectionState>({
      source: _resourceOutcome,
      computation: (outcome, previous): AutoGradingSelectionState => {
        const prev = previous?.value ?? initialSelectionState;
        switch (outcome.status) {
          case 'idle':
            return {
              ...initialSelectionState,
              yamlInvalid: checkYamlInvalid(_gradingYaml()),
            };
          case 'loading':
          case 'error':
            return prev;
          case 'loaded':
            return resolveSelectionOnLoad(outcome.profiles, prev, _gradingYaml());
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
    const yamlInvalid = computed((): boolean => store._selection().yamlInvalid);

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
      yamlInvalid,
      selectedProfile,
      timeoutOptions,
      memoryOptions,
      imageOfSelectedProfile,
    };
  }),
  withFeature(store => withTestCards(store.selectedProfile)),
  // True when the suites of `grading.yml` cannot be edited as cards: the form leaves them untouched.
  withState({ suitesUnsupported: false }),
  // Sandbox validation (HU-8.3-T9): automatic validation waits while the form has local errors.
  withFeature(store =>
    withGradingValidation({
      cards: store.cards,
      hasLocalErrors: computed(
        () =>
          store.yamlInvalid() ||
          Object.values(store.cardErrors()).some(errors => countCardErrors(errors) > 0) ||
          totalsLimitErrors(computeTotals(store.cards())).length > 0,
      ),
    }),
  ),
  withMethods(store => ({
    loadProfiles(yaml?: string | null): void {
      if (yaml !== undefined) {
        store._gradingYaml.set(yaml);
      }
      if (!store._enabled()) {
        store._enabled.set(true);
      } else {
        store._profilesResource.reload();
      }
    },

    applyGradingYaml(yaml: string | null): void {
      store._gradingYaml.set(yaml);
      const outcome = store._resourceOutcome();
      const profiles = outcome.status === 'loaded' ? outcome.profiles : store._selection().profiles;
      const next = resolveSelectionOnLoad(profiles, store._selection(), yaml);
      const suites = readGradingSuites(yaml);
      store.loadCards(suites.cards);
      patchState(store, {
        _selection: next,
        suitesUnsupported: suites.unsupported,
      });
      // The cards were replaced: earlier Sandbox errors point at cards that no longer exist.
      store.resetValidation(yaml);
    },

    selectProfile(id: string): void {
      const current = store._selection();
      const targetProfile = current.profiles.find(profile => profile.id === id);
      if (!targetProfile) {
        return;
      }

      const { timeoutSec, memoryMb } = resolveProfileLimits(
        targetProfile,
        current.timeoutSec,
        current.memoryMb,
      );

      patchState(store, {
        _selection: {
          ...current,
          selectedProfileId: id,
          timeoutSec,
          memoryMb,
        },
      });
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
      store._gradingYaml.set(null);
      patchState(store, {
        _selection: initialSelectionState,
        cards: [],
        suitesUnsupported: false,
      });
      store.resetValidation();
    },
  })),
);

/**
 * Type representing the store instance.
 */
export type AutoGradingStore = InstanceType<typeof AutoGradingStore>;
