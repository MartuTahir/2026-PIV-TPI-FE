import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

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
  createdAt: '2026-10-01T00:00:00',
};

for (const mode of ['cards', 'list'] as const) {
  describe(`TeacherCatalogTableComponent (${mode})`, () => {
    let fixture: ComponentFixture<TeacherCatalogTableComponent>;
    let element: HTMLElement;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TeacherCatalogTableComponent],
        providers: [provideSpanishI18n(), provideRouter([])],
      }).compileComponents();
      fixture = TestBed.createComponent(TeacherCatalogTableComponent);
      fixture.componentRef.setInput('challenges', [draft]);
      fixture.componentRef.setInput('mode', mode);
      fixture.componentRef.setInput('currentUserId', 'teacher-1');
      if (mode === 'list') fixture.componentInstance.selectedId.set(draft.id);
      await fixture.whenStable();
      element = fixture.nativeElement as HTMLElement;
    });

    function clickDetails(): void {
      const button =
        element.querySelector<HTMLButtonElement>('.card-actions button') ??
        element.querySelector<HTMLButtonElement>('.title-toggle');
      expect(button).not.toBeNull();
      button!.click();
    }

    function click(label: string): void {
      const button = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
        item => item.textContent?.trim() === label,
      );
      expect(button).toBeDefined();
      button!.click();
    }

    it('keeps cards concise and provides full data in selected table details', () => {
      const text = element.textContent;
      for (const label of [
        'Ordenamiento',
        'Práctico',
        'Intermedio',
        'Obligatorio',
        'Borrador',
        'Sin material',
        '70 / 100',
        'Sin vencimiento',
        mode === 'cards' ? 'Recompensas predeterminadas' : 'Predeterminado',
      ]) {
        expect(text).toContain(label);
      }
      if (mode === 'cards') expect(text).not.toContain('Versión 2');
      expect(
        element.querySelector(mode === 'cards' ? 'ul li generic-card' : 'generic-table'),
      ).not.toBeNull();
      expect(element.querySelector('generic-table generic-pagination')).toBeNull();
      expect(element.querySelector('.pips')?.getAttribute('data-level')).toBe('MEDIUM');
    });

    if (mode === 'cards') {
      it('exposes a single card action and keeps the authoring actions in the modal', async () => {
        const actions = element.querySelectorAll<HTMLButtonElement>('.card-actions button');
        expect(actions.length).toBe(1);
        expect(actions[0].getAttribute('aria-label')).toBe('Ver información de Ordenamiento');
        expect(actions[0].textContent).toContain('Ver detalle');
        expect(actions[0].getAttribute('aria-haspopup')).toBe('dialog');
        expect(
          element.querySelector('.card-title [role="heading"]')?.getAttribute('aria-level'),
        ).toBe('2');
        const facts = element.querySelector('.card-facts')!;
        expect(
          Array.from(facts.querySelectorAll('dt')).map(label => label.textContent?.trim()),
        ).toEqual(['Dificultad', 'Vencimiento', 'Evaluación', 'Límite de reintentos']);
        expect(
          Array.from(facts.querySelectorAll('dd')).map(value => value.textContent?.trim()),
        ).toEqual(['Intermedio', 'Sin vencimiento', '70 / 100', '3']);
        expect(element.querySelector('.card-footer')?.textContent).toContain(
          'Recompensas predeterminadas',
        );
        expect(element.querySelector('.challenge-card .actions')).toBeNull();

        clickDetails();
        await fixture.whenStable();
        expect(element.querySelector('a[href="/challenges/draft-1"]')).not.toBeNull();
        expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Publicar');
      });
    }

    if (mode === 'list') {
      it('keeps table rows compact and opens a focus-managed details modal', async () => {
        fixture.componentInstance.selectedId.set(null);
        await fixture.whenStable();
        expect(element.querySelector('generic-table generic-disclosure')).toBeNull();
        expect(element.querySelectorAll('generic-table thead th').length).toBe(8);
        const toggle = element.querySelector<HTMLButtonElement>('.title-toggle')!;
        expect(toggle.getAttribute('aria-haspopup')).toBe('dialog');
        toggle.focus();
        toggle.click();
        await fixture.whenStable();
        expect(element.querySelector('[role="dialog"]')?.textContent).toContain('70 / 100');
        element.querySelector<HTMLButtonElement>('button[aria-label="Cerrar detalles"]')!.click();
        await fixture.whenStable();
        expect(element.querySelector('[role="dialog"]')).toBeNull();
        expect(document.activeElement).toBe(toggle);
      });
    }

    it('opens secondary information in a modal instead of expanding cards or rows', async () => {
      fixture.componentInstance.selectedId.set(null);
      await fixture.whenStable();
      if (mode === 'cards') clickDetails();
      else element.querySelector<HTMLButtonElement>('.title-toggle')!.click();
      await fixture.whenStable();
      const dialog = element.querySelector('[role="dialog"]')!;
      expect(dialog.textContent).toContain('Ordenar un arreglo.');
      expect(dialog.textContent).toContain('01/10/2026');
      expect(dialog.querySelector('.fact-difficulty')?.textContent?.trim()).toBe('Intermedio');
      expect(
        Array.from(dialog.querySelectorAll('.preview-facts dt')).map(label =>
          label.textContent?.trim(),
        ),
      ).toEqual(['Dificultad', 'Vencimiento', 'Evaluación', 'Límite de reintentos']);
      expect(dialog.querySelector('.preview-rewards')?.textContent?.trim()).toBe(
        'Recompensas predeterminadas',
      );
      expect(element.querySelector('generic-disclosure')).toBeNull();
    });

    it('preserves all authoring action outputs without mutating the challenge', async () => {
      if (mode === 'cards') {
        clickDetails();
        await fixture.whenStable();
      }
      for (const [label, output] of [
        ['Publicar', fixture.componentInstance.publish],
        ['Editar', fixture.componentInstance.edit],
        ['Historial', fixture.componentInstance.history],
        ['Cargar contenido', fixture.componentInstance.content],
        ['Eliminar', fixture.componentInstance.remove],
      ] as const) {
        const handler = vi.fn();
        output.subscribe(handler);
        click(label);
        expect(handler).toHaveBeenCalledWith(draft);
      }
      expect(draft.status).toBe('DRAFT');
    });

    it('uses the score scale and configured rewards, including zero values', async () => {
      fixture.componentRef.setInput('challenges', [
        {
          ...draft,
          approvalThreshold: 7,
          dueDate: '2026-10-20T18:30:00',
          settings: { ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 10, coins: 0, xpMultiplier: 0 },
        },
      ]);
      await fixture.whenStable();
      if (mode === 'cards') {
        clickDetails();
        await fixture.whenStable();
      }
      expect(element.textContent).toContain('7 / 10');
      expect(element.textContent).toContain('0×');
      expect(element.textContent).not.toContain('Predeterminado');
      expect(element.querySelector('time[datetime="2026-10-20T18:30:00"]')?.textContent).toContain(
        '20/10/2026',
      );
    });

    it('does not invent XP or coin rewards when settings use engine defaults', async () => {
      if (mode === 'cards') {
        clickDetails();
        await fixture.whenStable();
      }
      expect(element.querySelector('.preview-rewards')?.textContent).toContain(
        'Recompensas predeterminadas',
      );
      expect(element.textContent).not.toContain('100 XP');
    });

    it('hides authoring actions for another author but allows an admin to manage', async () => {
      fixture.componentRef.setInput('currentUserId', 'teacher-2');
      await fixture.whenStable();
      if (mode === 'cards') {
        clickDetails();
        await fixture.whenStable();
      }
      expect(
        element.querySelector('.actions generic-button, .table-actions generic-button'),
      ).toBeNull();
      fixture.componentRef.setInput('isAdmin', true);
      await fixture.whenStable();
      expect(element.textContent).toContain('Editar');
    });

    describe('marketplace sharing', () => {
      const theoretical: Challenge = { ...draft, id: 'theory-1', type: 'THEORETICAL' };

      async function showDetails(item: Challenge): Promise<void> {
        fixture.componentRef.setInput('challenges', [item]);
        fixture.componentInstance.selectedId.set(item.id);
        await fixture.whenStable();
      }

      function labels(): (string | undefined)[] {
        return Array.from(
          element.querySelectorAll<HTMLButtonElement>('.actions generic-button button'),
        ).map(button => button.textContent?.trim());
      }

      it('offers to share a theoretical challenge that is not shared', async () => {
        await showDetails(theoretical);
        const handler = vi.fn();
        fixture.componentInstance.share.subscribe(handler);

        click('Compartir en el marketplace');

        expect(handler).toHaveBeenCalledWith(theoretical);
        expect(labels()).not.toContain('Retirar del marketplace');
        expect(element.querySelector('.shared-badge')).toBeNull();
      });

      it('offers to withdraw and marks a shared challenge', async () => {
        const shared = { ...theoretical, sharingId: 'sharing-1', sharedAt: '2026-10-11T15:00:00Z' };
        await showDetails(shared);
        const handler = vi.fn();
        fixture.componentInstance.unshare.subscribe(handler);

        click('Retirar del marketplace');

        expect(handler).toHaveBeenCalledWith(shared);
        expect(labels()).not.toContain('Compartir en el marketplace');
        expect(element.querySelector('.shared-badge')?.textContent).toContain(
          'Compartido en el marketplace',
        );
      });

      it('does not offer sharing for practical or archived challenges', async () => {
        await showDetails(draft);
        expect(labels()).not.toContain('Compartir en el marketplace');

        await showDetails({ ...theoretical, status: 'ARCHIVED' });
        expect(labels()).not.toContain('Compartir en el marketplace');
      });

      it('does not offer sharing to another professor', async () => {
        fixture.componentRef.setInput('currentUserId', 'teacher-2');
        await showDetails(theoretical);

        expect(labels()).not.toContain('Compartir en el marketplace');
      });

      it('disables the button while its request is in flight', async () => {
        fixture.componentRef.setInput('sharingBusyId', theoretical.id);
        await showDetails(theoretical);

        const button = Array.from(
          element.querySelectorAll<HTMLButtonElement>('.actions generic-button button'),
        ).find(item => item.textContent?.trim() === 'Compartir en el marketplace');
        expect(button?.disabled).toBe(true);
      });
    });

    it('keeps archived challenges read-only with history available and escapes server text', async () => {
      fixture.componentRef.setInput('challenges', [
        {
          ...draft,
          status: 'ARCHIVED',
          title: '<img src=x onerror=alert(1)>',
        },
      ]);
      await fixture.whenStable();
      if (mode === 'cards') {
        clickDetails();
        await fixture.whenStable();
      }
      const labels = Array.from(
        element.querySelectorAll<HTMLButtonElement>('.actions generic-button button'),
      ).map(button => button.textContent?.trim());
      expect(labels).toEqual(['Historial']);
      expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
      expect(element.querySelector('img')).toBeNull();
    });
  });
}
