import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { TeacherCatalogTableComponent } from './teacher-catalog-table.component';

const draft: Challenge = {
  id: 'draft-1',
  authorId: 'teacher-1',
  title: 'Ordenamiento',
  description: 'Ordenar un arreglo.',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: true,
  currentVersion: 2,
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 3,
  approvalThreshold: 70,
  createdAt: '2026-10-01T00:00:00Z',
};

describe('TeacherCatalogTableComponent', () => {
  let fixture: ComponentFixture<TeacherCatalogTableComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherCatalogTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherCatalogTableComponent);
    fixture.componentRef.setInput('challenges', [draft]);
    fixture.componentRef.setInput('currentUserId', 'teacher-1');
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  it('renders real data, scoped headers and an accessible caption', () => {
    expect(element.querySelector('caption')?.textContent).toContain('Catálogo de desafíos');
    expect(element.querySelectorAll('thead th[scope="col"]').length).toBe(5);
    expect(element.textContent).toContain('Ordenamiento');
    expect(element.textContent).toContain('Versión 2');
    expect(element.textContent).not.toContain('cohorte');
  });

  it('expands and collapses inline with a native button and linked ARIA state', () => {
    const toggle = element.querySelector<HTMLButtonElement>('.expand-trigger')!;
    const detail = element.querySelector<HTMLTableRowElement>('#catalog-detail-draft-1')!;
    expect(toggle.type).toBe('button');
    expect(toggle.getAttribute('aria-controls')).toBe(detail.id);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(detail.hidden).toBe(true);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(detail.hidden).toBe(false);
    expect(detail.textContent).toContain('Ordenar un arreglo.');
    expect(detail.textContent).toContain('70 / 100');
    toggle.click();
    fixture.detectChanges();
    expect(detail.hidden).toBe(true);
  });

  it('emits publishing without mutating data or expanding the row', () => {
    const publish = vi.fn();
    fixture.componentInstance.publish.subscribe(publish);
    element.querySelector<HTMLButtonElement>('button[aria-label="Publicar Ordenamiento"]')!.click();
    expect(publish).toHaveBeenCalledWith(draft);
    expect(draft.status).toBe('DRAFT');
    expect(fixture.componentInstance.expandedIds().size).toBe(0);
  });

  it('preserves edit, history, delete and practical content hand-off outputs', () => {
    const edit = vi.fn();
    const history = vi.fn();
    const remove = vi.fn();
    const content = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);
    fixture.componentInstance.history.subscribe(history);
    fixture.componentInstance.remove.subscribe(remove);
    fixture.componentInstance.content.subscribe(content);
    element.querySelector<HTMLButtonElement>('.expand-trigger')!.click();
    fixture.detectChanges();
    for (const label of ['Historial', 'Editar', 'Cargar contenido', 'Eliminar']) {
      const button = Array.from(element.querySelectorAll<HTMLButtonElement>('.detail button')).find(
        item => item.textContent?.trim() === label,
      )!;
      button.click();
    }
    for (const action of [edit, history, remove, content])
      expect(action).toHaveBeenCalledWith(draft);
    expect(fixture.componentInstance.expandedIds().has(draft.id)).toBe(true);
  });

  it('does not offer mock tracking or unpublishing for published challenges', () => {
    fixture.componentRef.setInput('challenges', [
      { ...draft, status: 'PUBLISHED', incomplete: false, contentReference: 'material-1' },
    ]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Publicado');
    expect(element.textContent).toContain('Con material');
    expect(element.textContent).not.toContain('Publicar');
    expect(element.textContent).not.toContain('Seguimiento');
    expect(element.textContent).not.toContain('Despublicar');
  });

  it('reads the approval threshold against the version score scale', () => {
    fixture.componentRef.setInput('challenges', [
      {
        ...draft,
        approvalThreshold: 7,
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 10 },
      },
    ]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.expand-trigger')!.click();
    fixture.detectChanges();

    expect(element.textContent).toContain('7 / 10');
  });

  it('hides authoring actions on challenges owned by another author', () => {
    fixture.componentRef.setInput('challenges', [
      { ...draft, authorId: 'teacher-2', status: 'PUBLISHED', incomplete: false },
    ]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.expand-trigger')!.click();
    fixture.detectChanges();

    const labels = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).map(button =>
      button.textContent?.trim(),
    );
    for (const action of ['Historial', 'Editar', 'Eliminar', 'Publicar']) {
      expect(labels).not.toContain(action);
    }
  });

  it('keeps archived rows read-only with their history available', () => {
    fixture.componentRef.setInput('challenges', [{ ...draft, status: 'ARCHIVED' }]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.expand-trigger')!.click();
    fixture.detectChanges();

    const labels = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).map(button =>
      button.textContent?.trim(),
    );
    expect(labels).toContain('Historial');
    expect(labels).not.toContain('Editar');
    expect(labels).not.toContain('Eliminar');
    expect(labels).not.toContain('Cargar contenido');
  });

  it('keeps archived history available and escapes server-provided text', () => {
    fixture.componentRef.setInput('challenges', [
      { ...draft, status: 'ARCHIVED', title: '<img src=x onerror=alert(1)>' },
    ]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Historial');
    expect(element.textContent).not.toContain('Eliminar');
    expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(element.querySelector('img')).toBeNull();
  });
});
