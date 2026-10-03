import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, ActivatedRoute, RouterLink } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';
import { CourseBuilderPageComponent } from './course-builder-page.component';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';

const NEW_COURSE = '22222222-2222-2222-2222-222222222222';

describe('CourseBuilderPageComponent (list editor in nodes)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function create(courseId: string): Promise<ComponentFixture<CourseBuilderPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [CourseBuilderPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        {
          provide: ChallengesService,
          useValue: {
            getChallengeById: (_id: string): Observable<{ retries: number }> => of({ retries: 2 }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: (): string => courseId } } },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CourseBuilderPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<CourseBuilderPageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('opens the course of the route and lists its sections and nodes', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const first = component.store.sections()[0];

    expect(component.store.courseCohortId()).toBe(COURSE_SEED_ID);
    expect(component.counts().sections).toBeGreaterThan(0);
    expect(component.counts().nodes).toBeGreaterThan(0);
    expect(text(fixture)).toContain(first.name);
    expect(text(fixture)).toContain(first.activities[0].name);
    expect(text(fixture)).not.toContain('Módulo');
  });

  it('offers the template on a course without roadmap and builds it on click', async () => {
    const fixture = await create(NEW_COURSE);
    const button = fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(b => (b.nativeElement as HTMLElement).textContent?.includes('Crear desde plantilla'));
    expect(button).toBeDefined();

    button?.triggerEventHandler('click');
    fixture.detectChanges();

    expect(fixture.componentInstance.store.roadmap()?.courseCohortId).toBe(NEW_COURSE);
    expect(text(fixture)).not.toContain('Crear desde plantilla');
  });

  it('adds a section with the quick input', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const before = component.counts().sections;

    component.addSection('Unidad Glacial');
    component.addSection('   ');
    fixture.detectChanges();

    expect(component.counts().sections).toBe(before + 1);
    expect(text(fixture)).toContain('Unidad Glacial');
  });

  it('edits the name and biome of a section from the dialog', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];

    component.editSection(section.id);
    expect(component.editing()?.title).toBe(section.name);
    component.onSave({ title: 'Unidad Nevada', description: '', biome: 'snow' });

    const saved = component.store.sectionById(section.id);
    expect(saved?.name).toBe('Unidad Nevada');
    expect(saved?.biome).toBe('Snow');
    expect(component.editing()).toBeNull();
  });

  it('creates a node of the chosen type in a section', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];

    component.newNode(section.id);
    component.onSave({ title: 'Parcial', description: '', nodeType: 'boss' });
    fixture.detectChanges();

    const node = component.store.sectionById(section.id)?.activities.at(-1);
    expect(node?.name).toBe('Parcial');
    expect(node?.type).toBe('boss');
    expect(text(fixture)).toContain('Examen final');
    expect(component.editing()).toBeNull();
  });

  it('keeps the dialog open when a new node has no name', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];
    const before = section.activities.length;

    component.newNode(section.id);
    component.onSave({ title: '  ', description: '' });

    expect(component.editing()).not.toBeNull();
    expect(component.store.sectionById(section.id)?.activities.length).toBe(before);
  });

  it('edits a node keeping what the dialog does not show', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];
    const node = section.activities[0];

    component.editNode(section.id, node);
    component.onSave({ title: 'Nuevo nombre', description: 'Otra', nodeType: node.type });

    const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === node.id);
    expect(saved?.name).toBe('Nuevo nombre');
    expect(saved?.description).toBe('Otra');
    expect(saved?.isMandatory).toBe(node.isMandatory);
    expect(saved?.allowedRetries).toBe(node.allowedRetries);
  });

  it('changes mandatory reading of a content node from the dialog (HU-11, T-11.4)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store
      .sections()
      .find(s => s.activities.some(a => a.type === 'theory'));
    const node = section?.activities.find(a => a.type === 'theory');
    if (!section || !node) throw new Error('seed has no content node to test against');

    component.editNode(section.id, node);
    expect(component.editing()?.isMandatory).toBe(node.isMandatory);

    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      isMandatory: !node.isMandatory,
    });

    const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === node.id);
    expect(saved?.isMandatory).toBe(!node.isMandatory);
  });

  it('shows a course without roadmap as empty, and its first section creates it', async () => {
    const fixture = await create(NEW_COURSE);
    const component = fixture.componentInstance;

    expect(component.store.roadmap()).toBeNull();
    expect(text(fixture)).toContain('Curso nuevo');
    expect(text(fixture)).toContain('añadí tu primera unidad a mano');

    component.addSection('Intro');
    fixture.detectChanges();

    expect(component.store.roadmap()?.courseCohortId).toBe(NEW_COURSE);
    expect(component.store.sections().map(s => s.name)).toEqual(['Intro']);
  });

  it('links to the map of the same course', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const links = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());

    expect(links).toContain(`/roadmap/teacher/map/${COURSE_SEED_ID}`);
  });

  it('opens the node assistant with the section preselected', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];

    component.openWizard(section.id);
    fixture.detectChanges();

    expect(component.wizardSectionId()).toBe(section.id);
    expect(text(fixture)).toContain('Asistente de nodo');
  });

  it('saves the assistant node and closes it', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];
    const before = section.activities.length;

    component.openWizard(section.id);
    component.onWizardSave({
      sectionId: section.id,
      node: {
        name: 'Lectura del asistente',
        type: 'theory',
        isMandatory: true,
        allowedRetries: 1,
      },
    });
    fixture.detectChanges();

    const saved = component.store.sectionById(section.id)?.activities;
    expect(saved?.length).toBe(before + 1);
    expect(saved?.at(-1)?.name).toBe('Lectura del asistente');
    expect(component.wizardSectionId()).toBeNull();
  });

  it('closes the assistant without saving', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];

    component.openWizard(section.id);
    component.closeWizard();

    expect(component.wizardSectionId()).toBeNull();
  });

  it('saves the rules assistant and closes it', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];
    const node = section.activities[0];

    component.openRules(node.id);
    fixture.detectChanges();
    expect(component.rulesNodeId()).toBe(node.id);
    expect(text(fixture)).toContain('Asistente de reglas');

    component.onRulesSave({ nodeId: node.id, mode: 'OR', prerequisiteNodeIds: [] });

    expect(component.rulesNodeId()).toBeNull();
  });

  it('renders node state badges including availability and difficulty XP', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const content = text(fixture);

    expect(content).toContain('Disponible');
    expect(content).toContain('Obligatoria');
    expect(content).toContain('XP');
  });

  it('counts incoming prerequisites for each node', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const connections = component.store.connections();

    if (connections.length > 0) {
      const targetId = connections[0].nodeDestinationId;
      const count = component.prerequisiteCountFor(targetId);
      expect(count).toBeGreaterThan(0);
    }
  });

  it('preloads lives policy and availability into the node editor (T-41.3)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections()[0];
    const node = section.activities[0];

    component.editNode(section.id, node);

    expect(component.editing()?.livesPolicy).toBe(node.livesPolicy);
    expect(component.editing()?.available).toBe(node.available);
  });

  it('saves lives policy and availability from the dialog, persisting a reload (T-41.3)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store
      .sections()
      .find(s => s.activities.some(a => a.type === 'practical-challenge'));
    const node = section?.activities.find(a => a.type === 'practical-challenge');
    if (!section || !node) throw new Error('seed has no practical challenge to test against');

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      livesPolicy: 'RECOVERY',
      available: false,
    });

    const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === node.id);
    expect(saved?.livesPolicy).toBe('RECOVERY');
    expect(saved?.available).toBe(false);
    expect(component.editing()).toBeNull();

    // Persists a reload (criterion: vidas y disponibilidad persisten al recargar).
    component.store.open(COURSE_SEED_ID);
    const reloaded = component.store
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(reloaded?.livesPolicy).toBe('RECOVERY');
    expect(reloaded?.available).toBe(false);
  });

  it('shows the Motor retries read-only without editing them (T-41.3)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const section = component.store.sections().find(s => s.activities.some(a => a.challengeId));
    const node = section?.activities.find(a => a.challengeId);
    if (!section || !node) throw new Error('seed has no node with challengeId to test against');
    const retriesBefore = node.allowedRetries;

    component.editNode(section.id, node);
    expect(component.retriesFromMotor()).toBe(2);

    component.onSave({ title: node.name, description: '', nodeType: node.type });

    const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === node.id);
    expect(saved?.allowedRetries).toBe(retriesBefore);
    expect(component.retriesFromMotor()).toBeNull();
  });

  it('keeps the panel usable when the Motor is unreachable (T-41.3)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const challenges = TestBed.inject(ChallengesService) as unknown as {
      getChallengeById: (id: string) => ReturnType<ChallengesService['getChallengeById']>;
    };
    vi.spyOn(challenges, 'getChallengeById').mockReturnValue(
      throwError(() => new Error('motor down')),
    );
    const section = component.store.sections().find(s => s.activities.some(a => a.challengeId));
    const node = section?.activities.find(a => a.challengeId);
    if (!section || !node) throw new Error('seed has no node with challengeId to test against');

    component.editNode(section.id, node);

    expect(component.editing()?.nodeId).toBe(node.id);
    expect(component.retriesFromMotor()).toBeNull();
  });
});
