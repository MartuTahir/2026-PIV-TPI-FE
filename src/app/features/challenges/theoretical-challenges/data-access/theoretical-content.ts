import { HttpResourceRef } from '@angular/common/http';
import { Signal, computed } from '@angular/core';

import { inlineErrors } from '../../data-access/challenge-error-message';
import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeCatalog, ChallengeVersion } from '../../types/challenge-response';

/**
 * Resolves the content reference of the quiz of the current version of a theoretical challenge.
 * It is undefined when the challenge is not theoretical, has no current version or has not loaded yet.
 */
export function resolveTheoreticalContentId(
  challenge: Pick<ChallengeCatalog, 'type' | 'currentVersion'> | null | undefined,
  versions:
    readonly Pick<ChallengeVersion, 'versionNumber' | 'contentReference'>[] | null | undefined,
): string | undefined {
  if (challenge?.type !== 'THEORETICAL' || challenge.currentVersion == null) {
    return undefined;
  }
  return (
    versions?.find(version => version.versionNumber === challenge.currentVersion)
      ?.contentReference ?? undefined
  );
}

export interface TheoreticalContentResources {
  readonly challenge: HttpResourceRef<ChallengeCatalog | undefined>;
  readonly versions: HttpResourceRef<ChallengeVersion[] | undefined>;
  readonly contentId: Signal<string | undefined>;
  /** The contents the engine knows for any version; empty when none has a quiz yet. */
  readonly contentIds: Signal<readonly string[] | undefined>;
}

/**
 * Wraps the reactive reads of the challenge and its versions to resolve the content reference
 * of the current version in the theoretical views (rectify and tracking).
 */
export function injectTheoreticalContentResources(
  challenges: ChallengesService,
  challengeId: () => string | undefined,
): TheoreticalContentResources {
  const challenge = challenges.getChallengeResource(challengeId);
  const versions = challenges.getChallengeVersionsResource(challengeId, inlineErrors());
  const contentId = computed(() => {
    if (challenge.isLoading() || versions.isLoading() || challenge.error() || versions.error()) {
      return undefined;
    }
    return resolveTheoreticalContentId(challenge.value(), versions.value());
  });
  const contentIds = computed(() => {
    if (challenge.isLoading() || versions.isLoading() || challenge.error() || versions.error()) {
      return undefined;
    }
    if (challenge.value()?.type !== 'THEORETICAL') return undefined;
    return (versions.value() ?? []).flatMap(version =>
      version.contentReference ? [version.contentReference] : [],
    );
  });
  return { challenge, versions, contentId, contentIds };
}
