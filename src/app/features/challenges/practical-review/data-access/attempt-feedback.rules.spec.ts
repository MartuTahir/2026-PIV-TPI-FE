import { HttpErrorResponse } from '@angular/common/http';

import { describe, expect, it } from 'vitest';

import { MyAttempt } from '../../data-access/my-attempts.models';
import { Correction, FeedbackItem, MotorAttemptResult } from './attempt-feedback.models';
import {
  attemptsOfChallenge,
  dimensionRows,
  feedbackKind,
  formatDuration,
  groupFindings,
  qualityOf,
  readFailure,
  resultGate,
  rubricView,
  technicalState,
  telemetryOf,
  toNumber,
} from './attempt-feedback.rules';

const result = (patch: Partial<MotorAttemptResult> = {}): MotorAttemptResult => ({
  attemptId: 'a1',
  challengeId: 'c1',
  courseId: 'course',
  studentId: 'student-1',
  attemptNumber: 1,
  status: 'COMPLETED',
  startedAt: null,
  submittedAt: null,
  completedAt: null,
  resolutionDurationSeconds: null,
  score: 8,
  verdict: 'PASSED',
  closureReason: null,
  ...patch,
});

const correction = (patch: Partial<Correction> = {}): Correction => ({
  attemptId: 'a1',
  status: 'COMPLETED',
  quality: 80,
  ...patch,
});

const item = (patch: Partial<FeedbackItem>): FeedbackItem => ({
  severity: 'INFO',
  dimension: 'STYLE',
  message: 'm',
  ...patch,
});

describe('resultGate', () => {
  it('shows the technical feedback only when Motor shows score and verdict', () => {
    expect(resultGate(result())).toBe('visible');
    expect(resultGate(result({ score: null, verdict: null }))).toBe('hidden');
    expect(resultGate(result({ status: 'STARTED' }))).toBe('notCorrected');
    expect(resultGate(undefined)).toBe('notCorrected');
  });

  it('keeps a score of zero visible', () => {
    expect(resultGate(result({ score: 0, verdict: 'FAILED' }))).toBe('visible');
  });
});

describe('technical state and quality', () => {
  it('maps each engine status and keeps quality zero as a real score', () => {
    expect(technicalState(correction())).toBe('completed');
    expect(technicalState(correction({ status: 'NO_COMPILE' }))).toBe('noCompile');
    expect(technicalState(correction({ status: 'ERROR' }))).toBe('error');
    expect(technicalState(correction({ status: 'PARTIAL_PENDING' }))).toBe('pending');
    expect(technicalState(correction({ status: 'NEW' }))).toBe('unknown');
    expect(qualityOf(correction({ quality: 0 }))).toBe(0);
    expect(qualityOf(correction({ quality: null }))).toBeNull();
    expect(qualityOf(correction({ quality: '91.50' }))).toBe(91.5);
  });

  it('reads numbers sent as strings and rejects the rest', () => {
    expect(toNumber('3')).toBe(3);
    expect(toNumber('')).toBeNull();
    expect(toNumber(undefined)).toBeNull();
  });
});

describe('findings', () => {
  it('groups by dimension then severity and drops repeats between feedback and evidence', () => {
    const repeated = item({
      severity: 'WARNING',
      dimension: 'COMPLEXITY',
      file: 'A.java',
      line: 3,
    });
    const groups = groupFindings(
      correction({
        feedbackItems: [
          repeated,
          item({ severity: 'ERROR', dimension: 'CORRECTNESS' }),
          item({ dimension: null }),
        ],
        dimensions: [
          {
            dimension: 'COMPLEXITY',
            state: 'COMPLETED',
            subScore: 50,
            weight: 20,
            contribution: 10,
            evidence: { issues: [{ ...repeated }] },
          },
        ],
      }),
    );
    expect(groups.map(group => group.dimension)).toEqual(['CORRECTNESS', 'COMPLEXITY', 'GENERAL']);
    expect(groups[1].total).toBe(1);
    expect(groups[1].buckets[0].severity).toBe('WARNING');
  });

  it('distinguishes structured, legacy text and no feedback', () => {
    expect(feedbackKind(correction({ feedbackItems: [item({})] }))).toBe('items');
    expect(feedbackKind(correction({ feedback: ['texto'] }))).toBe('legacy');
    expect(feedbackKind(correction({ feedback: [' '], feedbackItems: [] }))).toBe('none');
  });
});

describe('dimensions, telemetry and rubric', () => {
  const full = correction({
    dimensions: [
      {
        dimension: 'PERFORMANCE',
        state: 'COMPLETED',
        subScore: '40',
        weight: 20,
        contribution: 8,
        evidence: { avgExecutionTimeMs: 12.5, avgRamKb: 2048, timedOutCount: 1 },
      },
      {
        dimension: 'CORRECTNESS',
        state: 'COMPLETED',
        subScore: 60,
        weight: 50,
        contribution: 30,
        evidence: { testsPassed: 6, testsTotal: 10, failedCases: ['x'] },
      },
    ],
  });

  it('orders dimensions canonically', () => {
    expect(dimensionRows(full).map(row => row.dimension)).toEqual(['CORRECTNESS', 'PERFORMANCE']);
    expect(dimensionRows(full)[1].subScore).toBe(40);
  });

  it('collects telemetry and returns null when there is none', () => {
    expect(telemetryOf(full)).toEqual({
      testsPassed: 6,
      testsTotal: 10,
      failedCases: ['x'],
      avgExecutionTimeMs: 12.5,
      avgRamKb: 2048,
      timedOutCount: 1,
    });
    expect(telemetryOf(correction())).toBeNull();
  });

  it('normalizes the rubric and accepts null', () => {
    expect(rubricView(null)).toBeNull();
    const view = rubricView({
      mode: 'custom',
      presetName: 'Base',
      presetVersion: 2,
      profileName: 'Mine',
      profileVersion: 1,
      correctnessThreshold: '60',
      weights: { correctness: 40, performance: 20, complexity: 20, style: 20 },
      styleChecks: ['NAMING'],
    });
    expect(view?.mode).toBe('custom');
    expect(view?.correctnessThreshold).toBe(60);
    expect(view?.weights.map(w => w.dimension)).toEqual([
      'CORRECTNESS',
      'PERFORMANCE',
      'COMPLEXITY',
      'STYLE',
    ]);
    expect(view?.weights[0].weight).toBe(40);
  });
});

describe('failures', () => {
  it('treats 404 and 403 alike and names the code read failures', () => {
    const status = (code: number): ReturnType<typeof readFailure> =>
      readFailure(new HttpErrorResponse({ status: code }));
    expect(status(404)).toBe('unavailable');
    expect(status(403)).toBe('unavailable');
    expect(status(409)).toBe('conflict');
    expect(status(413)).toBe('tooLarge');
    expect(status(503)).toBe('serviceDown');
    expect(status(500)).toBe('generic');
  });
});

describe('attempt list helpers', () => {
  const own = (
    id: string,
    challengeId: string,
    number: number | null,
    effective: number | null,
    courseId = 'course',
  ): MyAttempt => ({
    challengeId,
    courseId,
    title: 'T',
    type: 'PRACTICAL',
    detail: {
      attemptId: id,
      attemptNumber: number,
      status: 'COMPLETED',
      startedAt: null,
      submittedAt: null,
      completedAt: null,
      durationMinutes: null,
      score: effective,
      effectiveScore: effective,
      verdict: null,
      closureReason: null,
      late: false,
    },
  });

  it('keeps the attempts of one challenge in attempt order', () => {
    const list = attemptsOfChallenge(
      [own('b', 'c1', 2, 6), own('x', 'c2', 1, 1), own('a', 'c1', 1, 4)],
      'c1',
      'course',
    );
    expect(list?.attempts.map(a => a.attemptId)).toEqual(['a', 'b']);
    expect(list?.courseId).toBe('course');
    expect(attemptsOfChallenge([], 'c1', 'course')).toBeNull();
  });

  it('keeps apart the same challenge taken in two courses', () => {
    const all = [
      own('b1', 'c1', 1, 3, 'course-b'),
      own('a1', 'c1', 1, 7, 'course-a'),
      own('a2', 'c1', 2, 9, 'course-a'),
    ];
    const list = attemptsOfChallenge(all, 'c1', 'course-a');
    expect(list?.courseId).toBe('course-a');
    expect(list?.attempts.map(a => a.attemptId)).toEqual(['a1', 'a2']);
    expect(attemptsOfChallenge(all, 'c1', 'course-b')?.attempts.map(a => a.attemptId)).toEqual([
      'b1',
    ]);
    expect(attemptsOfChallenge(all, 'c1', 'course-z')).toBeNull();
  });

  it('formats the time between creation and submission', () => {
    expect(formatDuration(42_000)).toBe('42 s');
    expect(formatDuration(125_000)).toBe('2 min 05 s');
    expect(formatDuration(3_900_000)).toBe('1 h 05 min');
  });
});
