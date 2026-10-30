import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import { GradingPlanDocument, GradingPlanItem } from '../../data-access/grading-plan.models';
import { GradingPlanService } from '../../data-access/grading-plan.service';
import { GradingPlanTemplate } from '../../data-access/grading-plan-templates.models';
import {
  GradingPlanTemplateError,
  GradingPlanTemplatesService,
} from '../../data-access/grading-plan-templates.service';
import { TemplateSaveFailure } from '../../data-access/grading-plan-templates.store';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { GradingPlanTabComponent } from './grading-plan-tab.component';

describe('GradingPlanTabComponent professor templates', () => {
  const item = (itemId: string, weight: number): GradingPlanItem => ({
    itemId,
    source: 'DETERMINISTIC',
    refType: 'DIMENSION',
    refId: itemId.toUpperCase(),
    weight,
    priority: 1,
    minimum: null,
    configuration: { label: '', description: '', params: {} },
  });
  const documentOf = (items: GradingPlanItem[], threshold = 60): GradingPlanDocument => ({
    schemaVersion: 1,
    language: 'JAVA',
    passingThreshold: threshold,
    items,
    instructionSections: [{ sectionId: 'tone', title: 'Tone', content: 'Be kind' }],
  });
  const templateDoc = documentOf([item('correctness', 60), item('style', 40)], 75);
  const template = (templateId: string, name: string, language = 'JAVA'): GradingPlanTemplate => ({
    templateId,
    name,
    language,
    document: { ...templateDoc, language },
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  });

  const resource = (initial?: unknown) => {
    const current = signal(initial);
    return {
      hasValue: vi.fn(() => current() !== undefined),
      value: vi.fn(() => current()),
      error: vi.fn((): unknown => undefined),
      isLoading: vi.fn(() => false),
      reload: vi.fn(),
      set: vi.fn((value: unknown) => current.set(value)),
    };
  };
  const toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
  const empty = { candidate: null, active: null, pendingPromptItemIds: [] };

  let list: ReturnType<typeof resource>;
  const listSpy = vi.fn((_enabled: () => boolean) => list);
  let api: Record<'create' | 'replace' | 'remove', ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<GradingPlanTabComponent>;
  const tab = (): GradingPlanTabComponent => fixture.componentInstance;
  const optionValues = (): string[] =>
    tab()
      .presetGroups()
      .flatMap(group => group.options.map(option => option.value));

  const render = (initial: GradingPlanTemplate[] | 'unread' = []): void => {
    list = resource(initial === 'unread' ? undefined : initial);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: GradingPlanService,
          useValue: {
            state: () => resource(empty),
            catalog: () => resource(undefined),
            presets: () => resource(undefined),
            save: vi.fn(() => of(empty)),
          },
        },
        { provide: GradingPlanTemplatesService, useValue: { list: listSpy, ...api } },
        { provide: LanguageCatalogService, useValue: { descriptor: () => undefined } },
        { provide: ToastService, useValue: toast },
        provideSpanishI18n(),
      ],
    });
    fixture = TestBed.createComponent(GradingPlanTabComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  };

  beforeEach(() => {
    Object.values(toast).forEach(spy => spy.mockReset());
    listSpy.mockClear();
    api = { create: vi.fn(), replace: vi.fn(), remove: vi.fn() };
  });

  describe('the starting point select', () => {
    it('stays the plain built-in list while there are no templates', () => {
      render([]);
      expect(tab().presetGroups()).toEqual([]);
      expect(
        tab()
          .presetOptions()
          .map(option => option.value),
      ).toEqual(['custom']);
    });

    it('adds a separate group of the templates of the challenge language only', () => {
      render([
        template('t-2', 'Zeta'),
        template('t-1', 'Alpha'),
        template('t-3', 'Python one', 'PYTHON'),
      ]);
      const [builtIn, mine] = tab().presetGroups();

      expect(builtIn.label).toBe('Niveles predefinidos');
      expect(builtIn.options.map(option => option.value)).toEqual(['custom']);
      expect(mine.label).toBe('Mis plantillas');
      expect(mine.options.map(option => option.label)).toEqual(['Alpha', 'Zeta']);
      expect(optionValues()).not.toContain('template:t-3');
    });

    it('loads the whole document into the draft only, like a built-in level', () => {
      render([template('t-1', 'Alpha')]);
      tab().choosePreset('template:t-1');

      expect(
        tab()
          .draft()
          ?.items.map(entry => entry.itemId),
      ).toEqual(['correctness', 'style']);
      expect(tab().draft()?.passingThreshold).toBe(75);
      expect(tab().draft()?.instructionSections.length).toBe(1);
      expect(tab().presetKey()).toBe('template:t-1');
      expect(tab().isDirty()).toBe(true);
      expect(api.create).not.toHaveBeenCalled();
    });

    it('falls back to Personalizada for a template that is gone, and an edit leaves the template', () => {
      render([template('t-1', 'Alpha')]);
      tab().choosePreset('template:nope');
      expect(tab().presetKey()).toBe('custom');

      tab().choosePreset('template:t-1');
      tab().changeThreshold('80');
      expect(tab().presetKey()).toBe('custom');
    });
  });

  describe('saving the plan as a template', () => {
    it('is not offered while the editor knows of problems', () => {
      render();
      tab().changeThreshold('abc');
      fixture.detectChanges();
      expect(tab().templateSaveDisabled()).toBe(true);
      tab().openTemplateDialog();
      expect(tab().templateDialogOpen()).toBe(false);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Corregí los problemas del plan',
      );
    });

    it('works before the plan itself is saved, then adds and selects the new option', () => {
      api.create.mockReturnValue(of(template('t-9', 'Mine')));
      render();
      tab().openTemplateDialog();
      expect(tab().templateDialogOpen()).toBe(true);

      tab().saveTemplate('Mine');

      expect(api.create).toHaveBeenCalledWith('Mine', tab().draft());
      expect(optionValues()).toContain('template:t-9');
      expect(tab().presetKey()).toBe('template:t-9');
      expect(tab().templateDialogOpen()).toBe(false);
      expect(toast.success).toHaveBeenCalledWith('Plantilla «Mine» guardada');
      expect(tab().templates.saving()).toBe(false);
    });

    it('replaces the template with that name, ignoring case', () => {
      api.replace.mockReturnValue(of(template('t-1', 'alpha')));
      render([template('t-1', 'Alpha')]);
      tab().templateName.set('  ALPHA ');
      expect(tab().overwritingTemplate()).toBe(true);

      tab().saveTemplate('ALPHA');

      expect(api.replace).toHaveBeenCalledWith('t-1', 'ALPHA', tab().draft());
      expect(api.create).not.toHaveBeenCalled();
      expect(tab().templates.templates().length).toBe(1);
    });

    it('offers the name of the selected template to update it', () => {
      render([template('t-1', 'Alpha')]);
      tab().choosePreset('template:t-1');
      tab().openTemplateDialog();
      expect(tab().templateName()).toBe('Alpha');
      expect(tab().overwritingTemplate()).toBe(true);
    });

    it('ignores a second click while the request runs and frees the flag on success', () => {
      const reply = new Subject<GradingPlanTemplate>();
      api.create.mockReturnValue(reply);
      render();
      tab().saveTemplate('Mine');
      tab().saveTemplate('Mine');
      expect(api.create).toHaveBeenCalledTimes(1);
      expect(tab().templates.saving()).toBe(true);
      tab().closeTemplateDialog();
      tab().openTemplateDialog();
      expect(tab().templateSaveDisabled()).toBe(true);

      reply.next(template('t-9', 'Mine'));
      reply.complete();
      expect(tab().templates.saving()).toBe(false);
    });

    const failures: [number, TemplateSaveFailure][] = [
      [400, 'rubricAuthoring.gradingPlan.templates.errors.rejected'],
      [404, 'rubricAuthoring.gradingPlan.templates.errors.notFound'],
      [422, 'rubricAuthoring.gradingPlan.templates.errors.unsupportedLanguage'],
      [500, 'rubricAuthoring.gradingPlan.templates.errors.unexpected'],
    ];
    for (const [status, key] of failures) {
      it('keeps the dialog open with its own text for a ' + status, () => {
        api.create.mockReturnValue(
          throwError(() => new GradingPlanTemplateError(status, 'backend detail never shown')),
        );
        render();
        tab().openTemplateDialog();
        tab().saveTemplate('Mine');

        expect(tab().templates.saveFailure()).toBe(key);
        expect(tab().templates.saving()).toBe(false);
        expect(tab().templateDialogOpen()).toBe(true);
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
          'backend detail never shown',
        );

        api.create.mockReturnValue(of(template('t-9', 'Mine')));
        tab().saveTemplate('Mine');
        expect(tab().templates.saveFailure()).toBeNull();
        expect(tab().templateDialogOpen()).toBe(false);
      });
    }

    it('forgets a template that vanished while replacing it, so the next try creates it', () => {
      api.replace.mockReturnValue(throwError(() => new GradingPlanTemplateError(404, 'gone')));
      render([template('t-1', 'Alpha')]);
      tab().saveTemplate('Alpha');
      expect(tab().templates.templates()).toEqual([]);

      api.create.mockReturnValue(of(template('t-2', 'Alpha')));
      tab().saveTemplate('Alpha');
      expect(api.create).toHaveBeenCalled();
    });

    it('stops listening when the tab is destroyed during the request', () => {
      const reply = new Subject<GradingPlanTemplate>();
      api.create.mockReturnValue(reply);
      render();
      tab().saveTemplate('Mine');
      expect(reply.observed).toBe(true);

      fixture.destroy();
      expect(reply.observed).toBe(false);
    });
  });

  describe('deleting a template', () => {
    it('asks first and does nothing until it is confirmed', () => {
      render([template('t-1', 'Alpha')]);
      tab().askDeleteTemplate(tab().templates.templates()[0]);
      fixture.detectChanges();

      expect(tab().deleteTarget()?.name).toBe('Alpha');
      expect(tab().deleteTitle()).toBe('¿Eliminar la plantilla «Alpha»?');
      expect(api.remove).not.toHaveBeenCalled();

      tab().cancelDeleteTemplate();
      expect(tab().deleteTarget()).toBeNull();
      expect(api.remove).not.toHaveBeenCalled();
    });

    it('deletes once, keeps the draft and drops the starting point that pointed at it', () => {
      const reply = new Subject<void>();
      api.remove.mockReturnValue(reply);
      render([template('t-1', 'Alpha'), template('t-2', 'Beta')]);
      tab().choosePreset('template:t-1');
      const draft = tab().draft();

      tab().askDeleteTemplate(tab().templates.templates()[0]);
      tab().confirmDeleteTemplate();
      tab().confirmDeleteTemplate();
      expect(api.remove).toHaveBeenCalledTimes(1);
      expect(tab().templates.removingId()).toBe('t-1');
      tab().askDeleteTemplate(tab().templates.templates()[1]);
      expect(tab().deleteTarget()?.templateId).toBe('t-1');

      reply.next();
      reply.complete();

      expect(tab().templates.removingId()).toBeNull();
      expect(tab().deleteTarget()).toBeNull();
      expect(optionValues()).not.toContain('template:t-1');
      expect(optionValues()).toContain('template:t-2');
      expect(tab().draft()).toBe(draft);
      expect(tab().presetKey()).toBe('custom');
      expect(toast.success).toHaveBeenCalledWith('Plantilla «Alpha» eliminada');
    });

    it('says so and drops a template that was already gone', () => {
      api.remove.mockReturnValue(throwError(() => new GradingPlanTemplateError(404, 'x')));
      render([template('t-1', 'Alpha')]);
      tab().askDeleteTemplate(tab().templates.templates()[0]);
      tab().confirmDeleteTemplate();

      expect(tab().templates.templates()).toEqual([]);
      expect(tab().templates.removingId()).toBeNull();
      expect(toast.error).toHaveBeenCalledWith(
        'Esa plantilla ya no existe. La sacamos de tu lista.',
      );
    });

    it('keeps the template and frees the flag when the delete fails', () => {
      api.remove.mockReturnValue(throwError(() => new GradingPlanTemplateError(500, 'x')));
      render([template('t-1', 'Alpha')]);
      tab().askDeleteTemplate(tab().templates.templates()[0]);
      tab().confirmDeleteTemplate();

      expect(tab().templates.templates().length).toBe(1);
      expect(tab().templates.removingId()).toBeNull();
      expect(tab().deleteTarget()).toBeNull();
      expect(toast.error).toHaveBeenCalledWith(
        'No pudimos eliminar la plantilla. Probá de nuevo en unos segundos.',
      );
    });

    it('stops listening when the tab is destroyed during the delete', () => {
      const reply = new Subject<void>();
      api.remove.mockReturnValue(reply);
      render([template('t-1', 'Alpha')]);
      tab().askDeleteTemplate(tab().templates.templates()[0]);
      tab().confirmDeleteTemplate();
      expect(reply.observed).toBe(true);

      fixture.destroy();
      expect(reply.observed).toBe(false);
    });
  });

  describe('a list that is not loaded', () => {
    it('reads the list again after a save instead of writing into it', () => {
      api.create.mockReturnValue(of(template('t-9', 'Mine')));
      render('unread');
      tab().saveTemplate('Mine');

      expect(list.set).not.toHaveBeenCalled();
      expect(list.reload).toHaveBeenCalledTimes(1);
      expect(tab().templates.saving()).toBe(false);
    });

    it('reads the list again after a delete', () => {
      api.remove.mockReturnValue(of(undefined));
      render('unread');
      tab().askDeleteTemplate(template('t-1', 'Alpha'));
      tab().confirmDeleteTemplate();

      expect(list.set).not.toHaveBeenCalled();
      expect(list.reload).toHaveBeenCalledTimes(1);
    });

    it('reads the list again after a 400 (stale list, or a name used in another language)', () => {
      api.create.mockReturnValue(throwError(() => new GradingPlanTemplateError(400, 'x')));
      render([template('t-1', 'Alpha')]);
      tab().saveTemplate('Taken elsewhere');

      expect(list.reload).toHaveBeenCalledTimes(1);
      expect(tab().templates.saveFailure()).toBe(
        'rubricAuthoring.gradingPlan.templates.errors.rejected',
      );
    });

    it('does not reload on a 422 and says the language holds no templates', () => {
      api.create.mockReturnValue(throwError(() => new GradingPlanTemplateError(422, 'x')));
      render();
      tab().saveTemplate('Mine');
      expect(list.reload).not.toHaveBeenCalled();
      expect(tab().templates.saveFailure()).toBe(
        'rubricAuthoring.gradingPlan.templates.errors.unsupportedLanguage',
      );
    });
  });

  describe('what the professor is told', () => {
    it('says what a loaded template replaced, and offers its name after an edit', () => {
      render([template('t-1', 'Alpha')]);
      tab().choosePreset('template:t-1');
      fixture.detectChanges();
      const text = (): string | null => (fixture.nativeElement as HTMLElement).textContent;
      expect(text()).toContain(
        'Cargaste la plantilla «Alpha»: reemplazó las evaluaciones, la nota para aprobar y las instrucciones',
      );

      tab().changeThreshold('80');
      fixture.detectChanges();
      expect(tab().presetKey()).toBe('custom');
      expect(text()).not.toContain('Cargaste la plantilla');
      tab().openTemplateDialog();
      expect(tab().templateName()).toBe('Alpha');
    });

    it('forgets the applied template when the draft is discarded', () => {
      render([template('t-1', 'Alpha')]);
      tab().choosePreset('template:t-1');
      tab().discardChanges();
      tab().openTemplateDialog();
      expect(tab().templateName()).toBe('');
    });
  });

  describe('through the DOM', () => {
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const click = (label: string, scope: ParentNode = document): void => {
      const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(candidate =>
        candidate.textContent?.includes(label),
      );
      if (!found) throw new Error(`no button "${label}"`);
      found.click();
      fixture.detectChanges();
    };
    const select = (): HTMLSelectElement => {
      const found = root().querySelector<HTMLSelectElement>('.preset select');
      if (!found) throw new Error('no select');
      return found;
    };
    const optionValues = (): string[] => [...select().options].map(option => option.value);
    const typeName = (value: string): void => {
      const input = document.querySelector<HTMLInputElement>(
        'app-grading-plan-template-dialog input',
      );
      if (!input) throw new Error('no name field');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    const attach = (): void => {
      document.body.appendChild(root());
      fixture.detectChanges();
    };

    afterEach(() => root().remove());

    it('reads the whole list but offers only the language of the challenge in the combo', () => {
      render([template('t-1', 'Alpha'), template('t-3', 'Taken', 'PYTHON')]);
      attach();

      expect(listSpy.mock.calls[0].length).toBe(1);
      expect(listSpy.mock.calls[0][0]()).toBe(true);
      expect(tab().templates.allTemplates().length).toBe(2);
      expect(optionValues()).toContain('template:t-1');
      expect(optionValues()).not.toContain('template:t-3');
    });

    it('does not offer to replace a name used in another language: inline error, nothing sent', () => {
      api.create.mockReturnValue(of(template('t-9', 'Fresh')));
      render([template('t-1', 'Alpha'), template('t-3', 'Taken', 'PYTHON')]);
      attach();

      click('Guardar como plantilla', root());
      const field = document.querySelector<HTMLInputElement>(
        'app-grading-plan-template-dialog input',
      );
      // The professor types in the field, so that is where the focus is.
      field?.focus();
      typeName('  tAKEN ');

      const dialog = document.querySelector<HTMLElement>('app-grading-plan-template-dialog');
      expect(dialog?.textContent).toContain(
        'Ya tenés una plantilla con ese nombre en PYTHON. Elegí otro nombre.',
      );
      expect(dialog?.textContent).not.toContain('Reemplazar plantilla');
      expect(field?.getAttribute('aria-invalid')).toBe('true');
      const send = [...(dialog?.querySelectorAll('button') ?? [])].find(button =>
        button.textContent?.includes('Guardar plantilla'),
      );
      expect(send?.disabled).toBe(true);
      send?.click();
      tab().saveTemplate('Taken');
      expect(api.create).not.toHaveBeenCalled();
      expect(api.replace).not.toHaveBeenCalled();
      expect(tab().templateDialogOpen()).toBe(true);
      expect(document.activeElement).toBe(field);

      typeName('Fresh');
      expect(dialog?.textContent).not.toContain('Ya tenés una plantilla con ese nombre en');
      expect(send?.disabled).toBe(false);
      click('Guardar plantilla');
      expect(api.create).toHaveBeenCalledWith('Fresh', tab().draft());
    });

    it('still replaces a template of the same language, ignoring case', () => {
      api.replace.mockReturnValue(of(template('t-1', 'alpha')));
      render([template('t-1', 'Alpha'), template('t-3', 'Taken', 'PYTHON')]);
      attach();

      click('Guardar como plantilla', root());
      typeName('ALPHA');
      expect(document.body.textContent).not.toContain('Ya tenés una plantilla con ese nombre en');
      click('Reemplazar plantilla');
      expect(api.replace).toHaveBeenCalledWith('t-1', 'ALPHA', tab().draft());
    });

    it('says the 50 templates are used up, counting every language, but still allows a replace', () => {
      const many = Array.from({ length: 50 }, (_, index) =>
        template('t-' + index, 'Name ' + index, index % 2 === 0 ? 'JAVA' : 'PYTHON'),
      );
      api.replace.mockReturnValue(of(template('t-0', 'name 0')));
      render(many);
      attach();

      click('Guardar como plantilla', root());
      typeName('A new one');
      const dialog = document.querySelector<HTMLElement>('app-grading-plan-template-dialog');
      expect(dialog?.textContent).toContain('Ya tenés 50 plantillas, el máximo.');
      const send = [...(dialog?.querySelectorAll('button') ?? [])].find(button =>
        button.textContent?.includes('Guardar plantilla'),
      );
      expect(send?.disabled).toBe(true);
      tab().saveTemplate('A new one');
      expect(api.create).not.toHaveBeenCalled();

      typeName('name 0');
      expect(dialog?.textContent).not.toContain('Ya tenés 50 plantillas');
      click('Reemplazar plantilla');
      expect(api.replace).toHaveBeenCalledWith('t-0', 'name 0', tab().draft());
    });

    it('picks a template in the combo and loads its document', () => {
      render([template('t-1', 'Alpha')]);
      attach();
      expect(optionValues()).toContain('template:t-1');
      expect(select().querySelectorAll('optgroup').length).toBe(2);

      select().value = 'template:t-1';
      select().dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();

      expect(tab().presetKey()).toBe('template:t-1');
      expect(tab().draft()?.passingThreshold).toBe(75);
    });

    it('saves a new template: button, name, submit, and the new option shows', () => {
      api.create.mockReturnValue(of(template('t-9', 'Mine')));
      render([]);
      attach();

      click('Guardar como plantilla', root());
      expect(tab().templateDialogOpen()).toBe(true);
      typeName('Mine');
      click('Guardar plantilla');

      expect(api.create).toHaveBeenCalledWith('Mine', tab().draft());
      expect(optionValues()).toContain('template:t-9');
      expect(select().value).toBe('template:t-9');
    });

    it('asks to replace a template with the same name and sends a PUT', () => {
      api.replace.mockReturnValue(of(template('t-1', 'alpha')));
      render([template('t-1', 'Alpha')]);
      attach();

      click('Guardar como plantilla', root());
      typeName('alpha');
      expect(document.body.textContent).toContain('Ya tenés una plantilla con ese nombre');
      click('Reemplazar plantilla');

      expect(api.replace).toHaveBeenCalledWith('t-1', 'alpha', tab().draft());
      expect(api.create).not.toHaveBeenCalled();
    });

    it('deletes from the disclosure after the confirmation and returns focus to the combo', async () => {
      api.remove.mockReturnValue(of(undefined));
      render([template('t-1', 'Alpha'), template('t-2', 'Beta')]);
      attach();

      click('Administrar mis plantillas', root());
      const row = root().querySelector<HTMLElement>('.template-row');
      if (!row) throw new Error('no row');
      click('Eliminar', row);
      expect(api.remove).not.toHaveBeenCalled();

      const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]');
      if (!dialog) throw new Error('no confirmation');
      expect(dialog.textContent).toContain('¿Eliminar la plantilla «Alpha»?');
      click('Eliminar', dialog);
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(api.remove).toHaveBeenCalledWith('t-1');
      expect(optionValues()).not.toContain('template:t-1');
      expect(document.activeElement).toBe(select());
    });
  });
});
