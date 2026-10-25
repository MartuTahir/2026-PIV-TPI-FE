import { HttpResourceRef } from '@angular/common/http';
import { Signal, computed } from '@angular/core';

import { inlineErrors } from '../../data-access/challenge-error-message';
import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeCatalog, ChallengeVersion } from '../../types/challenge-response';

/**
 * Resuelve el contentReference del cuestionario de la versión vigente de un desafío teórico.
 * Devuelve undefined si el desafío no es teórico, no tiene versión vigente o aún no cargó.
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
}

/**
 * Encapsula la consulta reactiva del catálogo y versiones del desafío para resolver
 * el contentReference de la versión vigente en vistas teóricas (rectificación y seguimiento).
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
  return { challenge, versions, contentId };
}
