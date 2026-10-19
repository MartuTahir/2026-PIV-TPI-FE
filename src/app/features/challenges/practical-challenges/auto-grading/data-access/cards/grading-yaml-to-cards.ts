import { isMap, isScalar, isSeq, YAMLMap } from 'yaml';

import { YAML_KEYWORDS } from '../compile/compile-grading-yaml';
import { parseOrThrow } from '../grading-yaml.util';

import {
  METHODS_CARD_TYPE_ID,
  SCORING_MODES,
  TestCardDraft,
  TestCardScoring,
  TestCardVisibility,
} from './test-card.model';

/**
 * Suites of `grading.yml` read as cards. `unsupported` is true when the file holds something the
 * cards cannot represent, so the form must neither show nor rewrite its suites.
 */
export interface GradingSuitesRead {
  readonly cards: TestCardDraft[];
  readonly unsupported: boolean;
}

/** Card type id of a suite that selects a whole class. */
const CLASS_CARD_TYPE_ID = 'class';

const VISIBILITIES: readonly TestCardVisibility[] = ['tests', 'status', 'score'];

/**
 * Keys `compileGradingYaml` writes back. Any other key would be lost on the next card change.
 */
const ROOT_KEYS = new Set(['schemaVersion', 'profile', 'limits', 'suites']);
const LIMITS_KEYS = new Set(['timeoutSec', 'memoryMb']);
const SUITE_KEYS = new Set(['id', 'name', 'points', 'scoring', 'visibility', 'select']);
const SELECT_KEYS = new Set(['classes', 'methods']);

/**
 * Plain scalars that are text for the parser here (YAML 1.2) but a number or a date for the
 * Sandbox (SnakeYAML, YAML 1.1): `12_34`, `1:30`, `2026-10-19`, `.inf`.
 */
const YAML_11_NON_TEXT = /^([-+]?[0-9][0-9_:.-]*|[-+]?\.(inf|nan))$/i;

/** Integers written the same way in YAML 1.1 and 1.2 (no leading zero, sign, base or `_`). */
const PORTABLE_INTEGER = /^-?(0|[1-9][0-9]*)$/;

const NO_SUITES: GradingSuitesRead = { cards: [], unsupported: false };
const UNSUPPORTED: GradingSuitesRead = { cards: [], unsupported: true };

/**
 * Thrown inside the reader when a value cannot be represented as a card.
 */
class UnsupportedSuiteError extends Error {}

/**
 * Reads the `suites` of `grading.yml` into card drafts, in suite order. Pure and never throws:
 * invalid YAML gives no cards (the store already reports it as `yamlInvalid`).
 * @param text the `grading.yml` text, or null when the file does not exist
 * @returns the drafts, or no drafts and `unsupported` when the file cannot be edited as cards
 */
export function readGradingSuites(text: string | null): GradingSuitesRead {
  if (text === null || text.trim() === '') {
    return NO_SUITES;
  }
  try {
    const root = parseOrThrow(text).contents;
    if (!isMap(root)) {
      return NO_SUITES;
    }
    assertOnlyKeys(root, ROOT_KEYS);
    const schemaVersion = root.get('schemaVersion', true);
    if (schemaVersion !== undefined && optionalInteger(schemaVersion) !== 1) {
      throw new UnsupportedSuiteError();
    }
    const limits = root.get('limits', true);
    if (limits !== undefined) {
      assertOnlyKeys(mapOrThrow(limits), LIMITS_KEYS);
    }
    const suites = root.get('suites', true);
    if (suites === undefined) {
      return NO_SUITES;
    }
    if (!isSeq(suites)) {
      throw new UnsupportedSuiteError();
    }
    return { cards: suites.items.map(suite => suiteToDraft(suite)), unsupported: false };
  } catch (error) {
    return error instanceof UnsupportedSuiteError ? UNSUPPORTED : NO_SUITES;
  }
}

/**
 * Maps one suite to a loaded card, which keeps its id even when renamed.
 * @param suite the suite node
 * @returns the card draft
 */
function suiteToDraft(suite: unknown): TestCardDraft {
  const map = mapOrThrow(suite);
  assertOnlyKeys(map, SUITE_KEYS);
  const select = mapOrThrow(map.get('select', true));
  assertOnlyKeys(select, SELECT_KEYS);

  const classes = textList(select.get('classes', true));
  if (classes.length > 1) {
    throw new UnsupportedSuiteError();
  }
  const methods = textList(select.get('methods', true));

  return {
    typeId: methods.length > 0 ? METHODS_CARD_TYPE_ID : CLASS_CARD_TYPE_ID,
    name: optionalText(map.get('name', true)),
    id: optionalText(map.get('id', true)),
    idEdited: true,
    points: optionalInteger(map.get('points', true)),
    scoring: oneOf<TestCardScoring>(map.get('scoring', true), SCORING_MODES),
    visibility:
      map.get('visibility', true) === undefined
        ? 'tests'
        : oneOf<TestCardVisibility>(map.get('visibility', true), VISIBILITIES),
    className: classes[0] ?? '',
    methods,
    collapsed: false,
  };
}

/**
 * @param node a YAML node
 * @returns the node as a mapping
 * @throws UnsupportedSuiteError when it is not a mapping
 */
function mapOrThrow(node: unknown): YAMLMap {
  if (!isMap(node)) {
    throw new UnsupportedSuiteError();
  }
  return node;
}

/**
 * @param map mapping to check
 * @param allowed keys the cards can represent
 * @throws UnsupportedSuiteError when the mapping has any other key
 */
function assertOnlyKeys(map: YAMLMap, allowed: ReadonlySet<string>): void {
  const unknown = map.items.some(
    pair =>
      !isScalar(pair.key) || typeof pair.key.value !== 'string' || !allowed.has(pair.key.value),
  );
  if (unknown) {
    throw new UnsupportedSuiteError();
  }
}

/**
 * @param node scalar node, or undefined when the key is missing
 * @returns its string value, empty when missing
 * @throws UnsupportedSuiteError when it is not a string
 */
function optionalText(node: unknown): string {
  return node === undefined ? '' : text(node);
}

/**
 * An unquoted YAML 1.1 keyword (`yes`, `on`, `null`...) or number-like scalar is text for the parser
 * here but a boolean, null, number or date for the Sandbox (SnakeYAML), so it is not read as text.
 * @param node scalar node
 * @returns its string value
 * @throws UnsupportedSuiteError when it is not a string scalar for the Sandbox
 */
function text(node: unknown): string {
  if (!isScalar(node) || typeof node.value !== 'string') {
    throw new UnsupportedSuiteError();
  }
  if (
    node.type === 'PLAIN' &&
    (YAML_KEYWORDS.has(node.value.toLowerCase()) || YAML_11_NON_TEXT.test(node.value))
  ) {
    throw new UnsupportedSuiteError();
  }
  return node.value;
}

/**
 * @param node sequence node of strings, or undefined when the key is missing
 * @returns the strings in source order, empty when missing
 * @throws UnsupportedSuiteError when it is not a sequence of strings
 */
function textList(node: unknown): string[] {
  if (node === undefined) {
    return [];
  }
  if (!isSeq(node)) {
    throw new UnsupportedSuiteError();
  }
  return node.items.map(item => text(item));
}

/**
 * @param node scalar node, or undefined when the key is missing
 * @returns its integer value, null when missing
 * @throws UnsupportedSuiteError when it is not an integer written the same way in YAML 1.1 and 1.2
 */
function optionalInteger(node: unknown): number | null {
  if (node === undefined) {
    return null;
  }
  if (
    !isScalar(node) ||
    typeof node.value !== 'number' ||
    !Number.isInteger(node.value) ||
    !PORTABLE_INTEGER.test(node.source ?? '')
  ) {
    throw new UnsupportedSuiteError();
  }
  return node.value;
}

/**
 * @param node scalar node
 * @param allowed values the cards offer
 * @returns the value
 * @throws UnsupportedSuiteError when it is missing or not one of the allowed values
 */
function oneOf<T extends string>(node: unknown, allowed: readonly T[]): T {
  const value = node === undefined ? undefined : text(node);
  if (value === undefined || !(allowed as readonly string[]).includes(value)) {
    throw new UnsupportedSuiteError();
  }
  return value as T;
}
