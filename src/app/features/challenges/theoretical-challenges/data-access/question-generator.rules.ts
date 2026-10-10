import { HttpErrorResponse } from '@angular/common/http';

import {
  DifficultyPercent,
  GenerationDocumentReference,
  GenerationMaterialDocument,
  GenerationRequestPayload,
  GeneratorProblem,
  TypePercent,
} from './question-generator.models';

/** Fewest questions a request may ask for. */
export const MIN_QUESTIONS = 1;
/** Most questions a request may ask for (`llm.generator.*` default). */
export const MAX_QUESTIONS = 30;
/** Most documents a request may use. */
export const MAX_DOCUMENTS = 5;
/** Longest focus topic llm-service accepts. */
export const FOCUS_TOPIC_MAX_LENGTH = 200;
/** Longest instructions llm-service accepts. */
export const INSTRUCTIONS_MAX_LENGTH = 1000;
/** Every split, by type and by difficulty, adds up to this. */
export const FULL_PERCENT = 100;

/** Wait between status checks during the first minute. */
export const POLL_FAST_MS = 3_000;
/** Wait between status checks after the first minute. */
export const POLL_SLOW_MS = 10_000;
/** How long the fast checks last. */
export const POLL_FAST_WINDOW_MS = 60_000;

/** One document chosen in the form, with the page range typed by the professor. */
export interface GenerationFormDocument {
  documentId: string;
  pageFrom: number | null;
  pageTo: number | null;
}

/** Everything the professor fills in before asking for a generation. */
export interface GenerationFormValue {
  totalQuestions: number;
  typePercent: TypePercent;
  difficultyPercent: DifficultyPercent;
  documents: GenerationFormDocument[];
  focusTopic: string;
  instructions: string;
}

/** Field of the form an error message belongs to. */
export type GenerationFormField =
  | 'totalQuestions'
  | 'typePercent'
  | 'difficultyPercent'
  | 'documents'
  | 'focusTopic'
  | 'instructions';

/** Messages of the invalid fields; an empty object means the form can be sent. */
export type GenerationFormErrors = Partial<Record<GenerationFormField, string>>;

/** The split the form starts with: a mix most professors keep. */
export const DEFAULT_GENERATION_FORM: GenerationFormValue = {
  totalQuestions: 10,
  typePercent: { multipleChoice: 50, trueFalse: 20, singleWord: 10, essay: 20 },
  difficultyPercent: { easy: 30, medium: 50, hard: 20 },
  documents: [],
  focusTopic: '',
  instructions: '',
};

const isWholePercent = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= FULL_PERCENT;

/**
 * Checks a split by type or by difficulty.
 * @param split the percentage of each part
 * @param what what the split is about, for the message ("tipo", "dificultad")
 * @returns the message to show, or undefined when it is valid
 */
const splitError = (split: object, what: string): string | undefined => {
  const values = Object.values(split) as number[];
  if (!values.every(isWholePercent)) {
    return `Cada porcentaje por ${what} tiene que ser un número entero entre 0 y 100.`;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total === FULL_PERCENT
    ? undefined
    : `El reparto por ${what} tiene que sumar 100 %. Ahora suma ${total} %.`;
};

/**
 * Checks the chosen documents against the course material.
 * @param documents the documents chosen in the form
 * @param material the documents the generator can read
 * @returns the message to show, or undefined when they are valid
 */
const documentsError = (
  documents: GenerationFormDocument[],
  material: GenerationMaterialDocument[],
): string | undefined => {
  if (documents.length === 0) {
    return 'Elegí al menos un documento del material del curso.';
  }
  if (documents.length > MAX_DOCUMENTS) {
    return `Podés elegir hasta ${MAX_DOCUMENTS} documentos por pedido.`;
  }
  const ids = documents.map(document => document.documentId);
  if (new Set(ids).size !== ids.length) {
    return 'Elegiste el mismo documento más de una vez.';
  }
  for (const chosen of documents) {
    const known = material.find(document => document.id === chosen.documentId);
    if (!known) {
      return 'Uno de los documentos ya no está disponible. Volvé a elegir el material.';
    }
    const { pageFrom, pageTo } = chosen;
    const outOfRange = (page: number | null): boolean =>
      page !== null && (!Number.isInteger(page) || page < 1 || page > known.pageCount);
    if (outOfRange(pageFrom) || outOfRange(pageTo)) {
      return `En "${known.name}", las páginas van de 1 a ${known.pageCount}.`;
    }
    if (pageFrom !== null && pageTo !== null && pageFrom > pageTo) {
      return `En "${known.name}", la página inicial no puede ser mayor que la final.`;
    }
  }
  return undefined;
};

/**
 * Checks the form before sending it, so a request is not spent on a 400.
 * llm-service validates again; its answer is the final word.
 * @param value what the professor filled in
 * @param material the documents the generator can read for the cohort
 * @returns the message of each invalid field
 */
export const validateGenerationForm = (
  value: GenerationFormValue,
  material: GenerationMaterialDocument[],
): GenerationFormErrors => {
  const errors: GenerationFormErrors = {};
  const total = value.totalQuestions;
  if (!Number.isInteger(total) || total < MIN_QUESTIONS || total > MAX_QUESTIONS) {
    errors.totalQuestions = `Pedí entre ${MIN_QUESTIONS} y ${MAX_QUESTIONS} preguntas.`;
  }
  const typeError = splitError(value.typePercent, 'tipo');
  if (typeError) {
    errors.typePercent = typeError;
  }
  const difficultyError = splitError(value.difficultyPercent, 'dificultad');
  if (difficultyError) {
    errors.difficultyPercent = difficultyError;
  }
  const documentError = documentsError(value.documents, material);
  if (documentError) {
    errors.documents = documentError;
  }
  if (value.focusTopic.trim().length > FOCUS_TOPIC_MAX_LENGTH) {
    errors.focusTopic = `El tema de foco admite hasta ${FOCUS_TOPIC_MAX_LENGTH} caracteres.`;
  }
  if (value.instructions.trim().length > INSTRUCTIONS_MAX_LENGTH) {
    errors.instructions = `Las indicaciones admiten hasta ${INSTRUCTIONS_MAX_LENGTH} caracteres.`;
  }
  return errors;
};

/**
 * Turns a valid form into the body of E1. Empty optional fields are left out,
 * so they do not travel as empty strings.
 * @param value a form that passed {@link validateGenerationForm}
 * @returns the request body
 */
export const toGenerationPayload = (value: GenerationFormValue): GenerationRequestPayload => {
  const documents = value.documents.map(({ documentId, pageFrom, pageTo }) => {
    const reference: GenerationDocumentReference = { documentId };
    if (pageFrom !== null) {
      reference.pageFrom = pageFrom;
    }
    if (pageTo !== null) {
      reference.pageTo = pageTo;
    }
    return reference;
  });
  const payload: GenerationRequestPayload = {
    kind: 'THEORY',
    totalQuestions: value.totalQuestions,
    typePercent: { ...value.typePercent },
    difficultyPercent: { ...value.difficultyPercent },
    documents,
  };
  const focusTopic = value.focusTopic.trim();
  if (focusTopic) {
    payload.focusTopic = focusTopic;
  }
  const instructions = value.instructions.trim();
  if (instructions) {
    payload.instructions = instructions;
  }
  return payload;
};

/**
 * How long to wait before checking a request again: every 3 s for a minute,
 * then every 10 s, so a slow generation does not flood the service.
 * @param elapsedMs time since the professor started following the request
 * @returns the wait in milliseconds
 */
export const nextPollDelay = (elapsedMs: number): number =>
  elapsedMs < POLL_FAST_WINDOW_MS ? POLL_FAST_MS : POLL_SLOW_MS;

/** Message for the professor when a request ends in `FAILED`, by `failure_code`. */
export const failureMessage = (failureCode: string | undefined): string => {
  switch (failureCode) {
    case 'INSUFFICIENT_MATERIAL':
      return (
        'El material elegido no alcanzó para todas las preguntas, o ya se usó en preguntas ' +
        'aprobadas. Probá con más documentos o más páginas.'
      );
    case 'INVALID_REQUEST':
      return 'El generador no pudo usar este pedido. Revisá el reparto y el material, y armá uno nuevo.';
    case 'ATTEMPTS_EXHAUSTED':
      return 'El generador lo intentó varias veces y no pudo terminar. Probá de nuevo más tarde.';
    default:
      return 'No se pudieron generar las preguntas. Probá de nuevo con un pedido nuevo.';
  }
};

/**
 * Says a wait in words.
 * @param seconds the wait in seconds
 * @returns "N h M min", "M min" or "menos de un minuto"
 */
export const formatWait = (seconds: number): string => {
  const minutes = Math.ceil(seconds / 60);
  if (minutes <= 1) {
    return seconds < 60 ? 'menos de un minuto' : '1 min';
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${minutes} min`;
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

/** What the page shows after a failed call to the generator. */
export interface GeneratorErrorView {
  message: string;
  /** Field messages of a `400 validation_error`. */
  violations: string[];
  /** Whether the same action can be retried as is. */
  retryable: boolean;
}

const problemOf = (error: HttpErrorResponse): GeneratorProblem =>
  error.error !== null && typeof error.error === 'object' ? (error.error as GeneratorProblem) : {};

const retryAfterSeconds = (
  error: HttpErrorResponse,
  problem: GeneratorProblem,
): number | undefined => {
  if (typeof problem.retryAfter === 'number') {
    return problem.retryAfter;
  }
  const header = Number(error.headers?.get('Retry-After'));
  return Number.isFinite(header) && header > 0 ? header : undefined;
};

/**
 * Explains a failed call to the generator, deciding by `status` and `error`
 * (contract with Tema 07, section 6), never by `detail`.
 * @param error what the call failed with
 * @returns the message, the field violations and whether it can be retried
 */
export const describeGeneratorError = (error: unknown): GeneratorErrorView => {
  if (!(error instanceof HttpErrorResponse)) {
    return { message: 'Algo salió mal. Probá de nuevo.', violations: [], retryable: true };
  }
  const problem = problemOf(error);
  const view = (message: string, retryable = false): GeneratorErrorView => ({
    message,
    violations: problem.violations ?? [],
    retryable,
  });
  switch (error.status) {
    case 0:
      return view('No hay conexión con el generador. Revisá tu conexión y probá de nuevo.', true);
    case 400:
      return view('El generador rechazó el pedido. Revisá los datos marcados.');
    case 401:
      return view('Tu sesión venció. Volvé a iniciar sesión para usar el generador.');
    case 403:
      return view('No sos profesor de este curso, así que no podés generar preguntas para él.');
    case 404:
      return view('El pedido no existe o no es tuyo.');
    case 422:
      return view('Este envío ya se usó con otros datos. Volvé a enviar el formulario.', true);
    case 429: {
      if (problem.error === 'budget_exceeded') {
        return view('El generador no tiene presupuesto disponible ahora. Probá más tarde.');
      }
      const wait = retryAfterSeconds(error, problem);
      return view(
        wait === undefined
          ? 'Llegaste al tope de pedidos de hoy en este curso.'
          : `Llegaste al tope de pedidos de hoy en este curso. Podés volver a pedir en ${formatWait(wait)}.`,
      );
    }
    case 503:
      return view('El generador no está disponible ahora. Probá de nuevo en unos minutos.', true);
    case 504:
      return view(
        'El generador tardó demasiado en responder. Revisá tus pedidos antes de reintentar.',
        true,
      );
    default:
      return view('El generador no pudo responder. Probá de nuevo en unos minutos.', true);
  }
};
