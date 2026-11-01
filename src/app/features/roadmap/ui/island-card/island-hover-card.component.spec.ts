import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../domain/world-gen/world-types';
import { IslandHoverCardComponent } from './island-hover-card.component';

const SECTION = { id: 'z1', title: 'Zona 1', description: '', modules: [] } as unknown as Section;

const tower = (id: string): Section['modules'][number] => ({
  id,
  title: id,
  description: '',
  order: 0,
  iconKey: 'generic_book',
  attachments: [],
});

describe('IslandHoverCardComponent', () => {
  function mount(section: Section): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(IslandHoverCardComponent);
    fixture.componentRef.setInput('section', section);
    fixture.componentRef.setInput('emoji', '🌿');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('says which unit a zone belongs to', () => {
    const root = mount({ ...SECTION, parentTitle: 'Bases de Datos' });

    expect(root.querySelector('.hover-zone')?.textContent).toContain('Zona de Bases de Datos');
  });

  it('keeps the whole phrase of a long unit name in its title, to cut it inside the badge', () => {
    const long = 'Fundamentos de Bases de Datos Relacionales y No Relacionales de la Cursada';
    const root = mount({ ...SECTION, parentTitle: long });
    const zone = root.querySelector<HTMLElement>('.hover-zone');

    expect(zone?.textContent).toContain(`Zona de ${long}`);
    expect(zone?.getAttribute('title')).toContain(`Zona de ${long}`);
  });

  it('does not show the zone badge for a unit', () => {
    const root = mount({ ...SECTION, zoneCount: 2 });

    expect(root.querySelector('.hover-zone')).toBeNull();
    expect(root.textContent).toContain('2 zonas');
  });

  describe('the stars', () => {
    function starsOf(inputs: Record<string, unknown>): string | undefined {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      const fixture = TestBed.createComponent(IslandHoverCardComponent);
      fixture.componentRef.setInput('section', {
        ...SECTION,
        modules: [tower('t1'), tower('t2')],
      });
      fixture.componentRef.setInput('emoji', '🌿');
      for (const [name, value] of Object.entries(inputs)) {
        fixture.componentRef.setInput(name, value);
      }
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector('.hover-stars')?.textContent;
    }

    it('count the contents read and the challenges passed, out of both', () => {
      expect(starsOf({ total: 3, visited: 1, passed: 1 })?.trim()).toBe('2/5');
    });

    it('are not shown to a teacher', () => {
      expect(starsOf({ total: 3, visited: 1, passed: 1, showStars: false })).toBeUndefined();
    });
  });
});
