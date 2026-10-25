import { describe, expect, it } from 'vitest';

import { BackendAccountState } from '../../accounting/data-access/accounting-http/backend-accounting.dto';
import { StudentActivitySummary } from '../../admin/data-access/reports.models';
import { RankingRow, RankingView } from '../../ranking/data-access/ranking.models';

import { AttendanceHistory } from './attendance/attendance.models';
import {
  ProgressBlockState,
  StudentProgressBlock,
  riskProgress,
  staffAccountProgress,
  staffAttendanceProgress,
  staffRankingProgress,
  staffStudentProgressView,
} from './student-progress.view';

const account: BackendAccountState = {
  availableBalance: 40,
  totalBalance: 50,
  reservedBalance: 10,
  currentLives: 2,
  maxLives: 3,
  reservedLives: 0,
  totalLivesLost: 1,
  isActive: true,
};

const history: AttendanceHistory = {
  classes: [],
  summary: { classesGiven: 12, averageAttendancePercent: 75, flaggedCount: 1 },
  students: [
    { studentId: 'u1', statusByClass: {}, absences: 1, attendancePercent: 91.7, flagged: false },
    {
      studentId: 'u2',
      statusByClass: {},
      absences: 5,
      attendancePercent: null,
      flagged: true,
      observation: 'Viaja desde lejos.',
    },
  ],
};

const rankingRow = (studentId: string, position: number): RankingRow => ({
  studentId,
  position,
  name: 'Ana',
  lastName: 'Lopez',
  fileNumber: '1',
  avatar: {} as RankingRow['avatar'],
  xpTotal: 100 - position,
  nodeLevel: 2,
  percentile: 90,
  zone: 'p90',
  badges: 0,
  lives: 3,
  coins: 0,
  lostLives: 0,
  completedExercises: 0,
  mandatoryPassedPct: 0,
});

const staffRanking: RankingView = {
  role: 'TEACHER',
  rows: [rankingRow('u1', 1), rankingRow('u2', 2)],
  cutoffs: null,
  totalEnrolled: 20,
};

const studentRanking: RankingView = {
  role: 'STUDENT',
  me: rankingRow('u1', 1),
  top3: [],
  bottom3: [],
  cutoffs: null,
  list: [],
  totalEnrolled: 20,
};

const panelRow = (overrides: Partial<StudentActivitySummary> = {}): StudentActivitySummary => ({
  courseId: 'cohort-1',
  studentId: 'u1',
  lastActivityAt: '2026-10-20T10:00:00Z',
  attempts: 4,
  passed: 2,
  failed: 2,
  livesExhausted: 1,
  riskLevel: 'RED',
  riskFactors: 'INACTIVITY_GT_10_DAYS,SOMETHING_NEW, LIVES_EXHAUSTED ,',
  riskComputedAt: '2026-10-21T08:00:00Z',
  previousRiskLevel: 'YELLOW',
  ...overrides,
});

const states: Record<StudentProgressBlock, ProgressBlockState> = {
  roadmap: 'ready',
  level: 'ready',
  account: 'ready',
  grade: 'ready',
  attendance: 'ready',
  ranking: 'ready',
};

describe('staffAccountProgress', () => {
  it('maps the available coins and the lives of the student', () => {
    expect(staffAccountProgress(account)).toEqual({ coins: 40, lives: 2, maxLives: 3 });
  });

  it('answers null when Accounting brought nothing', () => {
    expect(staffAccountProgress(undefined)).toBeNull();
    expect(staffAccountProgress(null)).toBeNull();
  });
});

describe('staffAttendanceProgress', () => {
  it('picks the row of the student out of the cohort history', () => {
    expect(staffAttendanceProgress(history, 'u2')).toEqual({
      percent: null,
      classesGiven: 12,
      absences: 5,
      flagged: true,
      observation: 'Viaja desde lejos.',
    });
  });

  it('keeps the percent and drops a missing observation', () => {
    expect(staffAttendanceProgress(history, 'u1')).toMatchObject({
      percent: 91.7,
      observation: null,
    });
  });

  it('answers null for a student that is not in the history or without history', () => {
    expect(staffAttendanceProgress(history, 'nobody')).toBeNull();
    expect(staffAttendanceProgress(null, 'u1')).toBeNull();
  });
});

describe('staffRankingProgress', () => {
  it('picks the row of the student out of the staff ranking', () => {
    expect(staffRankingProgress(staffRanking, 'u2')).toEqual({
      position: 2,
      percentile: 90,
      zone: 'p90',
      totalEnrolled: 20,
      xpTotal: 98,
      nodeLevel: 2,
    });
  });

  it('answers null for the student view, a missing row or no ranking', () => {
    expect(staffRankingProgress(studentRanking, 'u1')).toBeNull();
    expect(staffRankingProgress(staffRanking, 'nobody')).toBeNull();
    expect(staffRankingProgress(undefined, 'u1')).toBeNull();
  });
});

describe('riskProgress', () => {
  it('maps the level, how it moved and the reasons', () => {
    const risk = riskProgress(panelRow());

    expect(risk).toMatchObject({
      level: 'RED',
      previousLevel: 'YELLOW',
      trend: 'WORSENED',
      computedAt: '2026-10-21T08:00:00Z',
      lastActivityAt: '2026-10-20T10:00:00Z',
      livesExhausted: 1,
    });
  });

  it('gives each known reason its text key and keeps an unknown code as it arrives', () => {
    const risk = riskProgress(panelRow());

    expect(risk?.factors).toEqual([
      {
        code: 'INACTIVITY_GT_10_DAYS',
        labelKey: 'dashboard.studentProgress.staff.risk.factors.inactivityOver10Days',
      },
      { code: 'SOMETHING_NEW', labelKey: null },
      {
        code: 'LIVES_EXHAUSTED',
        labelKey: 'dashboard.studentProgress.staff.risk.factors.livesExhausted',
      },
    ]);
  });

  it('has no reasons when the classifier sent none', () => {
    expect(riskProgress(panelRow({ riskFactors: null }))?.factors).toEqual([]);
  });

  it('does not know how a risk moved when it was computed only once', () => {
    expect(riskProgress(panelRow({ previousRiskLevel: null }))?.trend).toBe('UNKNOWN');
  });

  it('answers null when the panel has no row for the student', () => {
    expect(riskProgress(null)).toBeNull();
    expect(riskProgress(undefined)).toBeNull();
  });
});

describe('staffStudentProgressView', () => {
  it('joins the explicit-student reads and the risk, and carries the states', () => {
    const view = staffStudentProgressView(
      {
        studentId: 'u1',
        accountState: account,
        attendanceHistory: history,
        rankingView: staffRanking,
        student: panelRow(),
      },
      states,
      'ready',
    );

    expect(view.states).toBe(states);
    expect(view.account).toEqual({ coins: 40, lives: 2, maxLives: 3 });
    expect(view.attendance?.classesGiven).toBe(12);
    expect(view.ranking?.position).toBe(1);
    expect(view.risk?.level).toBe('RED');
    expect(view.riskState).toBe('ready');
    expect(view.roadmap).toBeNull();
    expect(view.level).toBeNull();
    expect(view.grade).toBeNull();
  });

  it('leaves every staff-only section empty when nothing was read', () => {
    const view = staffStudentProgressView({ studentId: 'u1' }, states, 'empty');

    expect(view.account).toBeNull();
    expect(view.attendance).toBeNull();
    expect(view.ranking).toBeNull();
    expect(view.risk).toBeNull();
    expect(view.riskState).toBe('empty');
  });
});
