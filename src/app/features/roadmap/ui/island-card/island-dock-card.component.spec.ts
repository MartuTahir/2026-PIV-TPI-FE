import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../domain/world-gen/world-types';
import { IslandDockCardComponent } from './island-dock-card.component';

const SECTION = { id: 'u2', title: 'Unidad 2', description: '', modules: [] } as unknown as Section;

const tower = (id: string): Section['modules'][number] => ({
  id,
  title: id,
  description: '',
  order: 0,
  iconKey: 'generic_book',
  attachments: [],
});

describe('IslandDockCardComponent', () => {
  function mount(lockedMessage: string | null): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(IslandDockCardComponent);
    fixture.componentRef.setInput('section', SECTION);
    fixture.componentRef.setInput('label', 'Entrar');
    fixture.componentRef.setInput('lockedMessage', lockedMessage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('says which units to complete and does not let the student enter a locked unit', () => {
    const root = mount('Para entrar completá la unidad: Unidad 1');

    expect(root.textContent).toContain('Para entrar completá la unidad: Unidad 1');
    expect(root.textContent).toContain('Bloqueada');
    expect(root.querySelector<HTMLButtonElement>('button.island-enter')?.disabled).toBe(true);
  });

  describe('what the unit holds', () => {
    const moduleOf = (id: string, chests: number): Section['modules'][number] => ({
      id,
      title: id,
      description: '',
      order: 0,
      iconKey: 'generic_book',
      attachments: Array.from({ length: chests }, (_, i) => ({
        id: `${id}-c${i}`,
        title: `C${i}`,
        type: 'document',
      })),
    });

    function mountWith(modules: Section['modules'], chests: number): string {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      const fixture = TestBed.createComponent(IslandDockCardComponent);
      fixture.componentRef.setInput('section', { ...SECTION, modules });
      fixture.componentRef.setInput('label', 'Entrar');
      fixture.componentRef.setInput('total', chests);
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement)
        .querySelector('.island-stats')!
        .textContent.replace(/\s+/g, ' ')
        .trim();
    }

    it('says the towers and the contents when it has both', () => {
      const text = mountWith([moduleOf('d1', 3), moduleOf('d2', 0)], 3);

      expect(text).toContain('2 torres');
      expect(text).toContain('3 contenidos');
    });

    it('says the singular of each', () => {
      const text = mountWith([moduleOf('d1', 1)], 1);

      expect(text).toContain('1 torre');
      expect(text).toContain('1 contenido');
    });

    it('says only the contents of a unit without challenges, not "0 torres"', () => {
      const text = mountWith([moduleOf('__content_u2', 1)], 1);

      expect(text).toContain('1 contenido');
      expect(text).not.toContain('torre');
    });

    it('says only the towers of a unit with no contents', () => {
      const text = mountWith([moduleOf('d1', 0)], 0);

      expect(text).toContain('1 torre');
      expect(text).not.toContain('contenido');
    });
  });

  describe('a zone of a unit with a long name', () => {
    const LONG = 'Fundamentos de Bases de Datos Relacionales y No Relacionales de la Cursada';

    function mountZone(): HTMLElement {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      const fixture = TestBed.createComponent(IslandDockCardComponent);
      fixture.componentRef.setInput('section', { ...SECTION, parentTitle: LONG });
      fixture.componentRef.setInput('label', 'Entrar');
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('keeps the whole phrase in the title and cuts it inside the badge, not over the button', () => {
      const root = mountZone();
      const zone = root.querySelector<HTMLElement>('.island-zone');

      expect(zone?.textContent).toContain(`Zona de ${LONG}`);
      expect(zone?.getAttribute('title')).toContain(`Zona de ${LONG}`);
    });
  });

  describe('the stars', () => {
    function stars(inputs: Record<string, unknown>): string | undefined {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      const fixture = TestBed.createComponent(IslandDockCardComponent);
      fixture.componentRef.setInput('section', {
        ...SECTION,
        modules: [tower('t1'), tower('t2')],
      });
      fixture.componentRef.setInput('label', 'Entrar');
      for (const [name, value] of Object.entries(inputs)) {
        fixture.componentRef.setInput(name, value);
      }
      fixture.detectChanges();
      const progress = (fixture.nativeElement as HTMLElement).querySelector('.island-progress');
      return progress?.textContent?.replace(/\s+/g, ' ');
    }

    it('count the contents read and the challenges passed, out of both', () => {
      // 3 contents (1 read) and 2 towers (1 passed): 2 of 5
      expect(stars({ total: 3, visited: 1, passed: 1 })).toContain('2/5 completados');
    });

    it('are all earned only when everything is read and passed', () => {
      expect(stars({ total: 3, visited: 3, passed: 2 })).toContain('5/5 completados');
    });

    it('are not shown to a teacher', () => {
      expect(stars({ total: 3, visited: 1, passed: 1, showStars: false })).toBeUndefined();
    });
  });

  describe('the look', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    });

    function card(section: Partial<Section>, complete = false): HTMLElement {
      const fixture = TestBed.createComponent(IslandDockCardComponent);
      fixture.componentRef.setInput('section', { ...SECTION, ...section });
      fixture.componentRef.setInput('label', 'Entrar');
      fixture.componentRef.setInput('complete', complete);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('takes the colours of the biome of the unit', () => {
      const frame = (biome: Section['biome']): string | undefined =>
        card({ biome })
          .querySelector<HTMLElement>('.island-card')
          ?.style.getPropertyValue('--frame');

      expect(frame('snow')).toBe('#d8ecf9');
      expect(frame('lava')).not.toBe(frame('snow'));
      // a unit with no biome looks like the meadow
      expect(frame(undefined)).toBe(frame('meadow'));
    });

    it('grows the ornament of its biome over the card', () => {
      const flora = (biome: Section['biome']): string | undefined =>
        card({ biome })
          .querySelector<HTMLElement>('.island-card')
          ?.style.getPropertyValue('--flora');

      expect(flora('snow')).toContain('data:image/svg+xml');
      expect(flora('lava')).not.toBe(flora('snow'));
    });

    it('says nothing about the description of a unit that has none', () => {
      const root = card({ description: '' });

      expect(root.querySelector('.island-desc')).toBeNull();
      expect(root.textContent).not.toContain('Sin descripción');
    });

    it('shows the description of a unit that has one', () => {
      const root = card({ description: 'Todo sobre tablas' });

      expect(root.querySelector('.island-desc')?.textContent).toContain('Todo sobre tablas');
    });

    it('marks a complete island with a seal', () => {
      expect(card({}, true).querySelector('.island-seal')).not.toBeNull();
      expect(card({}, false).querySelector('.island-seal')).toBeNull();
    });
  });

  it('lets the student enter an open unit', () => {
    const root = mount(null);

    expect(root.querySelector('.island-lock')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('button.island-enter')?.disabled).toBe(false);
  });
});
