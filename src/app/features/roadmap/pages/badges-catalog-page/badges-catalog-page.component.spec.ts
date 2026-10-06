import { Signal, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import { BadgeCatalog, BadgeCriterion, BadgeType } from '../../data-access/badges/badges.models';
import { BadgesApiError } from '../../data-access/badges-http/http-badges.adapter';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import { BadgesCatalogPageComponent } from './badges-catalog-page.component';

interface BadgesCatalogInternals {
  badges: Signal<BadgeCatalog[]>;
  showForm: WritableSignal<boolean>;
  saving: Signal<boolean>;
  errorMessage: Signal<string | null>;
  name: WritableSignal<string>;
  iconSel: WritableSignal<string | null>;
  type: WritableSignal<BadgeType>;
  criterion: WritableSignal<BadgeCriterion | null>;
  create: (e: Event) => void;
}

interface BadgesDataPortMock {
  getCatalog: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  getEarnedByStudent: ReturnType<typeof vi.fn>;
}

describe('BadgesCatalogPageComponent', () => {
  let fixture: ComponentFixture<BadgesCatalogPageComponent>;
  let component: BadgesCatalogPageComponent;
  let badgesDataMock: BadgesDataPortMock;

  const COURSE_ID = 'cohort-abc-123';
  const SAMPLE_BADGE: BadgeCatalog = {
    badgeId: 'b-1',
    code: 'GENERIC_STAR',
    name: 'Pionero',
    description: 'Insignia inicial',
    type: 'CROSS_CUTTING',
    origin: 'TEACHER',
    pendingIcon: false,
    criterion: 'MIN_XP',
    valueCriterion: 100,
  };

  beforeEach(async () => {
    badgesDataMock = {
      getCatalog: vi.fn(() => of([SAMPLE_BADGE])),
      create: vi.fn(() => of(SAMPLE_BADGE)),
      getEarnedByStudent: vi.fn(() => of([])),
    };

    const roleServiceMock = {
      role: signal<'TEACHER' | 'STUDENT'>('TEACHER'),
    };

    const storeMock = {
      courseCohortId: signal('store-cohort-default'),
      sections: signal([]),
    };

    await TestBed.configureTestingModule({
      imports: [BadgesCatalogPageComponent],
      providers: [
        provideRouter([]),
        { provide: BadgesDataPort, useValue: badgesDataMock },
        { provide: RoadmapRoleService, useValue: roleServiceMock },
        { provide: RoadmapStore, useValue: storeMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (key: string): string | null => (key === 'id' ? COURSE_ID : null) },
              queryParamMap: { get: (): string | null => null },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BadgesCatalogPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads catalog for the route courseCohortId on init', () => {
    expect(badgesDataMock.getCatalog).toHaveBeenCalledWith(COURSE_ID);
    const comp = component as unknown as BadgesCatalogInternals;
    expect(comp.badges().length).toBe(1);
    expect(comp.badges()[0].name).toBe('Pionero');

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Pionero');
  });

  it('creates badge and refreshes catalog upon successful submission', () => {
    const comp = component as unknown as BadgesCatalogInternals;
    comp.showForm.set(true);
    comp.name.set('Nueva Medalla');
    comp.iconSel.set('GENERIC_GEM');
    comp.type.set('CROSS_CUTTING');
    comp.criterion.set('ZONE_P90');
    fixture.detectChanges();

    const fakeEvent = new Event('submit');
    comp.create(fakeEvent);

    expect(badgesDataMock.create).toHaveBeenCalledWith(COURSE_ID, {
      name: 'Nueva Medalla',
      icon: 'GENERIC_GEM',
      type: 'CROSS_CUTTING',
      criterion: 'ZONE_P90',
      valueCriterion: undefined,
      nodeId: undefined,
    });
    expect(comp.saving()).toBe(false);
    expect(comp.showForm()).toBe(false);
  });

  it('displays role=alert error and keeps form open when create fails with conflict 409', () => {
    badgesDataMock.create = vi.fn(() =>
      throwError(() => new BadgesApiError('create', 409, 'badge.duplicate-name', 'Duplicate name')),
    );

    const comp = component as unknown as BadgesCatalogInternals;
    comp.showForm.set(true);
    comp.name.set('Repetida');
    comp.iconSel.set('GENERIC_STAR');
    comp.type.set('CROSS_CUTTING');
    comp.criterion.set('ZONE_P90');
    fixture.detectChanges();

    const fakeEvent = new Event('submit');
    comp.create(fakeEvent);
    fixture.detectChanges();

    expect(comp.saving()).toBe(false);
    expect(comp.showForm()).toBe(true);
    expect(comp.errorMessage()).toBe('Ya existe una insignia con este nombre en el curso.');

    const alertEl = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alertEl).toBeTruthy();
    expect(alertEl?.textContent).toContain('Ya existe una insignia con este nombre en el curso.');
  });

  it('displays error message when create fails with 403 forbidden', () => {
    badgesDataMock.create = vi.fn(() =>
      throwError(() => new BadgesApiError('create', 403, 'course.not-owner', 'Forbidden')),
    );

    const comp = component as unknown as BadgesCatalogInternals;
    comp.showForm.set(true);
    comp.name.set('Ajena');
    comp.iconSel.set('GENERIC_STAR');
    comp.type.set('CROSS_CUTTING');
    comp.criterion.set('ZONE_P90');
    fixture.detectChanges();

    comp.create(new Event('submit'));
    fixture.detectChanges();

    expect(comp.saving()).toBe(false);
    expect(comp.errorMessage()).toBe('No tenés permisos de edición en este curso.');
  });
});
