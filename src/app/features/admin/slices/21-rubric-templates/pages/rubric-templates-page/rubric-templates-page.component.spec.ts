import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  Page,
  RubricVersion,
} from '../../../../../course-calibration/data-access/calibration.models';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { RubricTemplatesService } from '../../data-access/rubric-templates.service';
import { RubricTemplatesPageComponent } from './rubric-templates-page.component';

const template = (
  id: string,
  state: RubricVersion['state'],
  version = 1,
  name = 'Institucional',
): RubricVersion => ({ id, family_id: 'f1', version, name, state, revision: 1, dimensions: [] });

describe('RubricTemplatesPageComponent', () => {
  let fixture: ComponentFixture<RubricTemplatesPageComponent>;
  let page: RubricTemplatesPageComponent;
  let templates: FakeResource<Page<RubricVersion> | undefined>;
  let api: { templatesResource: Mock; create: Mock; nextVersion: Mock; remove: Mock };
  let navigate: Mock;

  function render(items: RubricVersion[] = [template('t1', 'PUBLISHED')]): HTMLElement {
    templates = fakeResource<Page<RubricVersion> | undefined>({ items });
    api = {
      templatesResource: vi.fn(() => templates),
      create: vi.fn(() => of(template('t9', 'DRAFT'))),
      nextVersion: vi.fn(() => of(template('t2', 'DRAFT', 2))),
      remove: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [RubricTemplatesPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: RubricTemplatesService, useValue: api },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(RubricTemplatesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    try {
      localStorage.removeItem('tpi.view.admin.rubricTemplates');
    } catch {
      // Storage may be unavailable in the test environment.
    }
  });

  afterEach(() => vi.restoreAllMocks());

  it('lists every version, families together and the newest version first', () => {
    render([
      template('a1', 'SUPERSEDED', 1, 'B'),
      template('a2', 'PUBLISHED', 2, 'B'),
      template('b1', 'DRAFT', 1, 'A'),
    ]);

    expect(page.items().map(item => item.id)).toEqual(['b1', 'a2', 'a1']);
  });

  it('links each card to its editor and offers new version or edit + delete by state', () => {
    const host = render([template('t1', 'PUBLISHED'), template('t3', 'DRAFT', 2)]);

    expect(
      host.querySelector('a[href="/admin/llm/golden-set/rubric-templates/t1"]'),
    ).not.toBeNull();
    expect(page.actionsOf(template('t1', 'PUBLISHED')).map(item => item.id)).toEqual([
      'next-version',
    ]);
    expect(page.actionsOf(template('t3', 'DRAFT', 2)).map(item => item.id)).toEqual([
      'edit',
      'delete-draft',
    ]);
    expect(page.actionsOf(template('t5', 'SUPERSEDED', 1))).toEqual([]);
  });

  it('opens the editor from the card menu', () => {
    render([template('t3', 'DRAFT', 2)]);

    page.onAction(template('t3', 'DRAFT', 2), { id: 'edit', label: '' });

    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t3');
  });

  it('deleting a draft is confirmed first, then the list refreshes', () => {
    render([template('t3', 'DRAFT', 2)]);

    page.onAction(template('t3', 'DRAFT', 2), { id: 'delete-draft', label: '' });
    expect(page.deleteOpen()).toBe(true);
    expect(api.remove).not.toHaveBeenCalled();

    page.confirmDelete();

    expect(api.remove).toHaveBeenCalledWith('t3');
    expect(page.deleteOpen()).toBe(false);
    expect(templates.reload).toHaveBeenCalled();
  });

  it('explains why a draft cannot be deleted, or that it was already gone', () => {
    render([template('t3', 'DRAFT', 2)]);
    api.remove.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.onAction(template('t3', 'DRAFT', 2), { id: 'delete-draft', label: '' });
    page.confirmDelete();
    expect(page.error()).toBe('admin.rubricTemplates.errors.deleteConflict');
    expect(templates.reload).not.toHaveBeenCalled();

    api.remove.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    page.onAction(template('t3', 'DRAFT', 2), { id: 'delete-draft', label: '' });
    page.confirmDelete();
    expect(page.error()).toBe('admin.rubricTemplates.errors.deleteMissing');
    // It was deleted from another tab: the list drops the stale row.
    expect(templates.reload).toHaveBeenCalled();
  });

  it('creates a draft with the name and opens it', () => {
    render();
    page.setName('  Nueva  ');

    page.create();

    expect(api.create).toHaveBeenCalledWith('Nueva');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t9');
  });

  it('asks for a name before creating, clears an older failure and marks a repeated one', () => {
    render();
    api.nextVersion.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });
    expect(page.error()).not.toBeNull();

    page.create();

    expect(api.create).not.toHaveBeenCalled();
    expect(page.nameError()).toBe('admin.rubricTemplates.create.required');
    expect(page.error()).toBeNull();

    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.setName('Repetida');
    page.create();

    expect(page.nameError()).toBe('admin.rubricTemplates.create.duplicate');
    expect(page.error()).toBeNull();
  });

  it('says the body was rejected, instead of a generic failure, on a 422', () => {
    render();
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    page.setName('Nueva');

    page.create();

    expect(page.error()).toBe('admin.rubricTemplates.create.invalid');
  });

  it('creates the draft with the name the person typed, from the form button', () => {
    const host = render();
    page.createOpen.set(true);
    fixture.detectChanges();

    const input = host.querySelector<HTMLInputElement>('form input');
    input!.value = 'Desde el formulario';
    input!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(page.name()).toBe('Desde el formulario');
    expect(host.querySelector('form generic-button button')?.getAttribute('type')).toBe('submit');

    host.querySelector('form')?.requestSubmit();

    expect(api.create).toHaveBeenCalledWith('Desde el formulario');
  });

  it('starts the next version of a published template and opens the new draft', () => {
    render();

    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });

    expect(api.nextVersion).toHaveBeenCalledWith('t1');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t2');
  });

  it('opens the draft the family already has instead of starting another one', () => {
    render([template('t1', 'PUBLISHED'), template('t4', 'DRAFT', 2)]);

    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });

    expect(api.nextVersion).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t4');
  });

  it('explains a 409 on the next version and a 403 on create', () => {
    render();
    api.nextVersion.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });
    expect(page.error()).toBe('admin.rubricTemplates.errors.nextConflict');

    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.setName('Otra');
    page.create();
    expect(page.error()).toBe('admin.rubricTemplates.errors.forbidden');
  });

  it('shows the empty state and the load error with a retry', () => {
    const host = render([]);
    expect(host.textContent).toContain('admin.rubricTemplates.empty');

    templates.value.set(undefined);
    templates.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(host.textContent).toContain('admin.rubricTemplates.loadError');
  });

  it('pages six cards and eight rows, remembering the chosen view', () => {
    render(Array.from({ length: 9 }, (_, i) => template(`t${i}`, 'PUBLISHED', i + 1)));

    expect(page.visible()).toHaveLength(6);

    page.setMode('list');

    expect(page.visible()).toHaveLength(8);
    expect(localStorage.getItem('tpi.view.admin.rubricTemplates')).toBe('list');
  });
});
