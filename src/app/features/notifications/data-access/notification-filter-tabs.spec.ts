import { describe, expect, it } from 'vitest';

import {
  NOTIFICATION_FILTER_TABS,
  activeFilterTab,
  categoryAccent,
  tabAccent,
  tabForCategory,
  tabForCategoryOrNull,
} from './notification-filter-tabs';

describe('notification filter tabs', () => {
<<<<<<< HEAD
  it('lists six tabs, without Mensajes and with Comunidad between Mercado and Sistema', () => {
=======
  it('lists the filter tabs, without Mensajes and with Bienestar and Comunidad in order', () => {
>>>>>>> origin/develop
    expect(NOTIFICATION_FILTER_TABS.map(tab => tab.id)).toEqual([
      'GRADES',
      'CHALLENGES',
      'ALERTS',
<<<<<<< HEAD
=======
      'BIENESTAR',
>>>>>>> origin/develop
      'MARKET',
      'COMMUNITY',
      'SYSTEM',
    ]);
  });

  it('files community notices under their own tab, by code or Spanish alias', () => {
    expect(tabForCategory('COMMUNITY')).toBe('COMMUNITY');
    expect(tabForCategory('comunidad')).toBe('COMMUNITY');
    expect(tabForCategoryOrNull('COMUNIDAD')).toBe('COMMUNITY');
  });

  it('still files unknown codes under Sistema', () => {
    expect(tabForCategory('CUSTOM_ADMIN')).toBe('SYSTEM');
    expect(tabForCategoryOrNull('CUSTOM_ADMIN')).toBeNull();
  });

  it('recognises the community filter as one tab', () => {
    expect(activeFilterTab(['COMMUNITY'])).toBe('COMMUNITY');
    expect(activeFilterTab(['COMMUNITY', 'MARKET'])).toBeNull();
  });

  it('gives community the text colour, apart from the grey of Sistema', () => {
    expect(tabAccent('COMMUNITY')).toBe('var(--tpi-text)');
    expect(categoryAccent('COMUNIDAD')).toBe('var(--tpi-text)');
    expect(tabAccent('SYSTEM')).toBe('var(--tpi-text-secondary)');
  });

  it('keeps message requests in the Mensajes group, which no tab selects', () => {
    expect(tabForCategory('CHAT')).toBe('CHAT');
    expect(tabForCategory('MENSAJES')).toBe('CHAT');
    expect(tabAccent('CHAT')).toBe('var(--tpi-success)');
    expect(activeFilterTab(['CHAT'])).toBeNull();
  });
<<<<<<< HEAD
=======

  it('files wellbeing notices under their own tab', () => {
    expect(tabForCategory('BIENESTAR')).toBe('BIENESTAR');
    expect(tabForCategory('WELLBEING')).toBe('BIENESTAR');
    expect(tabForCategoryOrNull('BIENESTAR')).toBe('BIENESTAR');
    expect(activeFilterTab(['BIENESTAR', 'WELLBEING'])).toBe('BIENESTAR');
  });
>>>>>>> origin/develop
});
