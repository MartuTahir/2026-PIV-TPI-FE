// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE_STORAGE_KEY,
  readDefaultPageSize,
} from '../../../../../core/utils/persisted-page-size.util';
import { PageSizeSettingsService } from './page-size-settings.service';

describe('PageSizeSettingsService', () => {
  let service: PageSizeSettingsService;

  beforeEach(() => {
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
    service = new PageSizeSettingsService();
  });

  afterEach(() => {
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
  });

  it('initializes with the stored default or 10', () => {
    expect(service.currentDefaultSize()).toBe(DEFAULT_PAGE_SIZE);
  });

  it('updates the default page size, storage, and signal', () => {
    let result: number | undefined;
    service.update(25).subscribe(size => (result = size));

    expect(result).toBe(25);
    expect(service.currentDefaultSize()).toBe(25);
    expect(readDefaultPageSize()).toBe(25);
  });

  it('supports custom page sizes', () => {
    service.update(104).subscribe();

    expect(service.currentDefaultSize()).toBe(104);
    expect(readDefaultPageSize()).toBe(104);
  });
});
