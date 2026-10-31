import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { GenericAchievementBadge } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BadgeCelebrationComponent } from './badge-celebration.component';

const badge = (id: string, label: string): GenericAchievementBadge => ({
  id,
  label,
  earned: true,
  description: `Motivo de ${label}`,
});

describe('BadgeCelebrationComponent', () => {
  let fixture: ComponentFixture<BadgeCelebrationComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(BadgeCelebrationComponent);
  });

  function show(
    badges: GenericAchievementBadge[],
    variant: 'neon' | 'simple' = 'simple',
  ): HTMLElement {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('variant', variant);
    fixture.componentRef.setInput('badges', badges);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  describe('simple variant (outside the 3D roadmap)', () => {
    it('shows one badge as a hero, without a carousel', () => {
      const el = show([badge('b-1', 'Primeros pasos')]);

      expect(el.textContent).toContain('Primeros pasos');
      expect(el.textContent).toContain('Motivo de Primeros pasos');
      expect(el.querySelector('.simple-nav')).toBeNull();
      expect(el.querySelector('.simple-position')).toBeNull();
    });

    it('shows several badges one at a time and moves between them', () => {
      const el = show([badge('b-1', 'Primera'), badge('b-2', 'Segunda'), badge('b-3', 'Tercera')]);

      expect(el.querySelector('.simple-name')?.textContent).toContain('Primera');
      expect(el.querySelector('.simple-position')?.textContent).toContain('1 de 3');

      ([...el.querySelectorAll('.simple-nav generic-button')][1] as HTMLElement).click();
      fixture.detectChanges();

      expect(el.querySelector('.simple-name')?.textContent).toContain('Segunda');
      expect(el.querySelector('.simple-position')?.textContent).toContain('2 de 3');
    });

    it('starts again from the first badge when it opens with new ones', () => {
      const el = show([badge('b-1', 'Primera'), badge('b-2', 'Segunda')]);
      ([...el.querySelectorAll('.simple-nav generic-button')][1] as HTMLElement).click();
      fixture.detectChanges();

      fixture.componentRef.setInput('badges', [badge('b-3', 'Nueva'), badge('b-4', 'Otra')]);
      fixture.detectChanges();

      expect(el.querySelector('.simple-name')?.textContent).toContain('Nueva');
    });
  });

  describe('neon variant (3D roadmap)', () => {
    it('is an accessible dialog with the gold title and the badge', () => {
      const el = show([badge('b-1', 'Primeros pasos')], 'neon');
      const panel = el.querySelector('.panel');

      expect(panel?.getAttribute('role')).toBe('dialog');
      expect(panel?.getAttribute('aria-modal')).toBe('true');
      expect(el.querySelector('.title')?.textContent).toContain('¡Ganaste una insignia!');
      expect(el.querySelector('.name')?.textContent).toContain('Primeros pasos');
      expect(el.querySelector('.carousel')).toBeNull();
    });

    it('closes with Escape and on the backdrop, but not on a click inside', () => {
      const el = show([badge('b-1', 'Primeros pasos')], 'neon');
      const closed: boolean[] = [];
      fixture.componentInstance.openChange.subscribe(value => closed.push(value));

      el.querySelector<HTMLElement>('.panel')!.click();
      expect(closed).toEqual([]);

      el.querySelector<HTMLElement>('.backdrop')!.click();
      expect(closed).toEqual([false]);

      el.querySelector('.panel')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closed).toEqual([false, false]);
    });

    it('moves between several badges in the carousel', () => {
      const el = show([badge('b-1', 'Primera'), badge('b-2', 'Segunda')], 'neon');

      expect(el.querySelector('.position')?.textContent).toContain('1 de 2');
      ([...el.querySelectorAll('.carousel generic-button')][1] as HTMLElement).click();
      fixture.detectChanges();

      expect(el.querySelector('.name')?.textContent).toContain('Segunda');
    });
  });
});
