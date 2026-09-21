import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StoreService } from './store.service';
import { StorageService } from './storage.service';
import { RoadmapStore } from '../roadmap/roadmap.store';
import { RoadmapDataPort } from '../roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../roadmap/in-memory-roadmap.adapter';
import { SaveFeedbackService } from '../feedback/save-feedback.service';

interface StoredActivity {
  name: string;
  type: string;
  isMandatory: boolean;
}
interface StoredSection {
  name: string;
  biome: string;
  activities: StoredActivity[];
}

/** Roadmap projected to the 3D engine, as `InMemoryRoadmapAdapter` persists it. */
function storedRoadmap(): { sections: StoredSection[] } {
  return JSON.parse(localStorage.getItem('roadmap-mock-v3') ?? '{"sections":[]}') as {
    sections: StoredSection[];
  };
}

describe('StoreService (Educa)', () => {
  let service: StoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        StoreService,
        StorageService,
        RoadmapStore,
        SaveFeedbackService,
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
      ],
    });

    service = TestBed.inject(StoreService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('lists the initial subjects (seed)', () => {
    const list = service.listAll();
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].name).toContain('Programación');
  });

  it('allows creating a subject and adding sections with biomes', () => {
    const a = service.create('Algoritmos Avanzados', 'Descripción de prueba');
    expect(a.name).toBe('Algoritmos Avanzados');
    expect(service.current()?.id).toBe(a.id);

    service.addSection('Nivel Volcánico');
    let current = service.current()!;
    expect(current.sections.length).toBe(1);
    const uId = current.sections[0].id;

    // Switch to the lava biome
    service.editSection(uId, { biome: 'lava', title: 'Tierras de Fuego' });
    current = service.current()!;
    expect(current.sections[0].biome).toBe('lava');
    expect(current.sections[0].title).toBe('Tierras de Fuego');

    // Check synchronization with the global Roadmap (3D)
    expect(localStorage.getItem('roadmap-mock-v3')).toBeTruthy();
    const rm = storedRoadmap();
    expect(rm.sections.length).toBe(1);
    expect(rm.sections[0].name).toBe('Tierras de Fuego');
    // 'lava' is projected as 'Nether' for the 3D engine
    expect(rm.sections[0].biome).toBe('Nether');
  });

  it('allows adding modules and attachments that are projected as activities', () => {
    service.create('Curso Web', 'Frontend y Backend');
    service.addSection('Unidad Frontend');
    const uId = service.current()!.sections[0].id;
    service.editSection(uId, { biome: 'snow' });

    service.addModule(uId, 'Módulo CSS');
    const mId = service.current()!.sections[0].modules[0].id;

    // Add an attachment of type exercise and one of type video
    service.addAttachment(uId, mId, 'Quiz de Flexbox', 'exercise');
    service.addAttachment(uId, mId, 'Tutorial Grid', 'video');

    const currentU = service.current()!.sections[0];
    expect(currentU.modules[0].attachments.length).toBe(2);

    // Verify synchronization in the student's roadmap
    const rm = storedRoadmap();
    const u3d = rm.sections[0];
    expect(u3d.biome).toBe('Snow');
    expect(u3d.activities.length).toBe(2);

    const exerciseAct = u3d.activities.find(act => act.name === 'Quiz de Flexbox');
    expect(exerciseAct).toBeTruthy();
    expect(exerciseAct?.type).toBe('practical-challenge');
    expect(exerciseAct?.isMandatory).toBe(true);

    const videoAct = u3d.activities.find(act => act.name === 'Tutorial Grid');
    expect(videoAct).toBeTruthy();
    expect(videoAct?.type).toBe('theory');
    expect(videoAct?.isMandatory).toBe(false);
  });

  it('does not generate artificial activities if a module has no attachments', () => {
    service.create('Matemáticas', 'Cálculo');
    service.addSection('Álgebra');
    const uId = service.current()!.sections[0].id;
    service.addModule(uId, 'Módulo Vacío Sin Anexos');

    const rm = storedRoadmap();
    expect(rm.sections[0].activities.length).toBe(0);
  });
});
