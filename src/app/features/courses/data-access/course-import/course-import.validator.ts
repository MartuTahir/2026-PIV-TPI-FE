import {
  COURSE_IMPORT_ENUM_VALUES,
  COURSE_IMPORT_STACKS,
  COURSE_IMPORT_TECHNOLOGIES,
  CourseImportEnumName,
} from './course-import.aliases';
import {
  COURSE_IMPORT_FORMAT,
  COURSE_IMPORT_LIMITS,
  COURSE_IMPORT_TEXT_LIMITS,
  CourseImportDocument,
  CourseImportIssue,
  CourseImportIssueCode,
  MIN_SECTION_NAME_LENGTH,
} from './course-import.schema';

/** Maps a canonical path (`units[0].name`) to the path the teacher wrote (`unidades[0].nombre`). */
export type CourseImportPathOf = (canonicalPath: string) => string;

type Params = Readonly<Record<string, string | number>>;
type Obj = Record<string, unknown>;

<<<<<<< HEAD
/**
 * Real HTML only: known tags, comments and doctype. Generic types in code statements
 * (`List<String>`, `Map<K, V>`) and comparisons (`a<b`) must stay valid plain text.
 */
const HTML_PATTERN =
  /<!--|<!doctype|<\/?(?:a|abbr|b|blockquote|body|br|button|code|div|em|embed|form|h[1-6]|head|hr|html|i|iframe|img|input|li|link|meta|object|ol|p|pre|script|select|small|span|strong|style|sub|sup|svg|table|tbody|td|textarea|th|thead|tr|u|ul|video)(?:\s[^>]*)?\/?>/i;
=======
/** Known HTML tag names. Generic type names in code (`List<Object>`) must not match them alone. */
const HTML_TAG_NAMES =
  'a|abbr|b|blockquote|body|br|button|code|div|em|embed|form|h[1-6]|head|hr|html|i|iframe|img|input|li|link|meta|object|ol|p|pre|script|select|small|span|strong|style|sub|sup|svg|table|tbody|td|textarea|th|thead|tr|u|ul|video';
/** Comment or doctype: always HTML. */
const HTML_COMMENT_OR_DOCTYPE = /<!--|<!doctype/i;
/** A closing tag, anywhere. */
const HTML_CLOSING_TAG = new RegExp(`<\\/(?:${HTML_TAG_NAMES})\\s*>`, 'i');
/** An opening tag with attributes, or a self-closing tag, anywhere. */
const HTML_TAG_WITH_ATTRIBUTES = new RegExp(`<(?:${HTML_TAG_NAMES})(?:\\s[^>]*|\\s*\\/)>`, 'i');
/** A bare tag not preceded by an identifier character, in any case (`<Script>`, `<B>`). */
const HTML_BARE_TAG_AFTER_NON_IDENTIFIER = new RegExp(`(?<![\\w$])<(?:${HTML_TAG_NAMES})>`, 'i');
/** A bare tag right after an identifier character (`x<script>`): only the lower case name counts. */
const HTML_BARE_LOWERCASE_TAG_AFTER_IDENTIFIER = new RegExp(`(?<=[\\w$])<(?:${HTML_TAG_NAMES})>`);
/** Longest URL in characters, as the backend persists it. */
const MAX_URL_LENGTH = 2048;

/**
 * True when the text carries HTML: a comment or doctype, a closing tag, a tag with attributes or a
 * self-closing tag, or a bare tag. A bare `<Tag>` right after an identifier character is generic
 * syntax (`List<Object>`, `Optional<Button>`) unless its name is lower case (`List<object>`).
 * The backend applies the same rules.
 */
export function containsHtml(text: string): boolean {
  return (
    HTML_COMMENT_OR_DOCTYPE.test(text) ||
    HTML_CLOSING_TAG.test(text) ||
    HTML_TAG_WITH_ATTRIBUTES.test(text) ||
    HTML_BARE_TAG_AFTER_NON_IDENTIFIER.test(text) ||
    HTML_BARE_LOWERCASE_TAG_AFTER_IDENTIFIER.test(text)
  );
}

/**
 * True when the text holds a control character other than tab, line feed or carriage return, or an
 * unpaired UTF-16 surrogate: text the backend and the database refuse. Valid surrogate pairs (emoji)
 * are fine. A loop over the code units, so no control character needs a regex escape.
 */
export function hasInvalidCharacters(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x20) {
      if (code !== 0x09 && code !== 0x0a && code !== 0x0d) return true;
    } else if (code === 0x7f) {
      return true;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

/** Minimum options of a multiple choice question. */
const MIN_OPTIONS = 2;
/** Largest count the limits allow, per kind of element counted across the whole course. */
const COUNT_LIMITS = {
  sections: COURSE_IMPORT_LIMITS.maxSections,
  materials: COURSE_IMPORT_LIMITS.maxMaterials,
  challenges: COURSE_IMPORT_LIMITS.maxChallenges,
  questions: COURSE_IMPORT_LIMITS.maxQuestions,
} as const;
type CountedKind = keyof typeof COUNT_LIMITS;

>>>>>>> origin/develop
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Languages a practical challenge may have a frontend with (the backend's catalog). */
const FRONTEND_LANGUAGES: readonly string[] = ['JAVA', 'CSHARP'];
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const GITHUB_HOSTS: readonly string[] = ['github.com', 'www.github.com'];
<<<<<<< HEAD
const MAX_SECTIONS_TOTAL = COURSE_IMPORT_LIMITS.maxSections;
=======
>>>>>>> origin/develop

export const isPlainObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Path of a key inside an object; the root object has an empty path. */
export const childPath = (parent: string, key: string): string =>
  parent ? `${parent}.${key}` : key;

/** Path of an item inside an array. */
export const itemPath = (parent: string, index: number): string => `${parent}[${index}]`;

<<<<<<< HEAD
=======
/** Time zone the backend computes "today" in, for the cohort start date. */
const TODAY_TIME_ZONE = 'America/Argentina/Cordoba';

/**
 * Today's calendar date in Cordoba, as UTC milliseconds the way `date` reads a YYYY-MM-DD value.
 * The browser's own zone does not matter: a teacher elsewhere gets the same "today" as the backend.
 */
function cordobaToday(): number {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: TODAY_TIME_ZONE });
  const [year, month, day] = formatter.format(new Date()).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

>>>>>>> origin/develop
/**
 * Checks a canonical import document and returns every problem. The input may be a document the
 * normalizer built from malformed JSON, so every field is checked at runtime, whatever its type.
 * Issue paths go through `pathOf`, which the parser uses to return the teacher's own keys.
<<<<<<< HEAD
=======
 * `today` is injectable for specs; it defaults to today in Cordoba.
>>>>>>> origin/develop
 */
export function validateCourseImport(
  doc: CourseImportDocument,
  pathOf: CourseImportPathOf = path => path,
<<<<<<< HEAD
): CourseImportIssue[] {
  const validation = new CourseImportValidation(pathOf);
=======
  today: number = cordobaToday(),
): CourseImportIssue[] {
  const validation = new CourseImportValidation(pathOf, today);
>>>>>>> origin/develop
  validation.document(doc);
  return validation.issues;
}

interface TextRule {
  readonly required?: boolean;
  readonly max: number;
  readonly min?: number;
}

interface NumberRule {
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
}

class CourseImportValidation {
  readonly issues: CourseImportIssue[] = [];
  private readonly refs = new Set<string>();
  private readonly pathOf: CourseImportPathOf;
<<<<<<< HEAD

  constructor(pathOf: CourseImportPathOf) {
    this.pathOf = pathOf;
=======
  /** Today, as the UTC milliseconds of its calendar date, to compare the cohort start with. */
  private readonly today: number;

  constructor(pathOf: CourseImportPathOf, today: number) {
    this.pathOf = pathOf;
    this.today = today;
>>>>>>> origin/develop
  }

  document(raw: unknown): void {
    if (!isPlainObject(raw)) {
      this.report('', 'INVALID_TYPE');
      return;
    }
    this.format(raw['format']);
    const subject = this.requiredObject('subject', raw['subject']);
    if (subject) this.subject(subject);
    const cohort = this.requiredObject('cohort', raw['cohort']);
    if (cohort) this.cohort(cohort);
<<<<<<< HEAD
    const units = this.array('units', raw['units'], true) ?? [];
=======
    // A course with no units is valid: a missing `units` key is an empty list.
    const units = this.array('units', raw['units'], false) ?? [];
>>>>>>> origin/develop
    this.totals(units);
    units.forEach((unit, index) => this.unit(unit, itemPath('units', index)));
  }

<<<<<<< HEAD
=======
  /** A DATE_ORDER issue names the related field, in the teacher's keys, that the value must follow. */
  private dateOrder(path: string, relatedPath: string): void {
    this.report(path, 'DATE_ORDER', { field: this.pathOf(relatedPath) });
  }

>>>>>>> origin/develop
  private report(path: string, code: CourseImportIssueCode, params?: Params): void {
    const issue: CourseImportIssue = params
      ? { path: this.pathOf(path), code, params }
      : { path: this.pathOf(path), code };
    this.issues.push(issue);
  }

  private format(value: unknown): void {
    if (value === undefined) this.report('format', 'REQUIRED');
    else if (value !== COURSE_IMPORT_FORMAT) this.report('format', 'UNSUPPORTED_FORMAT');
  }

  private requiredObject(path: string, value: unknown): Obj | undefined {
    if (value === undefined) {
      this.report(path, 'REQUIRED');
      return undefined;
    }
    return this.object(path, value);
  }

  /** Reports a value that is not an object and returns the object otherwise. */
  private object(path: string, value: unknown): Obj | undefined {
    if (isPlainObject(value)) return value;
    this.report(path, 'INVALID_TYPE');
    return undefined;
  }

  private array(path: string, value: unknown, required: boolean): unknown[] | undefined {
    if (value === undefined) {
      if (required) this.report(path, 'REQUIRED');
      return undefined;
    }
    if (Array.isArray(value)) return value as unknown[];
    this.report(path, 'INVALID_TYPE');
    return undefined;
  }

  private text(path: string, value: unknown, rule: TextRule): void {
    if (value === undefined) {
      if (rule.required) this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return;
    }
    const trimmed = value.trim();
    if (trimmed === '') {
<<<<<<< HEAD
      if (rule.required) this.report(path, 'REQUIRED');
=======
      if (rule.required) this.report(path, 'BLANK');
      return;
    }
    if (hasInvalidCharacters(value)) {
      this.report(path, 'INVALID_CHARACTERS');
>>>>>>> origin/develop
      return;
    }
    if (value.length > rule.max) this.report(path, 'TOO_LONG', { max: rule.max });
    if (rule.min !== undefined && trimmed.length < rule.min) {
      this.report(path, 'TOO_SHORT', { min: rule.min });
    }
<<<<<<< HEAD
    if (HTML_PATTERN.test(value)) this.report(path, 'HTML_NOT_ALLOWED');
=======
    if (containsHtml(value)) this.report(path, 'HTML_NOT_ALLOWED');
>>>>>>> origin/develop
  }

  private flag(path: string, value: unknown, required: boolean): void {
    if (value === undefined) {
      if (required) this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'boolean') this.report(path, 'INVALID_TYPE');
  }

  private number(path: string, value: unknown, rule: NumberRule): void {
    if (value === undefined) {
      if (rule.required) this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.report(path, 'INVALID_TYPE');
      return;
    }
<<<<<<< HEAD
    const outOfRange =
      (rule.integer === true && !Number.isInteger(value)) ||
      (rule.min !== undefined && value < rule.min) ||
      (rule.max !== undefined && value > rule.max);
=======
    if (rule.integer === true && !Number.isInteger(value)) {
      this.report(path, 'NOT_INTEGER');
      return;
    }
    const outOfRange =
      (rule.min !== undefined && value < rule.min) || (rule.max !== undefined && value > rule.max);
>>>>>>> origin/develop
    if (!outOfRange) return;
    const params: Record<string, number> = {};
    if (rule.min !== undefined) params['min'] = rule.min;
    if (rule.max !== undefined) params['max'] = rule.max;
    this.report(path, 'OUT_OF_RANGE', params);
  }

  private enumValue(
    path: string,
    value: unknown,
    name: CourseImportEnumName,
    required: boolean,
  ): void {
    if (value === undefined) {
      if (required) this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return;
    }
    if (!COURSE_IMPORT_ENUM_VALUES[name].includes(value)) {
      this.report(path, 'INVALID_ENUM', { value });
    }
  }

  private ref(path: string, value: unknown): void {
    if (value === undefined) {
      this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return;
    }
<<<<<<< HEAD
=======
    if (hasInvalidCharacters(value)) {
      this.report(path, 'INVALID_CHARACTERS');
      return;
    }
>>>>>>> origin/develop
    if (!COURSE_IMPORT_LIMITS.refPattern.test(value)) {
      this.report(path, 'INVALID_REF');
      return;
    }
<<<<<<< HEAD
    if (this.refs.has(value)) {
      this.report(path, 'DUPLICATE_REF');
      return;
    }
    this.refs.add(value);
=======
    // Refs are compared without case: `u1` and `U1` are the same reference.
    const key = value.toLowerCase();
    if (this.refs.has(key)) {
      this.report(path, 'DUPLICATE_REF');
      return;
    }
    this.refs.add(key);
>>>>>>> origin/develop
  }

  /** Epoch milliseconds of a real calendar date, or undefined when the date is not valid. */
  private date(path: string, value: unknown, required: boolean): number | undefined {
    if (value === undefined) {
      if (required) this.report(path, 'REQUIRED');
      return undefined;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return undefined;
    }
    const match = DATE_PATTERN.exec(value);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const time = Date.UTC(year, month - 1, day);
      const parsed = new Date(time);
      if (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
      ) {
        return time;
      }
    }
    this.report(path, 'INVALID_DATE');
    return undefined;
  }

  /** Minutes after midnight of a valid HH:mm time, or undefined. */
  private time(path: string, value: unknown, required: boolean): number | undefined {
    if (value === undefined) {
      if (required) this.report(path, 'REQUIRED');
      return undefined;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return undefined;
    }
    const match = TIME_PATTERN.exec(value);
    if (!match) {
      this.report(path, 'INVALID_TIME');
      return undefined;
    }
    return Number(match[1]) * 60 + Number(match[2]);
  }

  private url(path: string, value: unknown, githubOnly: boolean): void {
    if (value === undefined) {
      this.report(path, 'REQUIRED');
      return;
    }
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return;
    }
<<<<<<< HEAD
    let parsed: URL;
    try {
      parsed = new URL(value);
=======
    if (hasInvalidCharacters(value)) {
      this.report(path, 'INVALID_CHARACTERS');
      return;
    }
    // Same rules as the backend: the value is trimmed, spaces are refused, at most 2048 characters.
    const trimmed = value.trim();
    if (trimmed.length > MAX_URL_LENGTH || /\s/.test(trimmed)) {
      this.report(path, 'INVALID_URL');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
>>>>>>> origin/develop
    } catch {
      this.report(path, 'INVALID_URL');
      return;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      this.report(path, 'INVALID_URL');
      return;
    }
<<<<<<< HEAD
=======
    if (parsed.username !== '' || parsed.password !== '') {
      this.report(path, 'URL_WITH_CREDENTIALS');
      return;
    }
>>>>>>> origin/develop
    if (githubOnly && !GITHUB_HOSTS.includes(parsed.hostname)) {
      this.report(path, 'INVALID_URL');
    }
  }

<<<<<<< HEAD
  private totals(units: readonly unknown[]): void {
    let sections = 0;
    let materials = 0;
    let challenges = 0;
    let questions = 0;
    for (const unit of units) {
      if (!isPlainObject(unit)) continue;
      const unitSections = Array.isArray(unit['sections']) ? unit['sections'] : [];
      sections += unitSections.length;
      for (const section of unitSections) {
        if (!isPlainObject(section)) continue;
        if (Array.isArray(section['materials'])) materials += section['materials'].length;
        if (!Array.isArray(section['quizzes'])) continue;
        for (const quiz of section['quizzes']) {
          if (isPlainObject(quiz) && Array.isArray(quiz['questions'])) {
            questions += quiz['questions'].length;
          }
        }
      }
      const unitChallenges = Array.isArray(unit['challenges']) ? unit['challenges'] : [];
      challenges += unitChallenges.length;
      for (const challenge of unitChallenges) {
        if (isPlainObject(challenge) && Array.isArray(challenge['questions'])) {
          questions += challenge['questions'].length;
        }
      }
    }
    this.limit('units', units.length, COURSE_IMPORT_LIMITS.maxUnits, 'units');
    this.limit('units', sections, MAX_SECTIONS_TOTAL, 'sections');
    this.limit('units', materials, COURSE_IMPORT_LIMITS.maxMaterials, 'materials');
    this.limit('units', challenges, COURSE_IMPORT_LIMITS.maxChallenges, 'challenges');
    this.limit('units', questions, COURSE_IMPORT_LIMITS.maxQuestions, 'questions');
=======
  /**
   * Checks the limits on the whole course. Units are one list. The other kinds are counted with a
   * running total in document order, and each one is reported once, at the first list whose items
   * take the total over the limit (e.g. `units[2].sections[0].materials` for the 501st material).
   */
  private totals(units: readonly unknown[]): void {
    this.limit('units', units.length, COURSE_IMPORT_LIMITS.maxUnits, 'units');

    const running = new Map<CountedKind, number>();
    const crossedAt = new Map<CountedKind, string>();
    const count = (kind: CountedKind, amount: number, listPath: string): void => {
      if (amount === 0 || crossedAt.has(kind)) return;
      const total = (running.get(kind) ?? 0) + amount;
      running.set(kind, total);
      if (total > COUNT_LIMITS[kind]) crossedAt.set(kind, listPath);
    };

    units.forEach((unit, unitIndex) => {
      if (!isPlainObject(unit)) return;
      const unitPath = itemPath('units', unitIndex);
      const sectionsPath = childPath(unitPath, 'sections');
      const sections = Array.isArray(unit['sections']) ? unit['sections'] : [];
      sections.forEach((section, sectionIndex) => {
        count('sections', 1, sectionsPath);
        if (!isPlainObject(section)) return;
        const sectionPath = itemPath(sectionsPath, sectionIndex);
        if (Array.isArray(section['materials'])) {
          count('materials', section['materials'].length, childPath(sectionPath, 'materials'));
        }
        const quizzesPath = childPath(sectionPath, 'quizzes');
        const quizzes = Array.isArray(section['quizzes']) ? section['quizzes'] : [];
        quizzes.forEach((quiz, quizIndex) => {
          if (isPlainObject(quiz) && Array.isArray(quiz['questions'])) {
            count(
              'questions',
              quiz['questions'].length,
              childPath(itemPath(quizzesPath, quizIndex), 'questions'),
            );
          }
        });
      });
      const challengesPath = childPath(unitPath, 'challenges');
      const challenges = Array.isArray(unit['challenges']) ? unit['challenges'] : [];
      count('challenges', challenges.length, challengesPath);
      challenges.forEach((challenge, challengeIndex) => {
        if (isPlainObject(challenge) && Array.isArray(challenge['questions'])) {
          count(
            'questions',
            challenge['questions'].length,
            childPath(itemPath(challengesPath, challengeIndex), 'questions'),
          );
        }
      });
    });

    for (const kind of Object.keys(COUNT_LIMITS) as CountedKind[]) {
      const listPath = crossedAt.get(kind);
      if (listPath !== undefined) {
        this.report(listPath, 'LIMIT_EXCEEDED', { limit: kind, max: COUNT_LIMITS[kind] });
      }
    }
>>>>>>> origin/develop
  }

  private limit(path: string, count: number, max: number, name: string): void {
    if (count > max) this.report(path, 'LIMIT_EXCEEDED', { limit: name, max });
  }

  private subject(subject: Obj): void {
    const limits = COURSE_IMPORT_TEXT_LIMITS;
    this.text('subject.name', subject['name'], { required: true, max: limits.name });
    this.text('subject.shortName', subject['shortName'], { max: limits.name });
    this.text('subject.shortDescription', subject['shortDescription'], { max: limits.description });
    this.text('subject.longDescription', subject['longDescription'], {
      max: limits.longDescription,
    });
  }

  private cohort(cohort: Obj): void {
    const limits = COURSE_IMPORT_TEXT_LIMITS;
    this.text('cohort.displayName', cohort['displayName'], {
      required: true,
      max: limits.cohortDisplayName,
    });
    this.text('cohort.shortDescription', cohort['shortDescription'], {
      max: limits.cohortShortDescription,
    });
    this.text('cohort.longDescription', cohort['longDescription'], {
      max: limits.cohortLongDescription,
    });

    const start = this.date('cohort.startDate', cohort['startDate'], true);
    const end = this.date('cohort.endDate', cohort['endDate'], true);
    if (start !== undefined && end !== undefined && end <= start) {
<<<<<<< HEAD
      this.report('cohort.endDate', 'DATE_ORDER');
=======
      this.dateOrder('cohort.endDate', 'cohort.startDate');
    }
    // The backend refuses a start before today (Cordoba's today), with its own code.
    if (start !== undefined && start < this.today) {
      this.report('cohort.startDate', 'DATE_IN_PAST');
>>>>>>> origin/develop
    }
    this.enumValue('cohort.modality', cohort['modality'], 'modality', true);

    const startTime = this.time('cohort.startTime', cohort['startTime'], false);
    const endTime = this.time('cohort.endTime', cohort['endTime'], false);
    if (startTime !== undefined && endTime !== undefined && endTime <= startTime) {
<<<<<<< HEAD
      this.report('cohort.endTime', 'DATE_ORDER');
=======
      this.dateOrder('cohort.endTime', 'cohort.startTime');
>>>>>>> origin/develop
    }
    this.text('cohort.classroom', cohort['classroom'], { max: limits.classroom });
    this.number('cohort.maxStudents', cohort['maxStudents'], {
      integer: true,
      min: 1,
      max: limits.maxStudents,
    });

    const enrollStart = this.date(
      'cohort.enrollmentStartDate',
      cohort['enrollmentStartDate'],
      false,
    );
    const enrollEnd = this.date('cohort.enrollmentDeadline', cohort['enrollmentDeadline'], false);
    if (enrollStart !== undefined && enrollEnd !== undefined && enrollStart > enrollEnd) {
<<<<<<< HEAD
      this.report('cohort.enrollmentDeadline', 'DATE_ORDER');
=======
      this.dateOrder('cohort.enrollmentDeadline', 'cohort.enrollmentStartDate');
    }
    if (enrollEnd !== undefined && end !== undefined && enrollEnd > end) {
      this.dateOrder('cohort.enrollmentDeadline', 'cohort.endDate');
>>>>>>> origin/develop
    }

    const color = cohort['color'];
    if (color !== undefined && (typeof color !== 'string' || !COLOR_PATTERN.test(color))) {
<<<<<<< HEAD
      this.report('cohort.color', 'INVALID_TYPE');
    }

    this.stringList('cohort.tags', cohort['tags'], {
=======
      this.report('cohort.color', 'INVALID_COLOR');
    }

    const tags = cohort['tags'];
    if (Array.isArray(tags) && tags.length > COURSE_IMPORT_LIMITS.maxTags) {
      this.report('cohort.tags', 'LIMIT_EXCEEDED', {
        limit: 'tags',
        max: COURSE_IMPORT_LIMITS.maxTags,
      });
    }
    this.stringList('cohort.tags', tags, {
>>>>>>> origin/develop
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.tag,
    });
    this.enumValue('cohort.visibility', cohort['visibility'], 'visibility', true);
    this.text('cohort.gitOrganization', cohort['gitOrganization'], { max: limits.name });
    this.flag('cohort.aiEnabled', cohort['aiEnabled'], true);

    const professors = this.array('cohort.professors', cohort['professors'], true) ?? [];
    professors.forEach((email, index) => {
      const path = itemPath('cohort.professors', index);
<<<<<<< HEAD
      if (typeof email !== 'string' || !EMAIL_PATTERN.test(email))
        this.report(path, 'INVALID_TYPE');
=======
      if (typeof email === 'string' && hasInvalidCharacters(email)) {
        this.report(path, 'INVALID_CHARACTERS');
      } else if (typeof email !== 'string' || !EMAIL_PATTERN.test(email)) {
        this.report(path, 'INVALID_EMAIL');
      }
>>>>>>> origin/develop
    });
  }

  /** Array of text items, each checked with the same rule. */
  private stringList(path: string, value: unknown, rule: TextRule): void {
    const items = this.array(path, value, rule.required === true) ?? [];
    items.forEach((item, index) => this.text(itemPath(path, index), item, rule));
  }

  private unit(value: unknown, path: string): void {
    const unit = this.object(path, value);
    if (!unit) return;
    this.ref(childPath(path, 'ref'), unit['ref']);
    this.text(childPath(path, 'name'), unit['name'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.name,
      min: MIN_SECTION_NAME_LENGTH,
    });
    this.text(childPath(path, 'description'), unit['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
    this.flag(childPath(path, 'isVisible'), unit['isVisible'], true);

    const sections = this.array(childPath(path, 'sections'), unit['sections'], true) ?? [];
    sections.forEach((section, index) =>
      this.section(section, itemPath(childPath(path, 'sections'), index)),
    );
    const challenges = this.array(childPath(path, 'challenges'), unit['challenges'], true) ?? [];
    challenges.forEach((challenge, index) =>
      this.challenge(challenge, itemPath(childPath(path, 'challenges'), index)),
    );
  }

  private section(value: unknown, path: string): void {
    const section = this.object(path, value);
    if (!section) return;
    this.ref(childPath(path, 'ref'), section['ref']);
    this.text(childPath(path, 'name'), section['name'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.name,
      min: MIN_SECTION_NAME_LENGTH,
    });
    this.text(childPath(path, 'description'), section['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
    this.flag(childPath(path, 'isVisible'), section['isVisible'], true);

    const materialsPath = childPath(path, 'materials');
    (this.array(materialsPath, section['materials'], true) ?? []).forEach((item, index) =>
      this.material(item, itemPath(materialsPath, index)),
    );
    const quizzesPath = childPath(path, 'quizzes');
    (this.array(quizzesPath, section['quizzes'], true) ?? []).forEach((item, index) =>
      this.quiz(item, itemPath(quizzesPath, index)),
    );
    const filesPath = childPath(path, 'pendingFiles');
    (this.array(filesPath, section['pendingFiles'], true) ?? []).forEach((item, index) =>
      this.pendingFile(item, itemPath(filesPath, index)),
    );
  }

  private material(value: unknown, path: string): void {
    const material = this.object(path, value);
    if (!material) return;
    this.ref(childPath(path, 'ref'), material['ref']);
    this.enumValue(childPath(path, 'type'), material['type'], 'materialType', true);
    this.text(childPath(path, 'title'), material['title'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.title,
    });
    this.url(childPath(path, 'url'), material['url'], material['type'] === 'GITHUB_REPO');
    this.text(childPath(path, 'description'), material['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
  }

  private pendingFile(value: unknown, path: string): void {
    const file = this.object(path, value);
    if (!file) return;
    this.text(childPath(path, 'name'), file['name'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.name,
    });
    this.text(childPath(path, 'description'), file['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
  }

  private quiz(value: unknown, path: string): void {
    const quiz = this.object(path, value);
    if (!quiz) return;
    this.ref(childPath(path, 'ref'), quiz['ref']);
    this.text(childPath(path, 'title'), quiz['title'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.title,
    });
    this.text(childPath(path, 'description'), quiz['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
    const questionsPath = childPath(path, 'questions');
    const questions = this.array(questionsPath, quiz['questions'], true) ?? [];
    if (questions.length === 0) this.report(questionsPath, 'REQUIRED');
    questions.forEach((item, index) => {
      const questionPath = itemPath(questionsPath, index);
      const question = this.object(questionPath, item);
      if (!question) return;
      this.ref(childPath(questionPath, 'ref'), question['ref']);
      this.text(childPath(questionPath, 'text'), question['text'], {
        required: true,
<<<<<<< HEAD
        max: COURSE_IMPORT_TEXT_LIMITS.statement,
=======
        max: COURSE_IMPORT_TEXT_LIMITS.questionText,
>>>>>>> origin/develop
      });
      this.options(childPath(questionPath, 'options'), question['options']);
    });
  }

<<<<<<< HEAD
  /** Options of a multiple choice question: at least two, one of them correct. */
  private options(path: string, value: unknown): void {
    const items = this.array(path, value, true) ?? [];
    let correct = 0;
=======
  /**
   * Options of a multiple choice question: at least two, one of them correct, and no two with the
   * same text (compared trimmed and in lower case, as the theory engine does).
   */
  private options(path: string, value: unknown): void {
    const items = this.array(path, value, true) ?? [];
    let correct = 0;
    const firstIndexByText = new Map<string, number>();
>>>>>>> origin/develop
    items.forEach((item, index) => {
      const optionPath = itemPath(path, index);
      const option = this.object(optionPath, item);
      if (!option) return;
<<<<<<< HEAD
      this.text(childPath(optionPath, 'text'), option['text'], {
        required: true,
        max: COURSE_IMPORT_TEXT_LIMITS.option,
      });
      this.flag(childPath(optionPath, 'correct'), option['correct'], true);
      if (option['correct'] === true) correct += 1;
    });
    if (items.length < 2) this.report(path, 'REQUIRED');
    else if (correct === 0) this.report(path, 'MISSING_CORRECT_OPTION');
=======
      const textPath = childPath(optionPath, 'text');
      this.text(textPath, option['text'], {
        required: true,
        max: COURSE_IMPORT_TEXT_LIMITS.option,
      });
      const text = option['text'];
      if (typeof text === 'string' && text.trim() !== '') {
        const key = text.trim().toLowerCase();
        const first = firstIndexByText.get(key);
        if (first === undefined) firstIndexByText.set(key, index);
        else this.report(textPath, 'DUPLICATE_OPTION', { duplicateOf: first + 1 });
      }
      this.flag(childPath(optionPath, 'correct'), option['correct'], true);
      if (option['correct'] === true) correct += 1;
    });
    // A missing list was already reported as REQUIRED by `array`; a list that is there is counted.
    if (!Array.isArray(value)) return;
    if (items.length < MIN_OPTIONS) this.report(path, 'TOO_FEW_OPTIONS', { min: MIN_OPTIONS });
    else if (items.length > COURSE_IMPORT_LIMITS.maxOptions) {
      this.report(path, 'LIMIT_EXCEEDED', { max: COURSE_IMPORT_LIMITS.maxOptions });
    } else if (correct === 0) this.report(path, 'MISSING_CORRECT_OPTION');
>>>>>>> origin/develop
  }

  private challenge(value: unknown, path: string): void {
    const challenge = this.object(path, value);
    if (!challenge) return;
    this.ref(childPath(path, 'ref'), challenge['ref']);
    this.enumValue(childPath(path, 'type'), challenge['type'], 'challengeType', true);
    // The title becomes the name of the challenge's Roadmap node, which needs the section minimum.
    this.text(childPath(path, 'title'), challenge['title'], {
      required: true,
      max: COURSE_IMPORT_TEXT_LIMITS.title,
      min: MIN_SECTION_NAME_LENGTH,
    });
    this.text(childPath(path, 'description'), challenge['description'], {
      max: COURSE_IMPORT_TEXT_LIMITS.description,
    });
    this.enumValue(childPath(path, 'difficulty'), challenge['difficulty'], 'difficulty', true);
    this.number(childPath(path, 'retries'), challenge['retries'], {
      required: true,
      integer: true,
      min: 0,
    });
    this.number(childPath(path, 'approvalThreshold'), challenge['approvalThreshold'], {
      required: true,
<<<<<<< HEAD
=======
      integer: true,
>>>>>>> origin/develop
      min: 0,
      max: 100,
    });

    if (challenge['type'] === 'THEORETICAL') {
      this.theoretical(challenge, path);
    } else if (challenge['type'] === 'PRACTICAL') {
      this.practical(challenge, path);
    }
  }

  private theoretical(challenge: Obj, path: string): void {
    const questionsPath = childPath(path, 'questions');
    if (challenge['questions'] === undefined) {
      this.report(questionsPath, 'MISSING_QUESTIONS');
      return;
    }
    const questions = this.array(questionsPath, challenge['questions'], true) ?? [];
    if (questions.length === 0) this.report(questionsPath, 'MISSING_QUESTIONS');
    questions.forEach((item, index) => this.theoryQuestion(item, itemPath(questionsPath, index)));
  }

  private practical(challenge: Obj, path: string): void {
    const limits = COURSE_IMPORT_TEXT_LIMITS;
    this.text(childPath(path, 'statement'), challenge['statement'], {
      required: true,
      max: limits.statement,
    });
    this.enumValue(childPath(path, 'language'), challenge['language'], 'language', true);
    this.idList(
      childPath(path, 'technologies'),
      challenge['technologies'],
      COURSE_IMPORT_TECHNOLOGIES,
    );
    this.stackValue(childPath(path, 'stack'), challenge['stack']);
    this.nullableEnum(childPath(path, 'frontend'), challenge['frontend'], 'frontend');
    this.nullableEnum(childPath(path, 'persistence'), challenge['persistence'], 'persistence');
    if (challenge['practicalType'] !== undefined) {
      this.enumValue(
        childPath(path, 'practicalType'),
        challenge['practicalType'],
        'practicalType',
        false,
      );
    }
    this.setupConflicts(path, challenge);
  }

  /** Array of catalog ids: each item must be one of the allowed ids. */
  private idList(path: string, value: unknown, allowed: readonly string[]): void {
    const items = this.array(path, value, true) ?? [];
    items.forEach((item, index) => {
      const itemPathValue = itemPath(path, index);
      if (typeof item !== 'string') this.report(itemPathValue, 'INVALID_TYPE');
      else if (!allowed.includes(item)) this.report(itemPathValue, 'INVALID_ENUM', { value: item });
    });
  }

  /** Optional stack id of the catalog. */
  private stackValue(path: string, value: unknown): void {
    if (value === undefined) return;
    if (typeof value !== 'string') {
      this.report(path, 'INVALID_TYPE');
      return;
    }
    if (!COURSE_IMPORT_STACKS.includes(value)) this.report(path, 'INVALID_ENUM', { value });
  }

  /** Optional enum that may also be null, which means none. */
  private nullableEnum(path: string, value: unknown, name: CourseImportEnumName): void {
    if (value === null) return;
    this.enumValue(path, value, name, false);
  }

  /**
   * Pairings the catalog refuses: a frontend only with JAVA or CSHARP; a Spring Boot stack with
   * JAVA and the java technology; an ASP.NET Core stack with CSHARP and the csharp technology; H2
   * persistence only with the spring-boot-jpa-h2 stack. Values that are not valid are reported as
   * INVALID_ENUM, not here.
   */
  private setupConflicts(path: string, challenge: Obj): void {
    const language = challenge['language'];
    const stack = challenge['stack'];
    const frontend = challenge['frontend'];
    const persistence = challenge['persistence'];
    const technologies = Array.isArray(challenge['technologies']) ? challenge['technologies'] : [];
    const conflict = (field: string): void =>
      this.report(childPath(path, field), 'INCOMPATIBLE_PRACTICAL_SETUP', { field });

    if (
      typeof frontend === 'string' &&
      COURSE_IMPORT_ENUM_VALUES.frontend.includes(frontend) &&
      frontend !== 'NONE' &&
      typeof language === 'string' &&
      COURSE_IMPORT_ENUM_VALUES.language.includes(language) &&
      !FRONTEND_LANGUAGES.includes(language)
    ) {
      conflict('frontend');
    }
    if (typeof stack === 'string' && COURSE_IMPORT_STACKS.includes(stack)) {
      const family = stack.startsWith('spring-boot')
        ? { language: 'JAVA', technology: 'java' }
        : { language: 'CSHARP', technology: 'csharp' };
      if (typeof language === 'string' && language !== family.language) conflict('language');
      if (!technologies.includes(family.technology)) conflict('technologies');
    }
    if (persistence === 'H2' && stack !== 'spring-boot-jpa-h2') conflict('persistence');
  }

  private theoryQuestion(value: unknown, path: string): void {
    const question = this.object(path, value);
    if (!question) return;
    this.ref(childPath(path, 'ref'), question['ref']);
    this.enumValue(childPath(path, 'type'), question['type'], 'questionType', true);
    this.text(childPath(path, 'statement'), question['statement'], {
      required: true,
<<<<<<< HEAD
      max: COURSE_IMPORT_TEXT_LIMITS.statement,
=======
      max: COURSE_IMPORT_TEXT_LIMITS.questionText,
>>>>>>> origin/develop
    });

    switch (question['type']) {
      case 'MULTIPLE_CHOICE':
        this.options(childPath(path, 'options'), question['options']);
        break;
      case 'TRUE_FALSE':
        this.flag(childPath(path, 'answer'), question['answer'], true);
        break;
      case 'SHORT_ANSWER':
        this.text(childPath(path, 'answer'), question['answer'], {
          required: true,
<<<<<<< HEAD
          max: COURSE_IMPORT_TEXT_LIMITS.option,
=======
          max: COURSE_IMPORT_TEXT_LIMITS.shortAnswer,
>>>>>>> origin/develop
        });
        break;
      case 'NUMERIC':
        this.number(childPath(path, 'answer'), question['answer'], { required: true });
        this.number(childPath(path, 'tolerance'), question['tolerance'], { min: 0 });
        break;
      case 'OPEN_ANSWER':
        this.text(childPath(path, 'rubric'), question['rubric'], {
          max: COURSE_IMPORT_TEXT_LIMITS.longDescription,
        });
        break;
      default:
        break;
    }
  }
}
