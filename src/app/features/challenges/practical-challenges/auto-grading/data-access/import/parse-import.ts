import { TestCard, TestCardScoring, TestCardVisibility } from '../cards/test-card.model';
import { MAX_WEIGHT } from '../totals/grading-totals';

export const MAX_IMPORT_SIZE_BYTES = 1024 * 1024; // 1 MB
export const MAX_TOTAL_TESTS = 100;

/**
 * A message for the person, as an i18n key plus its params. The parser never writes text: the
 * dialog translates the key, so the preview reads in the language of the app.
 */
export interface ImportMessage {
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

const message = (name: string, params?: Record<string, string | number>): ImportMessage => ({
  key: 'autoGrading.listTools.importErrors.' + name,
  ...(params ? { params } : {}),
});

export interface ImportRow {
  readonly rowNumber: number;
  readonly ref: string;
  readonly name: string;
  readonly className: string;
  readonly methods: readonly string[];
  readonly points: number;
  readonly scoring: TestCardScoring;
  readonly visibility: TestCardVisibility;
  readonly existingCardUid: string | null;
  readonly existingCardName: string | null;
  readonly errors: readonly ImportMessage[];
}

export interface ImportParseResult {
  readonly rows: readonly ImportRow[];
  readonly parseError: ImportMessage | null;
  readonly validCount: number;
  readonly newCount: number;
  readonly updateCount: number;
  readonly errorCount: number;
}

const SCORING_MAP: Record<string, TestCardScoring> = {
  proporcional: 'proportional',
  proportional: 'proportional',
  todo_o_nada: 'all_or_nothing',
  all_or_nothing: 'all_or_nothing',
  all: 'all_or_nothing',
};

const VISIBILITY_MAP: Record<string, TestCardVisibility> = {
  detalle: 'tests',
  detail: 'tests',
  tests: 'tests',
  estado: 'status',
  status: 'status',
  puntaje: 'score',
  score: 'score',
};

function toSafeString(val: unknown): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  return '';
}

/**
 * Parses a single CSV line honoring double quotes and escaped quotes.
 *
 * @param line line string
 * @returns array of string values
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

type RawImportRow = Record<string, unknown>;

/**
 * Says where a JSON text breaks. Engines word their errors differently (and in English), so only
 * the position is taken from them and the text is the dictionary's.
 *
 * @param err what `JSON.parse` threw
 * @param text the text that was parsed, as it was read
 * @returns the message with line and column, or without them when the engine gave no position
 */
function jsonError(err: unknown, text: string): ImportMessage {
  const detail = err instanceof Error ? err.message : '';
  const source = text.replace(/^\uFEFF/, '');
  const skipped = source.length - source.trimStart().length;
  const offset = /position (\d+)/.exec(detail);
  if (offset) {
    const lines = source.slice(0, skipped + Number(offset[1])).split(/\r?\n/);
    return message('jsonInvalid', {
      line: lines.length,
      column: lines[lines.length - 1].length + 1,
    });
  }
  const place = /line (\d+) column (\d+)/.exec(detail);
  if (place) {
    const skippedLines = source.slice(0, skipped).split(/\r?\n/).length - 1;
    return message('jsonInvalid', {
      line: Number(place[1]) + skippedLines,
      column: Number(place[2]),
    });
  }
  return message('jsonInvalidNoPosition');
}

function parseRawRows(text: string): { rows: RawImportRow[]; error: ImportMessage | null } {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { rows: [], error: message('fileEmpty') };
  }
  if (trimmed.includes('\0')) {
    return { rows: [], error: message('notText') };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return {
        rows: [],
        error: jsonError(err, text),
      };
    }

    let rawItems: unknown[];
    if (Array.isArray(parsed)) {
      rawItems = parsed;
    } else if (parsed && typeof parsed === 'object' && 'pruebas' in parsed) {
      if (Array.isArray(parsed.pruebas)) {
        rawItems = parsed.pruebas;
      } else {
        return {
          rows: [],
          error: message('wrongShape'),
        };
      }
    } else {
      return {
        rows: [],
        error: message('wrongShape'),
      };
    }

    if (rawItems.length === 0) {
      return { rows: [], error: message('noTests') };
    }
    const rows: RawImportRow[] = rawItems.map(item =>
      item && typeof item === 'object' ? (item as RawImportRow) : {},
    );
    return { rows, error: null };
  }

  const lines = trimmed.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length === 0) {
    return { rows: [], error: message('fileEmpty') };
  }

  const headerColumns = parseCsvLine(lines[0]).map(col => col.toLowerCase());
  if (!headerColumns.includes('nombre') && !headerColumns.includes('name')) {
    return { rows: [], error: message('csvNoNameColumn') };
  }

  const rows: RawImportRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const obj: Record<string, string> = {};
    for (let c = 0; c < headerColumns.length; c++) {
      obj[headerColumns[c]] = values[c] ?? '';
    }
    rows.push(obj);
  }

  if (rows.length === 0) {
    return { rows: [], error: message('noTests') };
  }
  return { rows, error: null };
}

/**
 * Methods a test grades. A whole-class test lists none: it grades every method its class has.
 *
 * @param card existing test
 * @param availableClasses map of class names to their declared method names
 * @returns the methods the card claims
 */
function methodsOf(
  card: TestCard,
  availableClasses: Readonly<Record<string, readonly string[]>>,
): readonly string[] {
  if (card.methods.length > 0 || !Object.hasOwn(availableClasses, card.className)) {
    return card.methods;
  }
  return availableClasses[card.className];
}

/**
 * Parses and validates test import text in JSON or CSV format.
 *
 * @param text raw file content
 * @param availableClasses map of class names to their declared method names
 * @param existingCards cards already loaded in the store
 * @param classLabel label used for the class selector (e.g. 'Clase de test' or 'Archivo de tests')
 * @returns parsed rows and summary counts
 */
export function parseImportText(
  text: string,
  availableClasses: Readonly<Record<string, readonly string[]>>,
  existingCards: readonly TestCard[],
  classLabel = 'Clase de test',
): ImportParseResult {
  const { rows: rawRows, error } = parseRawRows(text);
  if (error !== null) {
    return {
      rows: [],
      parseError: error,
      validCount: 0,
      newCount: 0,
      updateCount: 0,
      errorCount: 0,
    };
  }

  const seenRefs = new Set<string>();
  const parsedRows: ImportRow[] = [];

  for (let index = 0; index < rawRows.length; index++) {
    const raw = rawRows[index];
    const errors: ImportMessage[] = [];

    const name = toSafeString(raw['nombre'] ?? raw['name']);
    if (!name) {
      errors.push(message('missingName'));
    }

    const rawPoints = raw['puntos'] ?? raw['points'];
    const pointsNum =
      rawPoints === '' || rawPoints === null || rawPoints === undefined ? NaN : Number(rawPoints);
    if (
      !Number.isFinite(pointsNum) ||
      Math.abs(pointsNum * 100 - Math.round(pointsNum * 100)) > 1e-6 ||
      pointsNum < 1 ||
      pointsNum > MAX_WEIGHT
    ) {
      errors.push(message('badPoints'));
    }

    const rawScoring = toSafeString(
      raw['puntaje'] ?? raw['scoring'] ?? 'proporcional',
    ).toLowerCase();
    const scoring = SCORING_MAP[rawScoring];
    if (!scoring) {
      errors.push(message('badScoring'));
    }

    const rawVis = toSafeString(raw['visibilidad'] ?? raw['visibility'] ?? 'detalle').toLowerCase();
    const visibility = VISIBILITY_MAP[rawVis];
    if (!visibility) {
      errors.push(message('badVisibility'));
    }

    let rawMethods = raw['metodos'] ?? raw['methods'];
    if (typeof rawMethods === 'string') {
      rawMethods = rawMethods.split(/[;,]/);
    }
    const methods = Array.isArray(rawMethods)
      ? (rawMethods as unknown[]).map(m => toSafeString(m)).filter(m => m.length > 0)
      : [];

    const className = toSafeString(
      raw['clase'] ?? raw['className'] ?? raw['classname'] ?? raw['class'],
    );
    // Own keys only: a class called `constructor` or `__proto__` must not read from the prototype.
    const knownMethods = Object.hasOwn(availableClasses, className)
      ? availableClasses[className]
      : undefined;
    if (!knownMethods) {
      errors.push(message('classMissing', { classLabel, className: className || '—' }));
    } else {
      if (methods.length === 0) {
        errors.push(message('missingMethods'));
      } else {
        const badMethods = methods.filter(m => !knownMethods.includes(m));
        if (badMethods.length > 0) {
          errors.push(message('unknownMethods', { className, methods: badMethods.join(', ') }));
        }
      }
    }

    const ref = toSafeString(raw['ref']);
    if (ref) {
      if (seenRefs.has(ref)) {
        errors.push(message('repeatedRef', { ref }));
      } else {
        seenRefs.add(ref);
      }
    }

    const existing = ref
      ? existingCards.find(c => (c.ref !== undefined && c.ref === ref) || c.id === ref)
      : null;

    parsedRows.push({
      rowNumber: index + 1,
      ref,
      name,
      className,
      methods,
      points: Number.isFinite(pointsNum) ? pointsNum : 0,
      scoring: scoring ?? 'proportional',
      visibility: visibility ?? 'tests',
      existingCardUid: existing?.uid ?? null,
      existingCardName: existing?.name ?? null,
      errors,
    });
  }

  // Overlap pass: A method can belong to only one test
  const claimed = new Map<string, string>();
  for (const card of existingCards) {
    for (const method of methodsOf(card, availableClasses)) {
      claimed.set(`${card.className}|${method}`, card.name);
    }
  }

  for (const row of parsedRows) {
    if (row.errors.length > 0) {
      continue;
    }
    if (row.existingCardUid) {
      const existing = existingCards.find(c => c.uid === row.existingCardUid);
      if (existing) {
        for (const method of methodsOf(existing, availableClasses)) {
          claimed.delete(`${existing.className}|${method}`);
        }
      }
    }

    const clashingMethods = row.methods.filter(method => claimed.has(`${row.className}|${method}`));
    if (clashingMethods.length > 0) {
      const existingOwner = claimed.get(`${row.className}|${clashingMethods[0]}`);
      (row.errors as ImportMessage[]).push(
        existingOwner === undefined
          ? message('overlapsUnknown', { methods: clashingMethods.join(', ') })
          : message('overlaps', { owner: existingOwner, methods: clashingMethods.join(', ') }),
      );
    } else {
      for (const method of row.methods) {
        claimed.set(`${row.className}|${method}`, row.name);
      }
    }
  }

  const validRows = parsedRows.filter(row => row.errors.length === 0);
  const newCount = validRows.filter(row => !row.existingCardUid).length;
  const updateCount = validRows.filter(row => row.existingCardUid !== null).length;

  let parseError: ImportMessage | null = null;
  if (existingCards.length + newCount > MAX_TOTAL_TESTS) {
    parseError = message('tooMany', {
      total: existingCards.length + newCount,
      max: MAX_TOTAL_TESTS,
    });
  }

  return {
    rows: parsedRows,
    parseError,
    validCount: validRows.length,
    newCount,
    updateCount,
    errorCount: parsedRows.length - validRows.length,
  };
}

/**
 * Generates sample JSON template text for test imports.
 *
 * @param availableClasses map of repository classes to their methods
 * @returns JSON string
 */
export function generateSampleJson(
  availableClasses: Readonly<Record<string, readonly string[]>>,
): string {
  const entries = Object.entries(availableClasses);
  const [first, second] = entries;
  const firstClass = first?.[0] ?? 'SumaTest';
  const firstMethods = first?.[1]?.slice(0, 2) ?? ['testUno', 'testDos'];
  const secondClass = second?.[0] ?? firstClass;
  const secondMethods = second?.[1]?.slice(0, 1) ?? ['testTres'];

  return JSON.stringify(
    {
      pruebas: [
        {
          ref: 'suma-basica',
          nombre: 'Suma básica',
          clase: firstClass,
          metodos: firstMethods,
          puntos: 25,
          puntaje: 'proporcional',
          visibilidad: 'detalle',
        },
        {
          nombre: 'Otra prueba',
          clase: secondClass,
          metodos: secondMethods,
          puntos: 25,
          puntaje: 'todo_o_nada',
          visibilidad: 'estado',
        },
      ],
    },
    null,
    2,
  );
}

/**
 * Generates sample CSV template text for test imports.
 *
 * @param availableClasses map of repository classes to their methods
 * @returns CSV string
 */
export function generateSampleCsv(
  availableClasses: Readonly<Record<string, readonly string[]>>,
): string {
  const entries = Object.entries(availableClasses);
  const [first, second] = entries;
  const firstClass = first?.[0] ?? 'SumaTest';
  const firstMethods = first?.[1]?.slice(0, 2) ?? ['testUno', 'testDos'];
  const secondClass = second?.[0] ?? firstClass;
  const secondMethods = second?.[1]?.slice(0, 1) ?? ['testTres'];

  return [
    'ref,nombre,clase,metodos,puntos,puntaje,visibilidad',
    `suma-basica,Suma básica,${firstClass},${firstMethods.join(';')},25,proporcional,detalle`,
    `,Otra prueba,${secondClass},${secondMethods.join(';')},25,todo_o_nada,estado`,
    '',
  ].join('\n');
}
