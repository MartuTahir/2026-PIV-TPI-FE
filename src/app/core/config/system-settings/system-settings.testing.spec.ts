import { TestBed } from '@angular/core/testing';

import { SystemSettingsService } from './system-settings.service';
import { createSystemSettingsStub, provideSystemSettingsTesting } from './system-settings.testing';

describe('provideSystemSettingsTesting', () => {
  it('replaces the service with the defaults merged with the overrides', () => {
    TestBed.configureTestingModule({
      providers: [provideSystemSettingsTesting({ dateTimeFormat: 'yyyy-MM-dd' })],
    });

    const settings = TestBed.inject(SystemSettingsService).settings();

    expect(settings.dateTimeFormat).toBe('yyyy-MM-dd');
    expect(settings.numberLocale).toBe('es-AR');
  });

  it('applies an update to the settings signal', () => {
    const stub = createSystemSettingsStub();

    stub.update('SYS-01', 'en').subscribe();

    expect(stub.settings().language).toBe('en');
  });
});
