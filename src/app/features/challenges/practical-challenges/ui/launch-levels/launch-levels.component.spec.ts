import { beforeEach, describe, expect, it } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import es from '../../../../../../assets/i18n/es.json';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { LAUNCH_LEVELS, LaunchLevelsComponent, launchLevelState } from './launch-levels.component';

const T = es.attemptLaunch.wizard;

describe('launchLevelState', () => {
  it('marks a level before the stage as done', () => {
    expect(launchLevelState(1, 2)).toBe('done');
    expect(launchLevelState(2, 3)).toBe('done');
  });

  it('marks the level of the stage as current', () => {
    expect(launchLevelState(1, 1)).toBe('current');
    expect(launchLevelState(3, 3)).toBe('current');
  });

  it('marks a level after the stage as pending', () => {
    expect(launchLevelState(2, 1)).toBe('pending');
    expect(launchLevelState(3, 1)).toBe('pending');
  });

  it('leaves every level pending on the statement', () => {
    expect(LAUNCH_LEVELS.map(level => launchLevelState(level, 0))).toEqual([
      'pending',
      'pending',
      'pending',
    ]);
  });

  it('marks every level but the last as done on the last stage', () => {
    expect(LAUNCH_LEVELS.map(level => launchLevelState(level, 3))).toEqual([
      'done',
      'done',
      'current',
    ]);
  });
});

describe('LaunchLevelsComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchLevelsComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(
    stage: number,
    spinning: number | null = null,
  ): ComponentFixture<LaunchLevelsComponent> {
    const fixture = TestBed.createComponent(LaunchLevelsComponent);
    fixture.componentRef.setInput('stage', stage);
    fixture.componentRef.setInput('spinning', spinning);
    fixture.detectChanges();
    return fixture;
  }

  function levels(fixture: ComponentFixture<LaunchLevelsComponent>): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.ws'),
    );
  }

  it('draws one hexagon per level, with its test id', () => {
    const buttons = levels(render(1));

    expect(buttons).toHaveLength(3);
    expect(buttons.map(button => button.dataset['testid'])).toEqual([
      'level-1',
      'level-2',
      'level-3',
    ]);
  });

  it('names the strip of levels for screen readers', () => {
    const nav = (render(1).nativeElement as HTMLElement).querySelector('nav');

    expect(nav?.getAttribute('aria-label')).toBe(T.levels);
  });

  it('writes the number, the name and the state of each level', () => {
    const [first, second, third] = levels(render(2));

    expect(first.textContent).toContain(T.stages['1']);
    expect(first.textContent).toContain(T.levelState.done);
    expect(second.textContent).toContain(T.level.replace('{{ n }}', '2'));
    expect(second.textContent).toContain(T.stages['2']);
    expect(second.textContent).toContain(T.levelState.current);
    expect(third.textContent).toContain(T.stages['3']);
    expect(third.textContent).toContain(T.levelState.pending);
  });

  it('shows a star instead of the number on a finished level', () => {
    const [first, second] = levels(render(2));

    expect(first.querySelector('svg.star')).not.toBeNull();
    expect(second.querySelector('svg.star')).toBeNull();
    expect(second.querySelector('.num')?.textContent?.trim()).toBe('2');
  });

  it('marks the current level for assistive technology and styling', () => {
    const buttons = levels(render(2));

    expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual([
      null,
      'step',
      null,
    ]);
    expect(buttons.map(button => button.classList.contains('cur'))).toEqual([false, true, false]);
    expect(buttons.map(button => button.classList.contains('done'))).toEqual([true, false, false]);
  });

  it('plays the level-up only on the level that is spinning', () => {
    const buttons = levels(render(3, 3));

    expect(buttons.map(button => button.classList.contains('spin'))).toEqual([false, false, true]);
  });

  it('plays no level-up when none is spinning', () => {
    const buttons = levels(render(3));

    expect(buttons.some(button => button.classList.contains('spin'))).toBe(false);
  });

  it('takes the levels out of the tab order while the statement is shown', () => {
    const fixture = render(0);

    expect(levels(fixture).every(button => button.getAttribute('tabindex') === '-1')).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('nav')?.classList).not.toContain(
      'entered',
    );
  });

  it('puts the levels back in the tab order once the student enters', () => {
    const fixture = render(1);

    expect(levels(fixture).every(button => !button.hasAttribute('tabindex'))).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('nav')?.classList).toContain(
      'entered',
    );
  });

  it('draws the segment between levels but not after the last one', () => {
    const buttons = levels(render(1));

    expect(buttons.map(button => button.querySelector('.ws-seg') !== null)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('gives each level its hint as a tooltip', () => {
    const buttons = levels(render(1));

    expect(buttons[0].getAttribute('title')).toBe(T.levelHint['1']);
    expect(buttons[2].getAttribute('title')).toBe(T.levelHint['3']);
  });

  it('tells which level the student picked', () => {
    const fixture = render(1);
    const picked: number[] = [];
    fixture.componentInstance.pick.subscribe(level => picked.push(level));

    levels(fixture)[2].click();
    levels(fixture)[0].click();

    expect(picked).toEqual([3, 1]);
  });

  it('follows the stage when the wizard moves', () => {
    const fixture = render(1);

    fixture.componentRef.setInput('stage', 3);
    fixture.detectChanges();

    expect(levels(fixture).map(button => button.classList.contains('done'))).toEqual([
      true,
      true,
      false,
    ]);
    expect(levels(fixture)[2].getAttribute('aria-current')).toBe('step');
  });
});
