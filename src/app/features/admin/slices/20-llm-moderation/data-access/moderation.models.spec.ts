import { describe, expect, it } from 'vitest';

import { CASE, WIRE_CASE } from './moderation.fixture';
import {
  CaseDraft,
  toActivationRequest,
  toCalibration,
  toCasePatch,
  toCaseRequest,
  toCorpusCase,
  toGoldenVersions,
  toPolicyVersions,
  toPreview,
  toResponses,
  toSeverity,
} from './moderation.models';

const DRAFT: CaseDraft = {
  candidate: CASE.candidate,
  context: CASE.context,
  category: CASE.category,
  doubtful: CASE.doubtful,
  notes: CASE.notes ?? '',
  reason: '  motivo  ',
};

describe('moderation models', () => {
  it('toCorpusCase_readsTheWireCaseIncludingItsConversation', () => {
    expect(toCorpusCase(WIRE_CASE)).toEqual(CASE);
  });

  it('toCorpusCase_keepsTheLanguageWhenTheMultilingualModeratorSendsIt', () => {
    expect(toCorpusCase({ ...WIRE_CASE, language: 'pt' }).language).toBe('pt');
  });

  it('toSeverity_neverInventsABlockForAnUnknownValue', () => {
    expect(toSeverity('HIGH')).toBe('HIGH');
    expect(toSeverity('ALTA')).toBe('LOW');
    expect(toSeverity(undefined)).toBe('LOW');
  });

  it('toCaseRequest_derivesSeverityAndBlockFromTheCategory', () => {
    const body = toCaseRequest({ ...DRAFT, notes: '   ' }, 'MEDIUM');

    expect(body).toEqual({
      candidate: CASE.candidate,
      context: [
        { position: -2, sender_id: 'a2', text: 'tu código no compila' },
        { position: -1, sender_id: 'a1', text: 'el tuyo tampoco' },
      ],
      category: 'insult_context',
      expected_severity: 'MEDIUM',
      expected_block: true,
      doubtful: false,
      notes: null,
      reason: 'motivo',
    });
    expect(toCaseRequest(DRAFT, 'LOW')['expected_block']).toBe(false);
  });

  it('toCasePatch_sendsOnlyWhatChangedPlusTheReason', () => {
    expect(toCasePatch(CASE, DRAFT, 'MEDIUM')).toBeNull();

    expect(toCasePatch(CASE, { ...DRAFT, notes: 'nueva nota' }, 'MEDIUM')).toEqual({
      notes: 'nueva nota',
      reason: 'motivo',
    });

    expect(toCasePatch(CASE, { ...DRAFT, category: 'threat' }, 'HIGH')).toEqual({
      category: 'threat',
      expected_severity: 'HIGH',
      expected_block: true,
      reason: 'motivo',
    });

    expect(toCasePatch(CASE, { ...DRAFT, context: [CASE.context[1]] }, 'MEDIUM')).toEqual({
      context: [{ position: -1, sender_id: 'a1', text: 'el tuyo tampoco' }],
      reason: 'motivo',
    });
  });

  it('toActivationRequest_sendsTheExpectedVersionAndTheExceptionOnlyWhenPresent', () => {
    expect(
      toActivationRequest({
        version: 2,
        expectedActiveVersion: null,
        reason: ' primera ',
        exceptionReason: '  ',
      }),
    ).toEqual({ version: 2, reason: 'primera' });

    expect(
      toActivationRequest({
        version: 1,
        expectedActiveVersion: 2,
        reason: 'volver',
        exceptionReason: 'el examen no cambia',
      }),
    ).toEqual({
      version: 1,
      expected_active_version: 2,
      reason: 'volver',
      exception_reason: 'el examen no cambia',
    });
  });

  it('toPolicyVersions_keepsDataKeysAsTheyAre', () => {
    const versions = toPolicyVersions({
      active_version: 2,
      items: [
        {
          version: 2,
          policy_hash: 'h',
          golden_version: 1,
          corpus_policy: { insult_context: 'MEDIUM' },
          thresholds: { 'omni-moderation': { media: 0.86, alta: 0.9 } },
          provider_categories: { 'llama-guard': { THREAT: 'HIGH' } },
          category_map: { insult_context: 'INSULT' },
          reason: 'r',
          created_at: '2026-10-30T08:00:00Z',
        },
      ],
    });

    expect(versions.activeVersion).toBe(2);
    expect(versions.items[0].categoryMap).toEqual({ insult_context: 'INSULT' });
    expect(versions.items[0].thresholds['omni-moderation']).toEqual({ media: 0.86, alta: 0.9 });
    expect(versions.items[0].providerCategories['llama-guard']).toEqual({ THREAT: 'HIGH' });
    expect(versions.items[0].parentVersion).toBeNull();
    expect(toPolicyVersions({ items: [] }).activeVersion).toBeNull();
  });

  it('toResponses_splitsWhatIsMissingBySet', () => {
    const [status] = toResponses({
      providers: [
        {
          provider: 'llama-guard',
          model: 'gpt-oss-safeguard-20b',
          stored: 55,
          missing_calls: 105,
          missing_by_dataset: { CALIBRATION: 5, GOLDEN: 100 },
          calls_per_minute: 2,
          estimated_minutes: 52.5,
          running: false,
          stopped_reason: 'PROVIDER_DOWN',
        },
      ],
    });

    expect(status).toEqual({
      provider: 'llama-guard',
      model: 'gpt-oss-safeguard-20b',
      stored: 55,
      missingCalls: 105,
      missingCalibration: 5,
      missingGolden: 100,
      oldestResponseAt: null,
      callsPerMinute: 2,
      estimatedMinutes: 52.5,
      running: false,
      stoppedReason: 'PROVIDER_DOWN',
    });
  });

  it('toCalibration_andToPreview_readTheTallies', () => {
    const [calibration] = toCalibration({
      providers: [
        {
          provider: 'omni-moderation',
          decides_by: 'SCORE',
          thresholds: { media: 0.86, alta: 0.9 },
          tally: { blocked: 9, blocking: 24, false_positives: 0 },
          matches_active: false,
        },
      ],
    });
    expect(calibration.decidesBy).toBe('SCORE');
    expect(calibration.providerCategories).toBeNull();
    expect(calibration.tally).toEqual({ blocked: 9, blocking: 24, falsePositives: 0 });

    const preview = toPreview({
      version: 2,
      golden_version: 1,
      diff: [{ kind: 'THRESHOLD', key: 'omni-moderation.media', from: '0.86', to: '0.9' }],
      exams: [
        {
          provider: 'llama-guard',
          decides: true,
          cases: 100,
          blocking: 40,
          blocked: 10,
          severity_hits: 70,
          false_positives: ['g-003'],
        },
      ],
      meets_target: false,
    });
    expect(preview.activeVersion).toBeNull();
    expect(preview.exams[0].missedBlocks).toEqual([]);
    expect(preview.exams[0].falsePositives).toEqual(['g-003']);
  });

  it('toGoldenVersions_readsTheChangesOfEachVersion', () => {
    const [version] = toGoldenVersions({
      items: [
        {
          version: 2,
          labels_hash: 'abc',
          parent_version: 1,
          case_count: 101,
          reason: 'nuevo caso',
          changes: [{ case_ref: 'g-101', kind: 'ADDED', to: 'MEDIA' }],
        },
      ],
    });
    expect(version.changes).toEqual([{ caseRef: 'g-101', kind: 'ADDED', from: null, to: 'MEDIA' }]);
    expect(version.createdAt).toBeNull();
  });
});
