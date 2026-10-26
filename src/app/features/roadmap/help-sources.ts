import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { ROADMAP_HELP_TOPICS } from './help-topics';

/** Front rule of the "Editar preguntas" action, at the commit it was checked against. */
const FRONT_RULE =
  '2026-PIV-TPI-FE@6a0b962cd:src/app/features/challenges/utils/quiz-edit-availability.util.ts (L6-8, L17-19)';

/** Texts the quiz editor and the catalog already show to the professor about attempts and archiving. */
const FRONT_TEXTS =
  '2026-PIV-TPI-FE@6a0b962cd:src/assets/i18n/es.json (myQuiz.edit.attempts L4742, teacherCatalog.quizEdit.archived L2932)';

/** Contract of the service that stores the quizzes: editing creates a new version. */
const BACK_CONTRACT =
  'tpi-theoristcal-challenge@f6f3b73c:src/main/java/ar/edu/utn/frc/tup/p4/controllers/ContentController.java (PUT /contents/{contentId}, edit)';

/** Checked by running the real service: editing a quiz with one open and one submitted attempt. */
const RUN =
  'verified by running tpi-theoristcal-challenge develop locally, 2026-10-26: PUT /contents/{id} answered 200 with a new content_id, the open attempt kept the old questions and a new attempt got the new ones';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Facundo Guzman (Group 04, Theoretical challenges), 2026-10-26';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `ROADMAP_HELP_TOPICS` and each entry for at least one source: a help without evidence does not
 * compile.
 */
export const ROADMAP_HELP_SOURCES: Readonly<Record<keyof typeof ROADMAP_HELP_TOPICS, HelpSources>> =
  {
    editQuestions: [FRONT_RULE, FRONT_TEXTS, BACK_CONTRACT, RUN, OWNER],
  };
