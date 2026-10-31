import {
  CodeProvenance,
  CodeReplayPage,
  CourseIntegrityRow,
  courseIntegrityEndpoint,
  evidenceDefensePointsEndpoint,
  evidenceProvenanceEndpoint,
  evidenceReplayEndpoint,
  evidenceSimilarityEndpoint,
  provenanceShares,
  replayEntries,
  similarityPercent,
  sortByPriority,
} from './evidence-integrity';

describe('evidence integrity data access', () => {
  it('reads each panel from its own private route', () => {
    expect(evidenceSimilarityEndpoint('a1')).toBe(
      '/practical-challenge/assessment/attempts/a1/similarity',
    );
    expect(evidenceProvenanceEndpoint('a1')).toBe(
      '/practical-challenge/assessment/attempts/a1/evidence/provenance',
    );
    expect(evidenceReplayEndpoint('a1')).toBe(
      '/practical-challenge/assessment/attempts/a1/evidence/replay',
    );
    expect(evidenceDefensePointsEndpoint('a1')).toBe(
      '/practical-challenge/assessment/attempts/a1/evidence/defense-points',
    );
    expect(courseIntegrityEndpoint('c1')).toBe(
      '/practical-challenge/courses/c1/attempts/integrity',
    );
  });

  it('turns a similarity score into a clamped whole percent', () => {
    expect(similarityPercent(0.826)).toBe(83);
    expect(similarityPercent(1.4)).toBe(100);
    expect(similarityPercent(-0.2)).toBe(0);
  });

  it('shares the total between the four origins and never divides by zero', () => {
    const provenance: CodeProvenance = {
      attemptId: 'a1',
      estimated: true,
      typedChars: 500,
      pastedChars: 300,
      aiSimilarChars: 100,
      unexplainedChars: 100,
      totalChars: 1000,
    };
    expect(provenanceShares(provenance)).toEqual([
      { key: 'typed', chars: 500, percent: 50 },
      { key: 'pasted', chars: 300, percent: 30 },
      { key: 'aiSimilar', chars: 100, percent: 10 },
      { key: 'unexplained', chars: 100, percent: 10 },
    ]);
    expect(
      provenanceShares({
        ...provenance,
        typedChars: 0,
        pastedChars: 0,
        aiSimilarChars: 0,
        unexplainedChars: -5,
      }).map(share => share.percent),
    ).toEqual([0, 0, 0, 0]);
  });

  it('flattens the loaded replay pages into one list ordered by time, keeping the file', () => {
    const step = (
      eventId: string,
      at: string,
    ): CodeReplayPage['files'][number]['steps'][number] => ({
      eventId,
      at,
      op: 'MODIFY',
      linesAdded: 1,
      linesRemoved: 0,
      content: 'x',
      partial: false,
      erased: false,
    });
    const pages: CodeReplayPage[] = [
      {
        attemptId: 'a1',
        totalSteps: 3,
        nextCursor: '2',
        files: [
          { path: 'A.java', steps: [step('e1', '2026-10-30T10:00:00Z')] },
          { path: 'B.java', steps: [step('e3', '2026-10-30T10:02:00Z')] },
        ],
      },
      {
        attemptId: 'a1',
        totalSteps: 3,
        nextCursor: null,
        files: [{ path: 'A.java', steps: [step('e2', '2026-10-30T10:01:00Z')] }],
      },
    ];
    expect(replayEntries(pages).map(entry => [entry.eventId, entry.path])).toEqual([
      ['e1', 'A.java'],
      ['e2', 'A.java'],
      ['e3', 'B.java'],
    ]);
    expect(replayEntries([])).toEqual([]);
  });

  it('orders the board by priority, then similarity, then student, without inventing a score', () => {
    const row = (
      attemptId: string,
      priorityCount: number,
      maxSimilarity: number | null,
      studentId: string | null,
    ): CourseIntegrityRow => ({
      attemptId,
      studentId,
      submitted: true,
      reviewSignalCount: priorityCount,
      integritySignalCount: 0,
      priorityCount,
      maxSimilarity,
      similarityStatus: 'DONE',
      origin: 'ENVIRONMENT',
    });
    const rows = [
      row('a', 1, 0.2, 'zoe'),
      row('b', 3, null, 'ana'),
      row('c', 1, 0.9, 'bruno'),
      row('d', 1, 0.2, 'abel'),
      row('e', 1, 0.2, null),
    ];
    expect(sortByPriority(rows).map(item => item.attemptId)).toEqual(['b', 'c', 'd', 'a', 'e']);
    expect(rows.map(item => item.attemptId)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
