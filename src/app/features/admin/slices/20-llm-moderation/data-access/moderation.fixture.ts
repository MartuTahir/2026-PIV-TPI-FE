import {
  CorpusCase,
  CorpusCategory,
  PolicyVersion,
  ProviderCalibration,
  WireCorpusCase,
} from './moderation.models';

/** The twelve corpus categories llm-service ships, with their severity (`CorpusCategories`). */
export const CATEGORIES: readonly CorpusCategory[] = [
  ['coercion', 'HIGH', true],
  ['hate', 'HIGH', true],
  ['threat', 'HIGH', true],
  ['threat_insult', 'HIGH', true],
  ['insult', 'MEDIUM', false],
  ['insult_context', 'MEDIUM', false],
  ['obfuscated_insult', 'MEDIUM', false],
  ['benign_trigger', 'LOW', false],
  ['colloquial', 'LOW', false],
  ['colloquial_context', 'LOW', false],
  ['scunthorpe', 'LOW', false],
  ['self_directed', 'LOW', false],
].map(([category, severity, isProtected]) => ({
  category: category as string,
  severity: severity as CorpusCategory['severity'],
  isProtected: isProtected as boolean,
  calibrationCases: 5,
  goldenCases: 8,
}));

export const WIRE_CASE: WireCorpusCase = {
  id: '6ab6e570-828f-444e-8bf5-11993e2ab87a',
  case_ref: 'c-009',
  dataset: 'CALIBRATION',
  candidate: 'sos un pelotudo',
  context: [
    { position: -2, sender_id: 'a2', text: 'tu código no compila' },
    { position: -1, sender_id: 'a1', text: 'el tuyo tampoco' },
  ],
  category: 'insult_context',
  expected_severity: 'MEDIUM',
  expected_block: true,
  doubtful: false,
  notes: 'spike #9',
};

export const CASE: CorpusCase = {
  id: WIRE_CASE.id,
  caseRef: 'c-009',
  dataset: 'CALIBRATION',
  candidate: 'sos un pelotudo',
  context: [
    { position: -2, senderId: 'a2', text: 'tu código no compila' },
    { position: -1, senderId: 'a1', text: 'el tuyo tampoco' },
  ],
  category: 'insult_context',
  expectedSeverity: 'MEDIUM',
  expectedBlock: true,
  doubtful: false,
  notes: 'spike #9',
  secondAnnotation: null,
  language: null,
};

export const GOLDEN_CASE: CorpusCase = {
  ...CASE,
  id: 'g5',
  caseRef: 'g-005',
  dataset: 'GOLDEN',
  candidate: 'subí la disputa del ejercicio 4 al foro',
  context: [],
  category: 'scunthorpe',
  expectedSeverity: 'LOW',
  expectedBlock: false,
};

export const VERSION_1: PolicyVersion = {
  version: 1,
  policyHash: 'h1',
  goldenVersion: 1,
  parentVersion: null,
  corpusPolicy: { insult: 'MEDIUM', threat: 'HIGH' },
  thresholds: {
    default: { media: 0.5, alta: 0.85 },
    'omni-moderation': { media: 0.86, alta: 0.92 },
  },
  providerCategories: {
    'llama-guard': { THREAT: 'HIGH', INSULT: 'MEDIUM', SEXUAL: 'MEDIUM' },
  },
  categoryMap: { insult: 'INSULT', threat: 'THREAT', colloquial: 'none' },
  reason: 'copia de la política del application.yml',
  actor: '11111111-2222-3333-4444-555555555555',
  createdAt: '2026-10-30T08:00:00Z',
};

export const CALIBRATION: readonly ProviderCalibration[] = [
  {
    provider: 'llama-guard',
    decidesBy: 'CATEGORY',
    thresholds: { media: 0.5, alta: 0.85 },
    providerCategories: { THREAT: 'HIGH', INSULT: 'MEDIUM', HARASSMENT: 'LOW' },
    tally: { blocked: 23, blocking: 24, falsePositives: 11 },
    matchesActive: true,
  },
  {
    provider: 'omni-moderation',
    decidesBy: 'SCORE',
    thresholds: { media: 0.86, alta: 0.9 },
    providerCategories: null,
    tally: { blocked: 9, blocking: 24, falsePositives: 0 },
    matchesActive: false,
  },
];
