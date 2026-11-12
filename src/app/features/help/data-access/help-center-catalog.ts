import { GenericIconName } from '@2026-p4-fe/ui';

/** Visual tone of a help guide tile, shared by cards and list rows. */
export type HelpGuideTone = 'blue' | 'green' | 'yellow' | 'red';

/** One guide of the help center catalog. */
export interface Guide {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: GenericIconName;
  readonly tone: HelpGuideTone;
  /** Route to open; prepared even when the screen does not exist yet. */
  readonly href: string;
}

/** Foreground/background pair for a tone. Values mirror the spec; tokens are preferred in CSS. */
export interface GuideTonePalette {
  readonly bg: string;
  readonly fg: string;
}

/** Single tone map shared by both views. */
export const GUIDE_TONE_PALETTES: Readonly<Record<HelpGuideTone, GuideTonePalette>> = {
  blue: { bg: '#DBEAFE', fg: '#1D4ED8' },
  green: { bg: '#DCFCE7', fg: '#15803D' },
  yellow: { bg: '#FEF3C7', fg: '#B45309' },
  red: { fg: '#B91C1C', bg: '#FEE2E2' },
};

/** Local catalog shown in the help center; replace `helpCenterGuides()` to read from an API. */
const GUIDES: readonly Guide[] = [
  {
    id: 'search-and-browse-posts',
    // i18n-exempt: spec-defined catalog text (single API replacement point)
    title: 'Cómo buscar y recorrer publicaciones',
    description:
      'Qué vas a lograr: encontrar preguntas de tu cohorte y ubicar las que ya tienen respuesta.', // i18n-exempt: spec-defined catalog text
    icon: 'search',
    tone: 'blue',
    href: '/help/search-and-browse-posts',
  },
  {
    id: 'ask-question-and-attach-files',
    // i18n-exempt: spec-defined catalog text (single API replacement point)
    title: 'Cómo hacer una pregunta y adjuntar archivos',
    description:
      'Qué vas a lograr: compartir una duda con tu cohorte, con código o capturas de respaldo.', // i18n-exempt: spec-defined catalog text
    icon: 'chat',
    tone: 'green',
    href: '/help/ask-question-and-attach-files',
  },
  {
    id: 'answer-comment-vote-and-accept',
    // i18n-exempt: spec-defined catalog text (single API replacement point)
    title: 'Cómo responder, comentar, votar y aceptar una respuesta',
    // i18n-exempt: spec-defined catalog text (single API replacement point)
    description: 'Qué vas a lograr: ayudar a tus compañeros y destacar las respuestas útiles.', // i18n-exempt: spec-defined catalog text
    icon: 'users',
    tone: 'yellow',
    href: '/help/answer-comment-vote-and-accept',
  },
  {
    id: 'report-inappropriate-content',
    // i18n-exempt: spec-defined catalog text (single API replacement point)
    title: 'Cómo reportar contenido inapropiado',
    description:
      'Qué vas a lograr: avisar a moderación cuando algo no respeta las normas de convivencia.', // i18n-exempt: spec-defined catalog text
    icon: 'alert',
    tone: 'red',
    href: '/help/report-inappropriate-content',
  },
];

/** Single replacement point for the catalog source. */
export function helpCenterGuides(): readonly Guide[] {
  return GUIDES;
}
