import { AI_CONSUMPTION_SCREENS, activeScreenOf, screenRoute } from './ai-consumption-screens';

describe('ai-consumption-screens', () => {
  it('puts the summary on the route of the tab and the other screens below it', () => {
    expect(AI_CONSUMPTION_SCREENS.map(screenRoute)).toEqual([
      '/admin/llm/consumption',
      '/admin/llm/consumption/providers',
      '/admin/llm/consumption/domains',
      '/admin/llm/consumption/timeseries',
      '/admin/llm/consumption/users',
    ]);
  });

  describe('activeScreenOf', () => {
    it('finds the summary only on its own route', () => {
      expect(activeScreenOf('/admin/llm/consumption')?.id).toBe('summary');
      expect(activeScreenOf('/admin/llm/consumption/')?.id).toBe('summary');
      expect(activeScreenOf('/admin/llm/consumption?to=2026-10-10')?.id).toBe('summary');
    });

    it('finds each screen on its route', () => {
      expect(activeScreenOf('/admin/llm/consumption/providers')?.id).toBe('providers');
      expect(activeScreenOf('/admin/llm/consumption/timeseries#chart')?.id).toBe('timeseries');
      expect(activeScreenOf('/admin/llm/consumption/users')?.id).toBe('users');
    });

    it('keeps Dominios active on the detail of a domain', () => {
      expect(activeScreenOf('/admin/llm/consumption/domains/rag')?.id).toBe('domains');
    });

    it('does not take a route that only starts with the same letters', () => {
      expect(activeScreenOf('/admin/llm/consumption/providersx')).toBeUndefined();
    });

    it('finds nothing outside the tab', () => {
      expect(activeScreenOf('/admin/llm/providers')).toBeUndefined();
    });
  });
});
