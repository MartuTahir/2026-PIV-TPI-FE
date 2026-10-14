import { AI_DOMAINS } from '../data-access/ai-consumption.models';
import dataset from './ai-consumption.dataset.json';
import responses from './ai-consumption.responses.json';

/**
 * Guards the shared AI usage mock: the dataset only holds valid facts and the generated answers
 * agree with each other, so every screen shows the same numbers. If one fails after editing the
 * dataset, fix the dataset and run `npm run mock:ai-snapshot`.
 */

const FOUR_DECIMALS = /^-?\d+\.\d{4}$/;

/** Adds exact four-decimal amounts. */
function sum(amounts: readonly string[]): string {
  const units = amounts.reduce((total, amount) => {
    const [whole, fraction] = amount.split('.');
    return total + BigInt(whole) * 10000n + BigInt(fraction);
  }, 0n);
  return `${units / 10000n}.${String(units % 10000n).padStart(4, '0')}`;
}

describe('AI usage mock data', () => {
  describe('dataset', () => {
    it('only uses domains of the closed list', () => {
      for (const row of dataset.usage) {
        expect(AI_DOMAINS as readonly string[]).toContain(row.domain);
      }
    });

    it('writes every amount as an exact four-decimal string, as the service does', () => {
      const amounts = [
        dataset.ceiling_usd,
        ...dataset.usage.map(row => row.cost_usd),
        ...dataset.providers.flatMap(p => [p.funded_usd, p.consumed_before_month_usd]),
        ...dataset.courses.map(course => course.total_usd),
        ...dataset.users.flatMap(user => [user.allocated_usd, user.consumed_usd]),
      ];
      for (const amount of amounts) {
        expect(amount).toMatch(FOUR_DECIMALS);
      }
    });

    it('keeps the usage in the month of today and never after it', () => {
      const month = dataset.today.slice(0, 7);
      for (const row of dataset.usage) {
        expect(row.date.startsWith(month)).toBe(true);
        expect(row.date <= dataset.today).toBe(true);
      }
    });

    it('only names providers and courses the dataset declares', () => {
      const providers = dataset.providers.map(provider => provider.provider_key);
      const courses = dataset.courses.map(course => course.course_cohort_id);
      for (const row of dataset.usage) {
        expect(providers).toContain(row.provider_key);
      }
      for (const user of dataset.users) {
        expect(courses).toContain(user.course_cohort_id);
      }
    });

    it('gives professors nothing allocated: they share out, they do not receive', () => {
      for (const user of dataset.users.filter(row => row.role === 'PROFESSOR')) {
        expect(user.allocated_usd).toBe('0.0000');
      }
    });
  });

  describe('generated answers agree with each other', () => {
    it('makes the month cost the sum of the domains', () => {
      expect(sum(responses.domains.items.map(item => item.cost_usd))).toBe(
        responses.summary.month.cost_usd,
      );
    });

    it('makes the month cost the sum of the timeseries, at every granularity', () => {
      for (const series of [
        responses.timeseries_day,
        responses.timeseries_week,
        responses.timeseries_month,
      ]) {
        expect(sum(series.points.map(point => point.cost_usd))).toBe(
          responses.summary.month.cost_usd,
        );
      }
    });

    it('makes the balance of the summary the sum of the providers', () => {
      const items = responses.providers.items;
      expect(responses.summary.balance).toEqual({
        funded_usd: sum(items.map(item => item.funded_usd)),
        consumed_usd: sum(items.map(item => item.consumed_usd)),
        remaining_usd: sum(items.map(item => item.remaining_usd)),
      });
    });

    it('makes the detail of a domain match its row in the ranking', () => {
      const tutor = responses.domains.items.find(item => item.domain === 'tutor')?.cost_usd ?? '';
      expect(responses.domain_detail_tutor.cost_usd).toBe(tutor);
      expect(sum(responses.domain_detail_tutor.models.map(model => model.cost_usd))).toBe(tutor);
    });

    it('never allocates more than the total of a course', () => {
      for (const pool of responses.users_students.course_pools) {
        expect(pool.available_usd.startsWith('-')).toBe(false);
      }
    });

    it('leaves out the providers without usage', () => {
      expect(responses.providers.items.map(item => item.provider_key)).not.toContain('gemini');
    });
  });
});
