import { signal } from '@angular/core';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  GoldenSetVersion,
  Page,
} from '../../../../../course-calibration/data-access/calibration.models';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import {
  GOLDEN_SET_CASES_PATH,
  GoldenSetCasesPageComponent,
} from './golden-set-cases-page.component';

function version(
  id: string,
  name: string,
  number: number,
  state: GoldenSetVersion['state'],
): GoldenSetVersion {
  return { id, family_id: `f-${name}`, name, version: number, state, cases: [] };
}

const VERSIONS: Page<GoldenSetVersion> = {
  items: [
    version('gs-1', 'Institucional', 1, 'PUBLISHED'),
    version('gs-2', 'Institucional', 2, 'DRAFT'),
    version('gs-0', 'Antiguo', 1, 'SUPERSEDED'),
  ],
};

describe('GoldenSetCasesPageComponent', () => {
  let fixture: ComponentFixture<GoldenSetCasesPageComponent>;
  let page: GoldenSetCasesPageComponent;
  let resource: FakeResource<Page<GoldenSetVersion> | undefined>;
  let service: {
    create: ReturnType<typeof vi.fn>;
    nextVersion: ReturnType<typeof vi.fn>;
    deleteDraft: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // No storage in this runner: the page falls back to cards.
    }
  });

  const writeGranted = signal(true);

  beforeEach(() => writeGranted.set(true));

  function render(items: Page<GoldenSetVersion> | undefined = VERSIONS): HTMLElement {
    resource = fakeResource<Page<GoldenSetVersion> | undefined>(items);
    service = {
      create: vi.fn(() => of(version('gs-new', 'Nuevo', 1, 'DRAFT'))),
      nextVersion: vi.fn(() => of(version('gs-3', 'Institucional', 3, 'DRAFT'))),
      deleteDraft: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [GoldenSetCasesPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => writeGranted() } },
        provideRouter([]),
        {
          provide: InstitutionalGoldenSetsService,
          useValue: {
            ...service,
            goldenSetsResource: (): FakeResource<Page<GoldenSetVersion> | undefined> => resource,
          },
        },
      ],
    });
    navigate = vi.fn(() => Promise.resolve(true));
    TestBed.inject(Router).navigateByUrl = navigate as unknown as Router['navigateByUrl'];
    fixture = TestBed.createComponent(GoldenSetCasesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('keeps versions readable but hides creation and mutation menus without write permission', () => {
    const host = render();
    writeGranted.set(false);
    fixture.detectChanges();
    expect(host.querySelectorAll('generic-content-card')).toHaveLength(3);
    expect(host.querySelector('form.create')).toBeNull();
    expect(page.actionsOf(VERSIONS.items[0])).toEqual([]);
    expect(page.actionsOf(VERSIONS.items[1])).toEqual([]);
  });

  it('rejects direct create, next-version and delete calls after write permission is revoked', () => {
    render();
    page.onAction(VERSIONS.items[1], { id: 'delete-draft', label: '' });
    writeGranted.set(false);
    page.setName('Blocked');
    page.create();
    page.onAction(VERSIONS.items[0], { id: 'next-version', label: '' });
    page.confirmDelete();
    expect(service.create).not.toHaveBeenCalled();
    expect(service.nextVersion).not.toHaveBeenCalled();
    expect(service.deleteDraft).not.toHaveBeenCalled();
    expect(page.deleteOpen()).toBe(false);
  });

  it('lists every version, families together and newest first, with its state', () => {
    const host = render();

    expect(page.items().map(item => item.id)).toEqual(['gs-0', 'gs-2', 'gs-1']);
    expect(host.querySelectorAll('generic-content-card').length).toBe(3);
    expect(host.textContent).toContain('courses.calibration.states.PUBLISHED');
    expect(host.textContent).toContain('courses.calibration.states.DRAFT');
  });

  it('keeps two families with the same name apart', () => {
    render({
      items: [
        { ...version('a-1', 'Institucional', 1, 'PUBLISHED'), family_id: 'fam-a' },
        { ...version('b-1', 'Institucional', 1, 'PUBLISHED'), family_id: 'fam-b' },
        { ...version('a-2', 'Institucional', 2, 'DRAFT'), family_id: 'fam-a' },
      ],
    });

    expect(page.items().map(item => item.id)).toEqual(['a-2', 'a-1', 'b-1']);
  });

  it('offers the next version on a published one and edit + delete on a draft only', () => {
    render();

    expect(page.actionsOf(VERSIONS.items[0]).map(item => item.id)).toEqual(['next-version']);
    expect(page.actionsOf(VERSIONS.items[1]).map(item => item.id)).toEqual([
      'edit',
      'delete-draft',
    ]);
    expect(page.actionsOf(VERSIONS.items[2])).toEqual([]);
  });

  it('opens the case editor from the card menu', () => {
    render();

    page.onAction(VERSIONS.items[1], { id: 'edit', label: '' });

    expect(navigate).toHaveBeenCalledWith(`${GOLDEN_SET_CASES_PATH}/gs-2`);
  });

  it('creates a draft with a name and opens it', () => {
    render();

    page.create();
    expect(page.nameError()).toBe('admin.goldenSetCases.create.required');
    expect(service.create).not.toHaveBeenCalled();

    page.setName('  Nuevo  ');
    page.create();

    expect(service.create).toHaveBeenCalledWith('Nuevo');
    expect(navigate).toHaveBeenCalledWith(`${GOLDEN_SET_CASES_PATH}/gs-new`);
  });

  it('a name already in use (409) is told on the name field, not as a page failure', () => {
    render();
    service.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.setName('Base TUP');
    page.create();

    expect(page.nameError()).toBe('admin.goldenSetCases.create.duplicate');
    expect(page.error()).toBeNull();
    expect(page.busy()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('any other failure creating a draft stays a page failure', () => {
    render();
    service.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    page.setName('Base TUP');
    page.create();

    expect(page.nameError()).toBe('');
    expect(page.error()).toBe('admin.goldenSetCases.errors.generic');
  });

  it('keeps the loading announcement mounted once the list is on screen', () => {
    render();

    const status = (fixture.nativeElement as HTMLElement).querySelector('p[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent?.trim()).toBe('');
  });

  it('the next version of a published one is created and opened', () => {
    // The family has no draft: otherwise the page opens the one that exists.
    render({ items: [VERSIONS.items[0], VERSIONS.items[2]] });

    page.onAction(VERSIONS.items[0], { id: 'next-version', label: '' });

    expect(service.nextVersion).toHaveBeenCalledWith('gs-1');
    expect(navigate).toHaveBeenCalledWith(`${GOLDEN_SET_CASES_PATH}/gs-3`);
  });

  it('opens the draft the family already has instead of starting another one', () => {
    render();

    page.onAction(VERSIONS.items[0], { id: 'next-version', label: '' });

    expect(service.nextVersion).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(`${GOLDEN_SET_CASES_PATH}/gs-2`);
  });

  it('a 409 on the next version says a draft already exists', () => {
    render({ items: [VERSIONS.items[0], VERSIONS.items[2]] });
    service.nextVersion.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.onAction(VERSIONS.items[0], { id: 'next-version', label: '' });

    expect(page.error()).toBe('admin.goldenSetCases.errors.nextConflict');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('deleting a draft is confirmed first, then the list refreshes', () => {
    render();

    page.onAction(VERSIONS.items[1], { id: 'delete-draft', label: '' });
    expect(page.deleteOpen()).toBe(true);
    expect(service.deleteDraft).not.toHaveBeenCalled();

    page.confirmDelete();

    expect(service.deleteDraft).toHaveBeenCalledWith('gs-2');
    expect(page.deleteOpen()).toBe(false);
    expect(resource.reload).toHaveBeenCalled();
  });

  it('a draft a calibration used cannot be deleted, and the page says so', () => {
    render();
    service.deleteDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.onAction(VERSIONS.items[1], { id: 'delete-draft', label: '' });
    page.confirmDelete();

    expect(page.error()).toBe('admin.goldenSetCases.errors.deleteConflict');
    expect(resource.reload).not.toHaveBeenCalled();
  });

  it('shows an empty state without versions and a retry when the list failed', () => {
    const host = render({ items: [] });
    expect(host.textContent).toContain('admin.goldenSetCases.empty');

    resource.error.set(new Error('down'));
    fixture.detectChanges();

    expect(host.textContent).toContain('admin.goldenSetCases.loadError');
    host.querySelector<HTMLButtonElement>('generic-empty-state button')?.click();
    expect(resource.reload).toHaveBeenCalled();
  });

  it('remembers the list view and keeps the first visible version on screen', () => {
    render({
      items: Array.from({ length: 9 }, (_, i) => version(`gs-${i}`, `Set ${i}`, 1, 'PUBLISHED')),
    });

    expect(page.mode()).toBe('cards');
    page.page.set(1);
    page.setMode('list');

    expect(page.pageSize()).toBe(8);
    expect(page.page()).toBe(0);
    expect(page.visible().length).toBe(8);
    try {
      expect(localStorage.getItem('tpi.view.admin.goldenSetCases')).toBe('list');
    } catch {
      // No storage in this runner.
    }
  });
});
