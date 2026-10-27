import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BadgeCatalog } from '../../data-access/badges/badges.models';
import { GENERIC_ICONS } from '../badge-icons/generic-icons';
import { BadgeCatalogCardComponent } from './badge-catalog-card.component';

const SYSTEM_BADGE: BadgeCatalog = {
  badgeId: 'b-1',
  code: 'FIRST_STEPS',
  name: 'Primeros pasos',
  description: 'Completaste tu primer nodo obligatorio.',
  type: 'CROSS_CUTTING',
  origin: 'SYSTEM',
  criterion: 'SPECIFIC_MANDATORY_NODE',
};

const TEACHER_BADGE: BadgeCatalog = {
  badgeId: 'b-2',
  code: 'GENERIC_STAR',
  name: 'Coleccionista',
  description: 'Insignia por nodo — se otorga al completar el nodo elegido.',
  type: 'PER_NODE',
  origin: 'TEACHER',
  nodeId: 'n-1',
};

describe('BadgeCatalogCardComponent', () => {
  function render(
    badge: BadgeCatalog,
    canManage: boolean,
  ): { fixture: ComponentFixture<BadgeCatalogCardComponent>; el: HTMLElement } {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(BadgeCatalogCardComponent);
    fixture.componentRef.setInput('badge', badge);
    fixture.componentRef.setInput('pixelIcon', GENERIC_ICONS['generic_star']);
    fixture.componentRef.setInput('canManage', canManage);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('writes the type and the origin with a capital letter', () => {
    const { el } = render(TEACHER_BADGE, true);
    // Only the tags: the description is the badge's own text and may say "por nodo" in lower case.
    const tags = [...el.querySelectorAll('generic-badge')].map(b => b.textContent?.trim() ?? '');
    expect(tags).toContain('Por nodo');
    expect(tags).toContain('Propia');
    expect(tags).not.toContain('por nodo');
  });

  it('marks a system badge as such and offers no actions on it, even to a teacher', () => {
    const { el } = render(SYSTEM_BADGE, true);
    expect(el.textContent).toContain('Del sistema');
    expect(el.textContent).toContain('Transversal');
    expect(el.querySelectorAll('.catalog-card-edit')).toHaveLength(0);
    expect(el.querySelectorAll('.catalog-card-delete')).toHaveLength(0);
  });

  it('is labelled by its own name so a screen reader announces one article per badge', () => {
    const { el } = render(TEACHER_BADGE, true);
    const article = el.querySelector('article');
    const labelledBy = article?.getAttribute('aria-labelledby');
    expect(labelledBy).toBe('badge-title-b-2');
    expect(el.querySelector(`#${labelledBy}`)?.textContent).toContain('Coleccionista');
  });

  it('emits the badge when a teacher edits or removes their own', () => {
    const { fixture, el } = render(TEACHER_BADGE, true);
    const edited: BadgeCatalog[] = [];
    const removed: BadgeCatalog[] = [];
    fixture.componentInstance.edit.subscribe(b => edited.push(b));
    fixture.componentInstance.remove.subscribe(b => removed.push(b));

    el.querySelector<HTMLButtonElement>('.catalog-card-edit button')?.click();
    el.querySelector<HTMLButtonElement>('.catalog-card-delete button')?.click();

    expect(edited).toEqual([TEACHER_BADGE]);
    expect(removed).toEqual([TEACHER_BADGE]);
  });

  it('shows no actions to someone who cannot manage the catalog', () => {
    const { el } = render(TEACHER_BADGE, false);
    expect(el.querySelectorAll('.catalog-card-edit, .catalog-card-delete')).toHaveLength(0);
  });
});
