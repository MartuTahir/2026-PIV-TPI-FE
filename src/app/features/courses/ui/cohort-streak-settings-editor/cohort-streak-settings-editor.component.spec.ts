import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericInput } from '@2026-p4-fe/ui';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { streakSettingsFixture } from '../../data-access/course-streaks.testing';
import { CohortStreakSettingsEditorComponent } from './cohort-streak-settings-editor.component';

const es = spanishI18n();

describe('CohortStreakSettingsEditorComponent', () => {
  let fixture: ComponentFixture<CohortStreakSettingsEditorComponent>;
  let component: CohortStreakSettingsEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortStreakSettingsEditorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortStreakSettingsEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', streakSettingsFixture());
    fixture.detectChanges();
  });

  it('explains how changes apply and each of the three groups in paged helps', () => {
    const topics = fixture.debugElement
      .queryAll(By.directive(HelpHintComponent))
      .map(element => (element.componentInstance as HelpHintComponent).topic()?.id);
    expect(topics).toEqual([
      'streakChanges',
      'streakTimezone',
      'streakDailyGoal',
      'streakDailyStreak',
      'streakChallengeStreak',
    ]);
    expect(
      fixture.debugElement
        .queryAll(By.directive(HelpHintComponent))
        .every(
          element =>
            (element.componentInstance as HelpHintComponent).topic()?.stepKeys.length === 3,
        ),
    ).toBe(true);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain(es.t('courses.help.streakChanges.title'));
    // The consequences live in the help, not in a callout above the fields.
    expect(text).not.toContain(es.t('courses.help.streakChanges.step1'));
  });

  it('shows the zone of the platform as text, with no control to change it', () => {
    const zone = (fixture.nativeElement as HTMLElement).querySelector('.timezone');
    expect(zone?.textContent).toContain(`${es.t('courses.streaks.fields.timezone')}:`);
    expect(zone?.textContent).toContain('Buenos Aires, Argentina (GMT-3)');
    // What the zone is for lives in the help beside it, not in a line of text below.
    expect(zone?.textContent).not.toContain(es.t('courses.help.streakTimezone.step1'));
    expect(zone?.querySelector('input, select, [role="combobox"]')).toBeNull();
  });

  it('does not count a cohort saved in another zone as an unsaved change', () => {
    fixture.componentRef.setInput('settings', { ...streakSettingsFixture(), timezone: 'UTC' });
    fixture.detectChanges();
    expect(component.dirty()).toBe(false);
    expect(component.payload()?.timezone).toBe('America/Argentina/Buenos_Aires');
  });

  it('tells a bonus above the maximum apart from an invalid number', () => {
    component.updateEnabled('dailyGoal', true);
    component.updateNumber('dailyGoal', 'bonusXp', '99999999999999999999');
    expect(component.fieldError('dailyGoal.bonusXp')).toBe(
      'courses.streaks.validation.maximumReward',
    );
    expect(component.payload()).toBeNull();
  });

  it('updates from kit events and hands over the complete settings', () => {
    component.updateEnabled('dailyGoal', true);
    component.updateEnabled('dailyStreak', true);
    component.updateNumber('dailyGoal', 'targetChallenges', '5');
    component.updateRule('DAILY_GOAL');
    const payload = component.payload();
    expect(payload?.dailyGoal).toEqual({
      enabled: true,
      targetChallenges: 5,
      bonusXp: 50,
      bonusCoins: 100,
    });
    expect(payload?.dailyStreak.dayRule).toBe('DAILY_GOAL');
    expect(payload?.challengeStreak).toEqual(streakSettingsFixture().challengeStreak);
  });

  it('does not edit numeric fields or rules while their groups are disabled', () => {
    const before = component.draft();

    component.updateNumber('dailyGoal', 'targetChallenges', '9');
    component.updateRule('DAILY_GOAL');

    expect(component.draft()).toEqual(before);
    expect(component.dirty()).toBe(false);
  });

  it('does not mutate its input and resets after discarding or receiving saved settings', () => {
    const original = component.settings();
    component.updateEnabled('dailyGoal', true);
    expect(original.dailyGoal.enabled).toBe(false);
    expect(component.dirty()).toBe(true);
    component.discard();
    expect(component.dirty()).toBe(false);
    component.updateEnabled('dailyGoal', true);
    const saved = streakSettingsFixture();
    saved.dailyGoal.enabled = true;
    fixture.componentRef.setInput('settings', saved);
    fixture.detectChanges();
    expect(component.dirty()).toBe(false);
  });

  it('keeps invalid input, reports it and marks the field once errors are shown', () => {
    component.updateEnabled('dailyStreak', true);
    component.updateNumber('dailyStreak', 'minDays', '');
    component.showErrors();
    fixture.detectChanges();
    expect(component.payload()).toBeNull();
    expect(component.invalid()).toBe(true);
    expect(component.draft().groups.dailyStreak.values.minDays).toBe('');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-invalid="true"]'),
    ).not.toBeNull();
  });

  it('validates the rule before handing over the settings', () => {
    component.updateEnabled('dailyStreak', true);
    component.updateRule('INVALID');
    component.showErrors();
    expect(component.payload()).toBeNull();
    expect(component.fieldError('dailyStreak.dayRule')).toBe('courses.streaks.validation.dayRule');
  });

  for (const locked of ['readOnly', 'saving']) {
    it(`blocks edits and discard while ${locked}`, () => {
      component.updateEnabled('dailyGoal', true);
      fixture.componentRef.setInput(locked, true);
      fixture.detectChanges();
      component.updateEnabled('dailyGoal', false);
      component.updateNumber('dailyGoal', 'targetChallenges', '9');
      component.discard();
      expect(component.draft().groups.dailyGoal.enabled).toBe(true);
      expect(component.draft().groups.dailyGoal.values.targetChallenges).toBe('3');
      expect(
        fixture.debugElement
          .queryAll(By.directive(GenericInput))
          .every(element => (element.componentInstance as GenericInput).disabled()),
      ).toBe(true);
    });
  }

  it('marks the fields the server rejected while retaining the draft', () => {
    component.updateEnabled('dailyGoal', true);
    component.updateNumber('dailyGoal', 'bonusXp', '70');
    fixture.componentRef.setInput('serverFields', new Set(['dailyGoal.bonusXp']));
    fixture.detectChanges();
    expect(component.draft().groups.dailyGoal.values.bonusXp).toBe('70');
    expect(component.fieldError('dailyGoal.bonusXp')).toBe('courses.streaks.validation.server');
  });

  it('guards unsaved changes, reuses a pending confirmation, and supports cancel and confirm', async () => {
    expect(component.canLeave()).toBe(true);
    component.updateEnabled('dailyGoal', true);
    const cancelled = component.canLeave();
    expect(component.canLeave()).toBe(cancelled);
    expect(component.leaveOpen()).toBe(true);
    component.finishLeave(false);
    expect(await cancelled).toBe(false);
    const confirmed = component.canLeave();
    component.finishLeave(true);
    expect(await confirmed).toBe(true);
    expect(component.dirty()).toBe(true);
  });
});
