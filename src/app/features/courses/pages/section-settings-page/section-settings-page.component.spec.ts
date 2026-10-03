import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import {
  DEFAULT_SECTION_SETTINGS,
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
  SectionSettingsRequest,
  SectionSettingsResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionSettingsPageComponent } from './section-settings-page.component';

const SECTION: SectionResponse = {
  id: 'section-1',
  courseCohortId: 'cohort-1',
  title: 'Unidad 1',
  description: 'Resumen',
  orderIndex: 0,
  isVisible: true,
  isActive: true,
  activeActivityCount: 2,
  settings: { ...DEFAULT_SECTION_SETTINGS_RESPONSE, revision: 3 },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

class FacadeStub {
  readonly cohort = signal({
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE' as const,
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    invitationCode: 'PIV-2026',
    professorRole: 'PROFESSOR' as const,
  });
  readonly canWrite = signal(true);
}

class SectionsServiceStub {
  readonly value = signal<SectionResponse | undefined>(SECTION);
  readonly reload = vi.fn<() => void>();
  readonly resource = {
    value: this.value,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: this.reload,
  } as unknown as HttpResourceRef<SectionResponse | undefined>;
  readonly updateSection = vi.fn<
    (id: string, payload: UpdateSectionRequest) => Observable<SectionResponse>
  >((_id, payload) =>
    of({
      ...SECTION,
      ...payload,
      settings: { ...SECTION.settings, revision: 4 },
    }),
  );
  readonly replaceSectionSettings = vi.fn<
    (
      id: string,
      revision: number,
      payload: SectionSettingsRequest,
    ) => Observable<SectionSettingsResponse>
  >(() => of({ ...DEFAULT_SECTION_SETTINGS_RESPONSE, revision: 5 }));

  getSectionById(): HttpResourceRef<SectionResponse | undefined> {
    return this.resource;
  }
}

class SectionRestrictionsServiceStub {
  readonly reload = vi.fn<() => void>();
  readonly resource = {
    value: signal<SectionRestrictionConfiguration | undefined>(EMPTY_SECTION_RESTRICTIONS),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: this.reload,
  } as unknown as HttpResourceRef<SectionRestrictionConfiguration | undefined>;
  readonly restrictions = vi.fn(() => this.resource);
  readonly replaceRestrictions = vi.fn(
    (_id: string, configuration: SectionRestrictionConfiguration) => of(configuration),
  );
}

describe('SectionSettingsPageComponent', () => {
  let fixture: ComponentFixture<SectionSettingsPageComponent>;
  let service: SectionsServiceStub;
  let restrictionService: SectionRestrictionsServiceStub;

  beforeEach(async () => {
    service = new SectionsServiceStub();
    restrictionService = new SectionRestrictionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [SectionSettingsPageComponent],
      providers: [
        provideRouter([]),
        { provide: CohortContextFacade, useValue: new FacadeStub() },
        { provide: SectionsService, useValue: service },
        { provide: SectionRestrictionsService, useValue: restrictionService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionSettingsPageComponent);
    fixture.componentRef.setInput('sectionId', SECTION.id);
    fixture.detectChanges();
  });

  it('renders a routed page with course context and no modal', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Programación IV');
    expect(compiled.textContent).toContain('Configuración de la sección');
    expect(compiled.textContent).toContain('Unidad 1');
    expect(compiled.querySelector('generic-breadcrumb')).toBeTruthy();
    expect(compiled.querySelector('generic-modal')).toBeNull();
    expect(compiled.querySelector('.page-header')?.textContent).not.toContain('Restricciones');
    expect(compiled.querySelector('.restrictions-footer')?.textContent).toContain(
      'Añadir restricción',
    );
  });

  it('uses the current revision and returns to General when settings are saved', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.save({
      title: SECTION.title,
      description: SECTION.description,
      isVisible: SECTION.isVisible,
      settings: DEFAULT_SECTION_SETTINGS,
    });

    expect(service.updateSection).not.toHaveBeenCalled();
    expect(service.replaceSectionSettings).toHaveBeenCalledWith(
      SECTION.id,
      3,
      DEFAULT_SECTION_SETTINGS,
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('uses the revision returned by the core update before saving settings', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.save({
      title: 'Unidad editada',
      description: 'Nuevo resumen',
      isVisible: false,
      settings: DEFAULT_SECTION_SETTINGS,
    });

    expect(service.updateSection).toHaveBeenCalledWith(SECTION.id, {
      title: 'Unidad editada',
      description: 'Nuevo resumen',
      isVisible: false,
    });
    expect(service.replaceSectionSettings).toHaveBeenCalledWith(
      SECTION.id,
      4,
      DEFAULT_SECTION_SETTINGS,
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('returns to the cohort general page', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.goBack();

    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('opens and persists restrictions from the settings screen', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [{ type: 'DATE', from: '2026-10-01T09:00:00-03:00' }],
    };

    compiled.querySelector<HTMLElement>('.restrictions-footer generic-button')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isRestrictionsOpen()).toBe(true);
    expect(compiled.querySelector('app-section-restriction-editor')).toBeTruthy();

    fixture.componentInstance.saveRestrictions(configuration);

    expect(restrictionService.replaceRestrictions).toHaveBeenCalledWith(SECTION.id, configuration);
    expect(fixture.componentInstance.isRestrictionsOpen()).toBe(false);
    expect(fixture.componentInstance.successMessage()).toContain('restricciones');
  });
});
