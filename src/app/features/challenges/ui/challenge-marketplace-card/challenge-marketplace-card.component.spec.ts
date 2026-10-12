import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MarketplaceChallenge } from '../../types/challenge-marketplace';
import { ChallengeMarketplaceCardComponent } from './challenge-marketplace-card.component';

const challenge: MarketplaceChallenge = {
  id: 'challenge-1',
  title: 'Recursión básica',
  difficulty: 'MEDIUM',
  type: 'THEORETICAL',
  authorId: 'teacher-1',
  sourceVersion: 3,
  sharingId: 'sharing-1',
  sharedAt: '2026-10-11T15:00:00Z',
};

describe('ChallengeMarketplaceCardComponent', () => {
  let fixture: ComponentFixture<ChallengeMarketplaceCardComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeMarketplaceCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeMarketplaceCardComponent);
    fixture.componentRef.setInput('challenge', challenge);
    fixture.componentRef.setInput('difficultyLabel', 'Intermedio');
    fixture.componentRef.setInput('sharedAtText', '11/10/2026');
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  it('shows the title, the theoretical type and the difficulty label', () => {
    expect(root.textContent).toContain('Recursión básica');
    const badges = Array.from(root.querySelectorAll('generic-badge')).map(badge =>
      badge.textContent?.trim(),
    );
    expect(badges).toEqual(['Teórico', 'Intermedio']);
  });

  it('shows the raw author id, the formatted date and the shared version', () => {
    const values = Array.from(root.querySelectorAll('dd')).map(value => value.textContent?.trim());
    expect(values).toEqual(['teacher-1', '11/10/2026', '3']);
  });

  it('keeps the machine-readable publication instant on the time element', () => {
    expect(root.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-11T15:00:00Z');
  });

  it('labels the article with its own heading so screen readers announce the title', () => {
    const article = root.querySelector('article')!;
    const headingId = article.getAttribute('aria-labelledby')!;
    expect(headingId).toBe('marketplace-card-challenge-1');
    expect(root.querySelector('#' + headingId)?.textContent).toContain('Recursión básica');
  });

  it('shows the practical type badge for a practical challenge', () => {
    fixture.componentRef.setInput('challenge', { ...challenge, type: 'PRACTICAL' });
    fixture.detectChanges();

    expect(root.querySelector('generic-badge')?.textContent?.trim()).toBe('Práctico');
  });

  it('uses the heading level the page asks for', () => {
    fixture.componentRef.setInput('headingLevel', 2);
    fixture.detectChanges();

    const heading = root.querySelector('[role="heading"]')!;
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.textContent).toContain('Recursión básica');
  });

  it('emits the challenge from its translated, named preview action', () => {
    let requested: MarketplaceChallenge | undefined;
    fixture.componentInstance.previewRequested.subscribe(value => (requested = value));
    const previewButton = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Vista previa de Recursión básica"]',
    );

    expect(previewButton).not.toBeNull();
    previewButton?.click();

    expect(requested).toEqual(challenge);
  });
});
