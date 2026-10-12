import { AI_CONSUMPTION_SCREENS, activeScreenOf, screenRoute } from './ai-consumption-screens';

describe('ai-consumption-screens', () => {
  it('puts the summary on the route of the tab and the other screens below it', () => {
    expect(AI_CONSUMPTION_SCREENS.map(screenRoute)).toEqual([
      '/admin/ai-consumption',
      '/admin/ai-consumption/providers',
      '/admin/ai-consumption/domains',
      '/admin/ai-consumption/timeseries',
      '/admin/ai-consumption/users',
    ]);
  });

  describe('activeScreenOf', () => {
    it('finds the summary only on its own route', () => {
      expect(activeScreenOf('/admin/ai-consumption')?.id).toBe('summary');
      expect(activeScreenOf('/admin/ai-consumption/')?.id).toBe('summary');
      expect(activeScreenOf('/admin/ai-consumption?to=2026-10-10')?.id).toBe('summary');
    });

    it('finds each screen on its route', () => {
      expect(activeScreenOf('/admin/ai-consumption/providers')?.id).toBe('providers');
      expect(activeScreenOf('/admin/ai-consumption/timeseries#chart')?.id).toBe('timeseries');
      expect(activeScreenOf('/admin/ai-consumption/users')?.id).toBe('users');
    });

    it('keeps Dominios active on the detail of a domain', () => {
      expect(activeScreenOf('/admin/ai-consumption/domains/rag')?.id).toBe('domains');
    });

    it('does not take a route that only starts with the same letters', () => {
      expect(activeScreenOf('/admin/ai-consumption/providersx')).toBeUndefined();
    });

    it('finds nothing outside the tab', () => {
      expect(activeScreenOf('/admin/llm/providers')).toBeUndefined();
    });
  });
});
