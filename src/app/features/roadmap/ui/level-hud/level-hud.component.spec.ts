import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import type { StudentLevel } from '../../data-access/roadmap/roadmap.models';
import { LevelHudComponent } from './level-hud.component';

const MID_LEVEL: StudentLevel = {
  level: 1,
  totalXp: 450,
  currentLevelXp: 0,
  nextLevelXp: 500,
  xpToNextLevel: 50,
  maxLevel: false,
};

function render(level: StudentLevel | null | undefined): HTMLElement {
  const fixture = TestBed.createComponent(LevelHudComponent);
  fixture.componentRef.setInput('level', level);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('LevelHudComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n()] }));

  it('shows the level and how much XP is missing for the next one', () => {
    const el = render(MID_LEVEL);

    expect(el.querySelector('generic-level-badge')?.textContent).toMatch(/Nivel\s*1/);
    expect(el.textContent).toContain('Faltan 50 XP para el nivel 2');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('450');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuemax')).toBe('500');
  });

  it('names the XP bar with the visible hint, so screen readers hear what is missing', () => {
    const bar = render(MID_LEVEL).querySelector('[role="progressbar"]');

    expect(bar?.getAttribute('aria-label')).toBe('Faltan 50 XP para el nivel 2');
  });

  it('measures the bar inside the current level, not against the total XP', () => {
    const el = render({
      level: 2,
      totalXp: 600,
      currentLevelXp: 500,
      nextLevelXp: 1200,
      xpToNextLevel: 600,
      maxLevel: false,
    });

    const bar = el.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('100');
    expect(bar?.getAttribute('aria-valuemax')).toBe('700');
  });

  it('on the max level shows «Nivel máximo» and no "missing XP" text', () => {
    const el = render({
      level: 10,
      totalXp: 12500,
      currentLevelXp: 12000,
      nextLevelXp: null,
      xpToNextLevel: null,
      maxLevel: true,
    });

    expect(el.textContent).toContain('Nivel máximo');
    expect(el.textContent).not.toContain('Falta');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('1');
  });

  it('uses the singular when only 1 XP is missing', () => {
    const el = render({ ...MID_LEVEL, totalXp: 499, xpToNextLevel: 1 });

    expect(el.textContent).toContain('Falta 1 XP para el nivel 2');
  });

  it('renders nothing while the level is not available', () => {
    expect(render(undefined).querySelector('.level-hud')).toBeNull();
    expect(render(null).querySelector('.level-hud')).toBeNull();
  });
});
