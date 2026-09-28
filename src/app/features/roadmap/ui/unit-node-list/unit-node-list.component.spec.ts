import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import type { NodeDetail } from '../../data-access/roadmap/roadmap.models';
import { UnitNodeListComponent } from './unit-node-list.component';

describe('UnitNodeListComponent', () => {
  const read: NodeDetail = {
    id: 'n-1',
    status: 'unlocked',
    title: 'Variables y tipos',
    type: 'theory',
    isMandatory: true,
    readByMe: true,
  };
  const pending: NodeDetail = {
    id: 'n-2',
    status: 'unlocked',
    title: 'Condicionales',
    type: 'theory',
    isMandatory: false,
    readByMe: false,
  };
  const locked: NodeDetail = { id: 'n-3', status: 'locked' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnitNodeListComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  function render(nodes: NodeDetail[], selectedNodeId?: string): HTMLElement {
    const fixture: ComponentFixture<UnitNodeListComponent> =
      TestBed.createComponent(UnitNodeListComponent);
    fixture.componentRef.setInput('nodes', nodes);
    fixture.componentRef.setInput('courseCohortId', 'course-1');
    fixture.componentRef.setInput('sectionId', 'u1');
    fixture.componentRef.setInput('selectedNodeId', selectedNodeId);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('writes title, type, obligation and status in text for visible nodes (CA1, CA3)', () => {
    const text = render([read, pending]).textContent ?? '';

    expect(text).toContain('Variables y tipos');
    expect(text).toContain('Leído');
    expect(text).toContain('Obligatorio');
    expect(text).toContain('Condicionales');
    expect(text).toContain('Pendiente');
    expect(text).toContain('Opcional');
    expect(text).toContain('Contenido');
  });

  it('links every visible node to its chest in the unit world', () => {
    const links = [...render([read, pending]).querySelectorAll('a')];

    expect(links.map(a => a.getAttribute('href'))).toEqual([
      '/roadmap/play/course-1/u1?node=n-1',
      '/roadmap/play/course-1/u1?node=n-2',
    ]);
  });

  it('only says that a locked node exists: no title and no link (CA2)', () => {
    const el = render([locked]);

    expect(el.textContent).toContain('Contenido 1 · bloqueado');
    expect(el.textContent).toContain('Bloqueado');
    expect(el.querySelector('a')).toBeNull();
  });

  it('marks the node whose chest the character is at', () => {
    const el = render([read, pending], 'n-2');

    const current = el.querySelector('a[aria-current="location"]');
    expect(current?.textContent).toContain('Condicionales');
  });
});
