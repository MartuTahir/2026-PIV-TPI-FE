import { Document, isMap, isScalar, parseDocument, Scalar } from 'yaml';

export class GradingYamlParseError extends Error {
  constructor(message = 'Invalid YAML document') {
    super(message);
    this.name = 'GradingYamlParseError';
  }
}

export interface GradingExecutionConfig {
  profile: string | null;
  timeoutSec: number | null;
  memoryMb: number | null;
}

export interface PatchGradingExecutionChange {
  profile: string;
  timeoutSec: number;
  memoryMb: number;
}

function parseInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  return null;
}

function toInteger(value: number): number {
  return Math.round(value);
}

export function defaultDocument(change: PatchGradingExecutionChange): {
  schemaVersion: number;
  profile: string;
  limits: {
    timeoutSec: number;
    memoryMb: number;
  };
} {
  return {
    schemaVersion: 1,
    profile: change.profile,
    limits: {
      timeoutSec: toInteger(change.timeoutSec),
      memoryMb: toInteger(change.memoryMb),
    },
  };
}

/**
 * YAML version of `grading.yml`: the Sandbox reads it with SnakeYAML, which implements YAML 1.1
 * (`017` is 15, `yes` is a boolean), so the front reads and writes it the same way.
 */
const GRADING_YAML_OPTIONS = { version: '1.1' } as const;

export function parseOrThrow(text: string): Document {
  const doc = parseDocument(text, GRADING_YAML_OPTIONS);
  if (doc.errors.length > 0) {
    throw new GradingYamlParseError(
      doc.errors.map(error => error.message).join('; ') || 'Invalid YAML document',
    );
  }
  if (doc.contents !== null && !isMap(doc.contents)) {
    throw new GradingYamlParseError('Expected root YAML mapping');
  }
  return doc;
}

function toYamlString(doc: Document): string {
  const output = doc.toString();
  return output.endsWith('\n') ? output : `${output}\n`;
}

export function readGradingExecution(text: string | null): GradingExecutionConfig {
  if (text === null || text.trim() === '') {
    return { profile: null, timeoutSec: null, memoryMb: null };
  }

  const doc = parseOrThrow(text);
  if (doc.contents === null) {
    return { profile: null, timeoutSec: null, memoryMb: null };
  }

  if (!isMap(doc.contents)) {
    throw new GradingYamlParseError('Expected root YAML mapping');
  }

  const rawProfile = doc.get('profile');
  const profile = typeof rawProfile === 'string' ? rawProfile : null;

  const limitsNode = doc.get('limits');
  let timeoutSec: number | null = null;
  let memoryMb: number | null = null;

  if (isMap(limitsNode)) {
    timeoutSec = parseInteger(limitsNode.get('timeoutSec'));
    memoryMb = parseInteger(limitsNode.get('memoryMb'));
  }

  return { profile, timeoutSec, memoryMb };
}

export function patchGradingExecution(
  text: string | null,
  change: PatchGradingExecutionChange,
): string {
  const timeoutSec = toInteger(change.timeoutSec);
  const memoryMb = toInteger(change.memoryMb);

  if (text === null || text.trim() === '') {
    const doc = new Document(defaultDocument(change), GRADING_YAML_OPTIONS);
    return toYamlString(doc);
  }

  const doc: Document = parseOrThrow(text);

  if (doc.contents === null) {
    doc.contents = doc.createNode(defaultDocument(change));
    return toYamlString(doc);
  }

  if (!isMap(doc.contents)) {
    throw new GradingYamlParseError('Expected root YAML mapping');
  }

  if (doc.has('profile')) {
    doc.set('profile', change.profile);
  } else {
    const schemaIndex = doc.contents.items.findIndex(
      item => isScalar(item.key) && item.key.value === 'schemaVersion',
    );
    const profilePair = doc.createPair('profile', change.profile);
    if (schemaIndex !== -1) {
      doc.contents.items.splice(schemaIndex + 1, 0, profilePair);
    } else {
      doc.contents.items.unshift(profilePair);
    }
  }

  if (doc.has('limits')) {
    const limitsNode = doc.get('limits');
    if (isMap(limitsNode)) {
      // New scalars, so a limit written in octal (`020`) is not rewritten in that format.
      limitsNode.set('timeoutSec', new Scalar(timeoutSec));
      limitsNode.set('memoryMb', new Scalar(memoryMb));
    } else {
      doc.set('limits', {
        timeoutSec,
        memoryMb,
      });
    }
  } else {
    const suitesIndex = doc.contents.items.findIndex(
      item => isScalar(item.key) && item.key.value === 'suites',
    );
    const limitsPair = doc.createPair('limits', {
      timeoutSec,
      memoryMb,
    });
    if (suitesIndex !== -1) {
      doc.contents.items.splice(suitesIndex, 0, limitsPair);
    } else {
      doc.contents.items.push(limitsPair);
    }
  }

  return toYamlString(doc);
}
