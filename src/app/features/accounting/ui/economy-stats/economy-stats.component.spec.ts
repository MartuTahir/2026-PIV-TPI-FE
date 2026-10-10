import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { EconomyStatsComponent } from './economy-stats.component';

describe('EconomyStatsComponent', () => {
  let fixture: ComponentFixture<EconomyStatsComponent>;
  let host: HTMLElement;
  const [course] = COURSES_FIXTURE;

  const item = (
    id: string,
    kind: string,
    icon: AccountingItem['icon'],
    quantity: number,
  ): AccountingItem => ({
    id,
    name: id,
    icon,
    kind,
    type: 'general',
    quantity,
  });
  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EconomyStatsComponent] }).compileComponents();
    fixture = TestBed.createComponent(EconomyStatsComponent);
    host = fixture.nativeElement as HTMLElement;
    show(course);
  });

  it('shows lives, coins and the XP left to the next level', () => {
    expect(text()).toContain('4/5');
    expect(text()).toContain('450');
    expect(text()).toContain('340 / 700');
    expect(text()).toContain('Nivel 8 · faltan 360 XP para el 9');
  });

  it('says the last level is the maximum instead of pointing to a next one', () => {
    show({ ...course, level: 10, currentXp: 1000, levelXp: 1000 });

    expect(text()).toContain('Nivel 10 · nivel máximo');
    expect(text()).not.toContain('para el 11');
  });

  it('says the XP is unavailable instead of showing a level it does not know', () => {
    show({ ...course, xpUnavailable: true });

    expect(text()).toContain('XP no disponible');
    expect(text()).not.toContain('Nivel');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('counts life potions by their kind, not by the icon they are drawn with', () => {
    show({
      ...course,
      unlockedItems: [item('potion', 'LIFE', 'star', 2), item('shield', 'SHIELD', 'heart', 5)],
    });

    expect(text()).toContain('2 pociones de vida');
  });

  it('uses the singular for a single life potion', () => {
    show({ ...course, unlockedItems: [item('potion', 'LIFE', 'heart', 1)] });

    expect(text()).toContain('1 poción de vida');
  });

  it('offers a shortcut to filter the movements by lives or coins', () => {
    const filter = vi.fn<(resource: string) => void>();
    fixture.componentInstance.filter.subscribe(filter);

    const links = Array.from(host.querySelectorAll<HTMLButtonElement>('button.link'));
    links[0].click();
    links[1].click();

    expect(filter.mock.calls).toEqual([['lives'], ['coins']]);
  });
});
