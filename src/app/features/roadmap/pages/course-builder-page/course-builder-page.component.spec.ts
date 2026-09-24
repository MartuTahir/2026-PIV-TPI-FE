import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CourseBuilderPageComponent } from './course-builder-page.component';
import { StoreService } from '../../data-access/educa/store.service';
import { StorageService } from '../../data-access/educa/storage.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';

describe('BuilderComponent (Educa)', () => {
  let fixture: ComponentFixture<CourseBuilderPageComponent>;
  let component: CourseBuilderPageComponent;
  let store: StoreService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CourseBuilderPageComponent],
      providers: [
        provideRouter([]),
        StoreService,
        StorageService,
        RoadmapStore,
        SaveFeedbackService,
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (): string => '11111111-1111-1111-1111-111111111111' } },
          },
        },
      ],
    }).compileComponents();

    store = TestBed.inject(StoreService);
    fixture = TestBed.createComponent(CourseBuilderPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('initializes and opens the seed subject', () => {
    expect(component).toBeTruthy();
    expect(store.current()).toBeTruthy();
    expect(store.current()?.sections.length).toBeGreaterThan(0);
  });

  it('adds a new section and allows editing its biome', () => {
    component.addSection('Unidad Glacial');
    const u = store.current()!.sections.find(x => x.title === 'Unidad Glacial');
    expect(u).toBeTruthy();

    component.editSection(u!.id, u!.title, 'Zona fría', '#06b6d4', 'snow');
    expect(component.editing()).toBeTruthy();

    component.onSave({
      title: 'Unidad Glacial Actualizada',
      description: 'Zona fría con nieve',
      color: '#06b6d4',
      biome: 'snow',
    });

    const savedU = store.current()!.sections.find(x => x.id === u!.id);
    expect(savedU?.title).toBe('Unidad Glacial Actualizada');
    expect(savedU?.biome).toBe('snow');

    // Verifies that the 'snow' biome was projected to the 3D Roadmap
    const rm = JSON.parse(localStorage.getItem('roadmap-mock-v3')!) as {
      sections: { name: string; biome: string }[];
    };
    const u3d = rm.sections.find(x => x.name === 'Unidad Glacial Actualizada');
    expect(u3d).toBeTruthy();
    expect(u3d?.biome).toBe('Snow');
  });
});
