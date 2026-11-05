import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseChestConfigService } from '../../data-access/chest-game/course-chest-config.service';
import type { CourseChestConfig } from '../../domain/chest-game';
import { CourseChestSettingsComponent } from './course-chest-settings.component';

describe('CourseChestSettingsComponent', () => {
  let fixture: ComponentFixture<CourseChestSettingsComponent>;
  let configService: {
    fetch: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let toastService: { show: ReturnType<typeof vi.fn> };

  const defaultConfig: CourseChestConfig = {
    enabled: true,
    rewardCoins: 2,
    cooldownHours: 6,
    jitterPercent: 25,
    expirationHours: null,
  };

  beforeEach(() => {
    configService = {
      fetch: vi.fn(() => of(defaultConfig)),
      save: vi.fn((_id, req) => of({ ...defaultConfig, ...req })),
    };
    toastService = { show: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: CourseChestConfigService, useValue: configService },
        { provide: ToastService, useValue: toastService },
      ],
    });
  });

  afterEach(() => fixture?.destroy());

  function render(courseId = 'course-123'): {
    component: CourseChestSettingsComponent;
    el: HTMLElement;
  } {
    fixture = TestBed.createComponent(CourseChestSettingsComponent);
    fixture.componentRef.setInput('courseId', courseId);
    fixture.detectChanges();
    return {
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('loads configuration on mount and sets signals', async () => {
    const { component } = render();
    await fixture.whenStable();

    expect(configService.fetch).toHaveBeenCalledWith('course-123');
    const protectedComp = component as unknown as {
      enabled: () => boolean;
      rewardCoins: () => number;
      cooldownHours: () => number;
      hasExpiration: () => boolean;
      hasChanges: () => boolean;
      isValid: () => boolean;
    };
    expect(protectedComp.enabled()).toBe(true);
    expect(protectedComp.rewardCoins()).toBe(2);
    expect(protectedComp.cooldownHours()).toBe(6);
    expect(protectedComp.hasExpiration()).toBe(false);
    expect(protectedComp.hasChanges()).toBe(false);
    expect(protectedComp.isValid()).toBe(true);
  });

  it('treats expirationHours 0 as no expiration, so there are no phantom changes', async () => {
    configService.fetch.mockReturnValue(of({ ...defaultConfig, expirationHours: 0 }));
    const { component } = render();
    await fixture.whenStable();

    const comp = component as unknown as {
      hasChanges: () => boolean;
      hasExpiration: () => boolean;
    };
    expect(comp.hasExpiration()).toBe(false);
    expect(comp.hasChanges()).toBe(false);
  });

  it('resyncs the form with what the server saved', async () => {
    configService.save.mockReturnValue(of({ ...defaultConfig, rewardCoins: 10 }));
    const { component } = render();
    await fixture.whenStable();

    const comp = component as unknown as {
      onCoinsChange(val: string): void;
      save(): void;
      rewardCoins: () => number;
      hasChanges: () => boolean;
    };
    comp.onCoinsChange('500');
    comp.save();

    expect(comp.rewardCoins()).toBe(10);
    expect(comp.hasChanges()).toBe(false);
  });

  it('detects changes when user modifies reward coins', async () => {
    const { component } = render();
    await fixture.whenStable();

    const protectedComp = component as unknown as {
      onCoinsChange(val: string): void;
      hasChanges: () => boolean;
      rewardCoins: () => number;
    };

    protectedComp.onCoinsChange('5');
    expect(protectedComp.rewardCoins()).toBe(5);
    expect(protectedComp.hasChanges()).toBe(true);
  });

  it('saves updated configuration successfully and shows toast', async () => {
    const { component } = render();
    await fixture.whenStable();

    const protectedComp = component as unknown as {
      onCoinsChange(val: string): void;
      save(): void;
      saving: () => boolean;
      hasChanges: () => boolean;
    };

    protectedComp.onCoinsChange('4');
    protectedComp.save();

    expect(configService.save).toHaveBeenCalledWith('course-123', {
      enabled: true,
      rewardCoins: 4,
      cooldownHours: 6,
      jitterPercent: 25,
      expirationHours: null,
    });
    expect(toastService.show).toHaveBeenCalledWith('success', expect.any(String));
  });

  it('preserves a non-default jitterPercent when saving other settings', async () => {
    configService.fetch.mockReturnValue(of({ ...defaultConfig, jitterPercent: 40 }));
    const { component } = render();
    await fixture.whenStable();

    const protectedComp = component as unknown as {
      onCoinsChange(val: string): void;
      save(): void;
    };

    protectedComp.onCoinsChange('6');
    protectedComp.save();

    expect(configService.save).toHaveBeenCalledWith('course-123', {
      enabled: true,
      rewardCoins: 6,
      cooldownHours: 6,
      jitterPercent: 40,
      expirationHours: null,
    });
  });

  it('handles save error and displays error message', async () => {
    configService.save.mockReturnValueOnce(throwError(() => new Error('Server error')));
    const { component } = render();
    await fixture.whenStable();

    const protectedComp = component as unknown as {
      onCoinsChange(val: string): void;
      save(): void;
      errorMessage: () => string;
    };

    protectedComp.onCoinsChange('4');
    protectedComp.save();

    expect(protectedComp.errorMessage()).toBeTruthy();
  });
});
