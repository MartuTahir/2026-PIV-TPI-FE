import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { GOLDEN_SET_PROFILE_HELP_TOPICS } from './help-topics';

/** Code and documents of the llm-service (Tema 07), at the commit they were read from. */
const LLM = 'tpi-llm@edb705d9b';

/** Functional specification of the golden set and the calibration. */
const SPECIFICATION = `${LLM}:docs/03-capacidades-de-ia/golden-set-y-calibracion/02-especificacion-funcional.md`;

/** Controller that answers the institutional profile and starts the institutional runs. */
const PROFILE_CONTROLLER = `${LLM}:app/src/main/java/ar/edu/utn/frc/tup/piv/llm/adapter/in/web/InstitutionalCalibrationController.java`;

/** Glossary: a model needs the base calibration before a course can pick it as evaluator. */
const GLOSSARY = `${LLM}:docs/00-gobierno-y-evolucion/03-glosario-y-metadata.md`;

/** Decisions: D-4 asks for the base calibration and the one of the course (ADR-018). */
const DECISIONS = `${LLM}:docs/00-gobierno-y-evolucion/02-decisiones-y-pendientes.md`;

/** Screen the definition was checked against, at the commit it was read from. */
const SCREEN = '2026-PIV-TPI-FE@6de175d14:src/app/features/admin/slices/12-golden-set-profile';

/** Heading and subtitle of the page, where the help sits. */
const PAGE_HTML = `${SCREEN}/pages/golden-set-profile-page/golden-set-profile-page.component.html`;

/** Names of the fields the page shows: the golden set version, the rubric version and the date. */
const PROFILE_MODELS = `${SCREEN}/data-access/calibration-profile.models.ts`;

/** The definition was written and approved by the owner of the screen. */
const OWNER = 'defined by Joaquín Cortez (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `GOLDEN_SET_PROFILE_HELP_TOPICS` and each entry for at least one source: a help without
 * evidence does not compile.
 */
export const GOLDEN_SET_PROFILE_HELP_SOURCES: Readonly<
  Record<keyof typeof GOLDEN_SET_PROFILE_HELP_TOPICS, HelpSources>
> = {
  institutionalProfile: [
    `${PROFILE_CONTROLLER} (L51-53, L81-95, L150-153)`,
    `${SPECIFICATION} (L13-14, L43-52, L68-73, L95-102, L208)`,
    `${GLOSSARY} (L113)`,
    `${DECISIONS} (L1265)`,
    `${PAGE_HTML} (L1-5)`,
    `${PROFILE_MODELS} (L13-20)`,
    OWNER,
  ],
};
