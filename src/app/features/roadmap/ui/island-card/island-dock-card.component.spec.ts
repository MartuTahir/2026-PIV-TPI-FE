import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../domain/world-gen/world-types';
import { IslandDockCardComponent } from './island-dock-card.component';

const SECTION = { id: 'u2', title: 'Unidad 2', description: '', modules: [] } as unknown as Section;

describe('IslandDockCardComponent', () => {
  function mount(lockedMessage: string | null): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(IslandDockCardComponent);
    fixture.componentRef.setInput('section', SECTION);
    fixture.componentRef.setInput('emoji', '🌿');
    fixture.componentRef.setInput('biomeLabel', 'Pradera');
    fixture.componentRef.setInput('label', 'Entrar');
    fixture.componentRef.setInput('lockedMessage', lockedMessage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('says which units to complete and does not let the student enter a locked unit', () => {
    const root = mount('Para entrar completá la unidad: Unidad 1');

    expect(root.textContent).toContain('Para entrar completá la unidad: Unidad 1');
    expect(root.textContent).toContain('Bloqueada');
    expect(root.querySelector<HTMLButtonElement>('generic-button button')?.disabled).toBe(true);
  });

  it('lets the student enter an open unit', () => {
    const root = mount(null);

    expect(root.querySelector('.island-lock')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('generic-button button')?.disabled).toBe(false);
  });
});
