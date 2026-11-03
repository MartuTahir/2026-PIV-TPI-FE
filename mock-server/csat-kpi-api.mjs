/**
 * CSAT / NPS KPI mock of the Backoffice reports (Tema 12) for the "KPIs de satisfacción" screen.
 * Local development ONLY.
 *
 * Serves GET /api/backoffice/reports/platform the way the real service does: a plain array, the
 * consolidated entry (`course_id: "ALL"`) first and then one entry per course, in snake_case.
 * Everything is DERIVED from the raw counts of a few demo courses, so the numbers agree.
 *
 * It follows the privacy rules of the real service: a course whose survey is still open, or with
 * fewer answers than the minimum sample (PAR-18, 5), shows no values, and the consolidated entry
 * leaves those courses out so they cannot be deduced by subtraction.
 */

/** Minimum number of answers before the values of a course are shown (PAR-18). */
const MIN_SAMPLE = 5;

/**
 * Demo courses, as raw counts: answers per star (1 to 5), explicit abstentions, answers per NPS
 * score (1 to 10), eligible students and whether the survey already closed.
 */
const COURSES = [
  {
    id: 'c-101',
    stars: [3, 5, 12, 38, 52],
    abstentions: 4,
    nps: [2, 1, 2, 3, 4, 6, 14, 18, 30, 30],
    eligible: 130,
    closed: true,
  },
  {
    id: 'c-102',
    stars: [1, 3, 9, 20, 27],
    abstentions: 2,
    nps: [0, 1, 1, 2, 3, 5, 8, 10, 15, 15],
    eligible: 80,
    closed: true,
  },
  // Closed, but under the minimum sample: the values stay hidden.
  { id: 'c-103', stars: [1, 1, 1, 1, 0], abstentions: 0, nps: [], eligible: 40, closed: true },
  // Still open: the values appear only when the survey closes.
  {
    id: 'c-104',
    stars: [0, 2, 3, 6, 7],
    abstentions: 1,
    nps: [],
    eligible: 30,
    closed: false,
  },
];

const sum = values => values.reduce((total, value) => total + value, 0);
const round1 = value => Math.round(value * 10) / 10;

const status = course => {
  if (!course.closed) return 'AVAILABLE_AFTER_COURSE_CLOSE';
  return sum(course.stars) < MIN_SAMPLE ? 'INSUFFICIENT_SAMPLE' : 'AVAILABLE';
};

const distributionOf = stars =>
  Object.fromEntries(stars.map((count, index) => [String(index + 1), count]));

/** NPS block: promoters 9-10, passives 7-8, detractors 1-6; the score is promoters minus detractors. */
const npsOf = counts => {
  const responses = sum(counts);
  const promoters = sum(counts.slice(8));
  const passives = sum(counts.slice(6, 8));
  const detractors = sum(counts.slice(0, 6));
  const pct = count => round1((count / responses) * 100);
  return {
    score: round1(pct(promoters) - pct(detractors)),
    promoters_pct: pct(promoters),
    passives_pct: pct(passives),
    detractors_pct: pct(detractors),
    responses,
    distribution: distributionOf(counts),
  };
};

const participationOf = (submissions, eligible) => ({
  eligible,
  submissions,
  rate_pct: round1((submissions / eligible) * 100),
});

/** KPI entry of a set of courses that are all visible (or of none). */
const visibleEntry = (courseId, stars, abstentions, npsCounts, eligible) => {
  const responses = sum(stars);
  return {
    course_id: courseId,
    status: 'AVAILABLE',
    distribution: distributionOf(stars),
    responses,
    abstentions,
    satisfied_pct: round1(((stars[3] + stars[4]) / responses) * 100),
    detractor_pct: round1(((stars[0] + stars[1]) / responses) * 100),
    insufficient_sample: false,
    available_after_course_close: false,
    participation: participationOf(responses + abstentions, eligible),
    nps: npsOf(npsCounts),
  };
};

const hiddenEntry = course => {
  const state = status(course);
  return {
    course_id: course.id,
    status: state,
    distribution: {},
    responses: sum(course.stars),
    abstentions: null,
    satisfied_pct: null,
    detractor_pct: null,
    insufficient_sample: state === 'INSUFFICIENT_SAMPLE',
    available_after_course_close: state === 'AVAILABLE_AFTER_COURSE_CLOSE',
    participation: null,
    nps: null,
  };
};

const courseEntry = course =>
  status(course) === 'AVAILABLE'
    ? visibleEntry(course.id, course.stars, course.abstentions, course.nps, course.eligible)
    : hiddenEntry(course);

/** Consolidated entry: only the visible courses count, so a hidden one cannot be deduced. */
const consolidatedEntry = () => {
  const visible = COURSES.filter(course => status(course) === 'AVAILABLE');
  const stars = [0, 1, 2, 3, 4].map(index => sum(visible.map(course => course.stars[index])));
  const npsCounts = [...Array(10).keys()].map(index =>
    sum(visible.map(course => course.nps[index])),
  );
  return visibleEntry(
    'ALL',
    stars,
    sum(visible.map(course => course.abstentions)),
    npsCounts,
    sum(visible.map(course => course.eligible)),
  );
};

/**
 * Registers the platform KPI endpoint of the Backoffice reports.
 *
 * @param {import('express').Express} app mock server
 * @param {{ requireSession: Function }} helpers session check of the mock server.
 */
export function registerCsatKpiMock(app, { requireSession }) {
  app.get('/api/backoffice/reports/platform', (req, res) => {
    if (!requireSession(req, res)) return;
    res.json([consolidatedEntry(), ...COURSES.map(courseEntry)]);
  });
}
