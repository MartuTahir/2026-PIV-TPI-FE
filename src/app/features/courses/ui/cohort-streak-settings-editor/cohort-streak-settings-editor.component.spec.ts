import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericCombobox, GenericInput } from '@2026-p4-fe/ui';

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

  it('picks the timezone from a searchable list that holds the saved zone once', () => {
    const combobox = fixture.debugElement.query(By.directive(GenericCombobox))
      .componentInstance as GenericCombobox;
    expect(combobox.value()).toBe('America/Argentina/Cordoba');
    expect(combobox.searchable()).toBe(true);
    const saved = combobox.options().filter(option => option.value === 'America/Argentina/Cordoba');
    expect(saved.length).toBe(1);
    expect(component.dirty()).toBe(false);
    combobox.value.set('UTC');
    expect(component.draft().timezone).toBe('UTC');
    expect(component.dirty()).toBe(true);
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
    component.updateTimezone('UTC');
    fixture.componentRef.setInput('settings', { ...streakSettingsFixture(), timezone: 'UTC' });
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

  it('validates timezone and rule before handing over the settings', () => {
    component.updateTimezone('No/Zone');
    component.updateEnabled('dailyStreak', true);
    component.updateRule('INVALID');
    component.showErrors();
    expect(component.payload()).toBeNull();
    expect(component.fieldError('timezone')).toBe('courses.streaks.validation.timezone');
    expect(component.fieldError('dailyStreak.dayRule')).toBe('courses.streaks.validation.dayRule');
  });

  for (const locked of ['readOnly', 'saving']) {
    it(`blocks edits and discard while ${locked}`, () => {
      component.updateEnabled('dailyGoal', true);
      fixture.componentRef.setInput(locked, true);
      fixture.detectChanges();
      component.updateTimezone('UTC');
      component.updateEnabled('dailyGoal', false);
      component.updateNumber('dailyGoal', 'targetChallenges', '9');
      component.discard();
      expect(component.draft().timezone).toBe('America/Argentina/Cordoba');
      expect(component.draft().groups.dailyGoal.enabled).toBe(true);
      expect(component.draft().groups.dailyGoal.values.targetChallenges).toBe('3');
      expect(
        fixture.debugElement
          .queryAll(By.directive(GenericInput))
          .every(element => (element.componentInstance as GenericInput).disabled()),
      ).toBe(true);
      expect(
        (
          fixture.debugElement.query(By.directive(GenericCombobox))
            .componentInstance as GenericCombobox
        ).disabled(),
      ).toBe(true);
    });
  }

  it('marks the fields the server rejected while retaining the draft', () => {
    component.updateTimezone('UTC');
    fixture.componentRef.setInput('serverFields', new Set(['timezone']));
    fixture.detectChanges();
    expect(component.draft().timezone).toBe('UTC');
    expect(component.fieldError('timezone')).toBe('courses.streaks.validation.server');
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
