import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { GOLDEN_SET_CASES_HELP_TOPICS } from './help-topics';

/** Code of the llm-service (Tema 07), at the commit that added the institutional golden set. */
const LLM = 'tpi-llm@ad8430739:app/src/main/java/ar/edu/utn/frc/tup/piv/llm';

/** 3 to 5 cases to publish; the scores are exactly the five institutional dimensions. */
const SERVICE = `${LLM}/application/service/PlatformGoldenSetService.java`;

/** A platform run is created from the profile's golden set; a course copies a published base. */
const RUNS = `${LLM}/adapter/out/persistence/CalibrationRunRepository.java`;
const COURSE_COPY = `${LLM}/adapter/out/persistence/CourseGoldenSetRepository.java`;

/** Publishing a version expires the platform runs of its family. */
const EXPIRATION = `${LLM}/application/service/CalibrationExpirationService.java`;

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `GOLDEN_SET_CASES_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const GOLDEN_SET_CASES_HELP_SOURCES: Readonly<
  Record<keyof typeof GOLDEN_SET_CASES_HELP_TOPICS, HelpSources>
> = {
  institutionalGoldenSet: [
    `${SERVICE} (MIN_CASES_TO_PUBLISH, MAX_CASES, INSTITUTIONAL_DIMENSIONS, publish)`,
    `${RUNS} (createPlatform: golden set PLATFORM publicado)`,
    `${COURSE_COPY} (listPublishedPlatformVersions, copyPublishedPlatformVersion)`,
    `${EXPIRATION} (expireByGoldenSet)`,
  ],
};
