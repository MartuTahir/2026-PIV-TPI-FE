import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CommunityAboutComponent, humanDuration } from './community-about.component';

describe('humanDuration', () => {
  it.each([
    [null, null],
    [30, { unit: 'seconds', count: 30 }],
    [600, { unit: 'minutes', count: 10 }],
    [7200, { unit: 'hours', count: 2 }],
    [172800, { unit: 'days', count: 2 }],
  ])('formats %s', (seconds, expected) => {
    expect(humanDuration(seconds)).toEqual(expected);
  });
});

describe('CommunityAboutComponent', () => {
  let fixture: ComponentFixture<CommunityAboutComponent>;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityAboutComponent],
      providers: [provideFakeI18n()],
    });
    fixture = TestBed.createComponent(CommunityAboutComponent);
  });

  it('shows the name and the rules placeholder with a badge, and not the forum description (the hero has it)', () => {
    fixture.componentRef.setInput('name', 'Programación IV');
    fixture.detectChanges();

    expect(root().querySelector('.about-name')?.textContent).toContain('Programación IV');
    expect(root().querySelector('.about-description')).toBeNull();
    expect(root().querySelector('.rules generic-badge')?.textContent).toContain(
      'community.about.rules.soon',
    );
  });

  it('shows the four numbers, with a dash while there is no median', () => {
    fixture.componentRef.setInput('stats', {
      posts: 12,
      questionsUnanswered: 3,
      activeParticipants: 5,
      medianFirstResponseSeconds: null,
    });
    fixture.detectChanges();
    const values = Array.from(root().querySelectorAll('.stat-value')).map(v =>
      v.textContent?.trim(),
    );

    expect(values.slice(0, 3)).toEqual(['12', '3', '5']);
    expect(values[3]).toContain('—');
  });

  it('keeps the rest of the block when the numbers fail', () => {
    fixture.componentRef.setInput('name', 'Programación IV');
    fixture.componentRef.setInput('statsFailed', true);
    fixture.detectChanges();

    expect(root().querySelector('generic-callout')).not.toBeNull();
    expect(root().querySelector('.stats')).toBeNull();
    expect(root().querySelector('.rules')).not.toBeNull();
  });
});
