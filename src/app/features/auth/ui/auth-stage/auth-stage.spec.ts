import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { AppearanceService, GenericSegmented, ThemeService } from '@2026-p4-fe/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthStage } from './auth-stage';
import { AuthStageController } from './auth-stage.controller';

@Component({
  standalone: true,
  template: `
    <input id="email" type="email" />
    <input id="password" type="password" />
  `,
})
class StepStub {}

describe('AuthStage', () => {
  let fixture: ComponentFixture<AuthStage>;
  let host: HTMLElement;
  let controller: AuthStageController;

  const mood = (): string | null =>
    host.querySelector('app-auth-mascot [data-mood]')?.getAttribute('data-mood') ?? null;
  const field = (id: string): HTMLInputElement => host.querySelector<HTMLInputElement>(`#${id}`)!;

  async function create(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [AuthStage],
      providers: [provideRouter([{ path: 'step', component: StepStub }]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AuthStage);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/step');
    fixture.detectChanges();
    controller = fixture.debugElement.injector.get(AuthStageController);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the active step inside the card', async () => {
    await create();

    expect(host.querySelector('section.card #email')).not.toBeNull();
    expect(host.querySelector('app-auth-mascot')).not.toBeNull();
  });

  it('hides the mascot on the staff invitation', async () => {
    TestBed.configureTestingModule({
      imports: [AuthStage],
      providers: [
        provideRouter([{ path: 'staff-invitation', component: StepStub }]),
        provideSpanishI18n(),
      ],
    });
    fixture = TestBed.createComponent(AuthStage);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/staff-invitation');
    fixture.detectChanges();

    expect(host.querySelector('section.card #email')).not.toBeNull();
    expect(host.querySelector('app-auth-mascot')).toBeNull();
    expect(host.querySelector('.rig.plain')).not.toBeNull();
  });

  it('keeps the mascot idle until a password field takes the focus', async () => {
    await create();
    expect(mood()).toBe('idle');

    field('password').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(mood()).toBe('shy');

    field('password').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
    expect(mood()).toBe('idle');
  });

  it('does not cover its eyes for other fields', async () => {
    await create();

    field('email').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    expect(mood()).toBe('idle');
  });

  it('lets a reaction of the step win over the focus', async () => {
    await create();
    field('password').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    controller.react('oops');
    fixture.detectChanges();

    expect(mood()).toBe('oops');
  });

  it('makes the mascot hang on the card while it spins', async () => {
    vi.useFakeTimers();
    await create();

    controller.turn(() => undefined);
    fixture.detectChanges();

    expect(host.querySelector('.rig')?.classList).toContain('spin');
    expect(host.querySelector('app-auth-mascot [data-pose]')?.getAttribute('data-pose')).toBe(
      'hang',
    );
  });

  it('focuses the first field of the new step once the spin ends', async () => {
    vi.useFakeTimers();
    await create();

    controller.turn(() => undefined);
    fixture.detectChanges();
    vi.advanceTimersByTime(1300);
    fixture.detectChanges();

    expect(document.activeElement).toBe(field('email'));
  });

  it('switches the theme and the appearance of the app', async () => {
    await create();
    const theme = TestBed.inject(ThemeService);
    const appearance = TestBed.inject(AppearanceService);
    const setTheme = vi.spyOn(theme, 'set');
    const setAppearance = vi.spyOn(appearance, 'set');
    const [themeSwitch, appearanceSwitch] = fixture.debugElement
      .queryAll(By.directive(GenericSegmented))
      .map(element => element.componentInstance as GenericSegmented);

    // A model only emits on a change, and both services keep their state between specs.
    const nextTheme = theme.theme() === 'light' ? 'dark' : 'light';
    const nextAppearance = appearance.appearance() === 'sober' ? 'arcade' : 'sober';

    themeSwitch.value.set(nextTheme);
    appearanceSwitch.value.set(nextAppearance);

    expect(setTheme).toHaveBeenCalledWith(nextTheme);
    expect(setAppearance).toHaveBeenCalledWith(nextAppearance);
  });
});
