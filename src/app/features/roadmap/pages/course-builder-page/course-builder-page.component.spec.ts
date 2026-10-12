import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, ActivatedRoute, RouterLink } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, Subject, throwError } from 'rxjs';
import { CourseBuilderPageComponent } from './course-builder-page.component';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { Roadmap, Section } from '../../data-access/roadmap/roadmap.models';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { emptyChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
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
        provideSpanishI18n(),
        {
          provide: ChallengePoolStore,
          useValue: { catalog: signal(emptyChallengePoolCatalog()), reload: (): void => undefined },
        },
        {
          provide: ChallengesService,
          useValue: {
            getChallengeVersions: (_id: string): Observable<{ retries: number }[]> =>
              of([{ retries: 2 }]),
            getOwnChallenges: (): Observable<{ content: { id: string; retries: number }[] }> =>
              of({ content: [] }),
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

  it('shows the sections read-only, with no way to add, edit, move or remove them (T-37.1)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const root = fixture.nativeElement as HTMLElement;
    const sectionRows = Array.from(root.querySelectorAll('.section-row'));

    expect(sectionRows.length).toBe(fixture.componentInstance.counts().sections);
    expect(root.querySelector('input')).toBeNull();
    expect(text(fixture)).not.toContain('+ Unidad');
    for (const row of sectionRows) {
      expect(row.querySelector('button')).toBeNull();
      expect(row.querySelector('generic-button')).toBeNull();
    }
    expect(root.querySelector('[aria-label="Subir unidad"]')).toBeNull();
    expect(root.querySelector('[aria-label="Bajar unidad"]')).toBeNull();
  });

  it('links every section to the section list of the cohort in Courses', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const links = fixture.debugElement
      .queryAll(By.css('a.section-link'))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());

    expect(links.length).toBe(fixture.componentInstance.counts().sections);
    expect(new Set(links)).toEqual(new Set([`/courses/${COURSE_SEED_ID}/sections`]));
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

  it('shows a course without roadmap as empty, without offering to add sections by hand', async () => {
    const fixture = await create(NEW_COURSE);
    const component = fixture.componentInstance;

    expect(component.store.roadmap()).toBeNull();
    expect(text(fixture)).toContain('Curso nuevo');
    expect(text(fixture)).toContain('Las unidades se gestionan en Cursos');
    expect(text(fixture)).not.toContain('a mano');
    expect((fixture.nativeElement as HTMLElement).querySelector('input')).toBeNull();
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

  it('does not save availability when the node edit fails (chained save)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const port = TestBed.inject(RoadmapDataPort);
    const section = component.store.sections()[0];
    const node = section.activities[0];
    vi.spyOn(port, 'updateActivity').mockReturnValue(throwError(() => new Error('edit rejected')));
    const availability = vi.spyOn(port, 'updateAvailability');

    component.editNode(section.id, node);
    component.onSave({
      title: 'Nuevo nombre',
      description: '',
      nodeType: node.type,
      available: false,
    });

    expect(component.editing()).not.toBeNull();
    expect(availability).not.toHaveBeenCalled();
    const kept = component.store.sectionById(section.id)?.activities.find(a => a.id === node.id);
    expect(kept?.available).toBe(node.available);
  });

  it('keeps the panel usable when the Motor is unreachable (T-41.3)', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const challenges = TestBed.inject(ChallengesService) as unknown as {
      getChallengeVersions: (id: string) => ReturnType<ChallengesService['getChallengeVersions']>;
    };
    vi.spyOn(challenges, 'getChallengeVersions').mockReturnValue(
      throwError(() => new Error('motor down')),
    );
    const section = component.store.sections().find(s => s.activities.some(a => a.challengeId));
    const node = section?.activities.find(a => a.challengeId);
    if (!section || !node) throw new Error('seed has no node with challengeId to test against');

    component.editNode(section.id, node);

    expect(component.editing()?.nodeId).toBe(node.id);
    expect(component.retriesFromMotor()).toBeNull();
  });

  it('reads the retries from the catalogue when the version history is not owned', async () => {
    const fixture = await create(COURSE_SEED_ID);
    const component = fixture.componentInstance;
    const challenges = TestBed.inject(ChallengesService) as unknown as {
      getChallengeVersions: (id: string) => ReturnType<ChallengesService['getChallengeVersions']>;
      getOwnChallenges: () => ReturnType<ChallengesService['getOwnChallenges']>;
    };
    vi.spyOn(challenges, 'getChallengeVersions').mockReturnValue(
      throwError(() => new Error('403 forbidden')),
    );
    const section = component.store.sections().find(s => s.activities.some(a => a.challengeId));
    const node = section?.activities.find(a => a.challengeId);
    if (!section || !node) throw new Error('seed has no node with challengeId to test against');
    vi.spyOn(challenges, 'getOwnChallenges').mockReturnValue(
      of({
        content: [{ id: node.challengeId, retries: 4 }],
      }) as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
    );

    component.editNode(section.id, node);

    expect(component.retriesFromMotor()).toBe(4);
  });

  describe('read-only sections with editable nodes (HU-37, T-37.5)', () => {
    type Fixture = ComponentFixture<CourseBuilderPageComponent>;

    function root(fixture: Fixture): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    function sectionNames(fixture: Fixture): string[] {
      return Array.from(root(fixture).querySelectorAll('.section-name')).map(
        el => el.textContent?.trim() ?? '',
      );
    }

    /** First section with at least two nodes, with the card that renders it. */
    function sectionWithNodes(fixture: Fixture): { card: Element; section: Section } {
      const sections = fixture.componentInstance.store.sections();
      const index = sections.findIndex(s => s.activities.length >= 2);
      const card = root(fixture).querySelectorAll('.section-row')[index]?.closest('generic-card');
      if (index < 0 || !card) throw new Error('seed has no section with two nodes to test against');
      return { card, section: sections[index] };
    }

    function buttonByText(scope: Element, label: string): HTMLElement {
      const button = Array.from(scope.querySelectorAll<HTMLElement>('generic-button')).find(b =>
        b.textContent?.includes(label),
      );
      if (!button) throw new Error(`no "${label}" button to click`);
      return button;
    }

    function nodeIds(fixture: Fixture, sectionId: string): string[] {
      const section = fixture.componentInstance.store.sectionById(sectionId);
      return section?.activities.map(a => a.id) ?? [];
    }

    it('tells the teacher that sections are managed in Courses while listing them', async () => {
      const fixture = await create(COURSE_SEED_ID);

      expect(sectionNames(fixture).length).toBeGreaterThan(0);
      expect(text(fixture)).toContain(
        'Las unidades se gestionan en Cursos: desde acá solo se editan sus nodos.',
      );
    });

    it('numbers the sections in the order it receives them', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const expected = fixture.componentInstance.store
        .sections()
        .map((section, index) => `${index + 1}. ${section.name}`);

      expect(sectionNames(fixture)).toEqual(expected);
    });

    it('follows a new section order from the data source without sorting on its own', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const store = fixture.componentInstance.store;
      const [first, second] = store.sections();

      TestBed.inject(RoadmapDataPort).moveSection(COURSE_SEED_ID, second.id, 'up').subscribe();
      store.reload();
      fixture.detectChanges();

      expect(sectionNames(fixture).slice(0, 2)).toEqual([`1. ${second.name}`, `2. ${first.name}`]);
    });

    it('names the section in the accessible label of each Courses link', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const labels = Array.from(root(fixture).querySelectorAll('a.section-link')).map(link =>
        link.getAttribute('aria-label'),
      );
      const expected = fixture.componentInstance.store
        .sections()
        .map(section => `Ver la unidad ${section.name} en Cursos`);

      expect(labels).toEqual(expected);
    });

    it('exposes no section create, edit, move or remove action on the page', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;

      for (const action of ['addSection', 'editSection', 'moveSection', 'removeSection']) {
        expect(action in component).toBe(false);
      }
    });

    it('shows a roadmap without sections as empty and points to Courses', async () => {
      const fixture = await create(NEW_COURSE);
      buttonByText(root(fixture), 'Crear desde plantilla').click();
      fixture.detectChanges();

      expect(fixture.componentInstance.store.roadmap()).not.toBeNull();
      expect(text(fixture)).toContain('Sin unidades');
      expect(text(fixture)).toContain('Se crean y ordenan desde Cursos');
      expect(root(fixture).querySelector('.section-row')).toBeNull();
      expect(root(fixture).querySelector('input')).toBeNull();
      expect(text(fixture)).not.toContain('+ Unidad');
    });

    it('moves a node down from its row button', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const { card, section } = sectionWithNodes(fixture);
      const [first, second] = section.activities;

      card.querySelector<HTMLElement>('[aria-label="Bajar nodo"]')?.click();
      fixture.detectChanges();

      expect(nodeIds(fixture, section.id).slice(0, 2)).toEqual([second.id, first.id]);
    });

    it('disables moving the first node up and the last node down', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const { card } = sectionWithNodes(fixture);
      const up = card.querySelectorAll<HTMLButtonElement>('[aria-label="Subir nodo"]');
      const down = card.querySelectorAll<HTMLButtonElement>('[aria-label="Bajar nodo"]');

      expect(up[0].disabled).toBe(true);
      expect(up[up.length - 1].disabled).toBe(false);
      expect(down[0].disabled).toBe(false);
      expect(down[down.length - 1].disabled).toBe(true);
    });

    it('removes a node from its row button', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const { card, section } = sectionWithNodes(fixture);
      const removed = section.activities[0];

      buttonByText(card, '✕').click();
      fixture.detectChanges();

      expect(nodeIds(fixture, section.id)).not.toContain(removed.id);
      expect(nodeIds(fixture, section.id).length).toBe(section.activities.length - 1);
    });

    it('opens the new node dialog for the section whose button was clicked', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const { card, section } = sectionWithNodes(fixture);

      buttonByText(card, '+ Nodo').click();
      fixture.detectChanges();

      expect(fixture.componentInstance.editing()?.isNew).toBe(true);
      expect(fixture.componentInstance.editing()?.sectionId).toBe(section.id);
    });

    it('leaves the sections untouched after adding, moving and removing nodes', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;
      const { card, section } = sectionWithNodes(fixture);
      const sectionsSnapshot = (): unknown =>
        component.store
          .sections()
          .map(({ id, name, order, biome }) => ({ id, name, order, biome }));
      const before = sectionsSnapshot();

      card.querySelector<HTMLElement>('[aria-label="Bajar nodo"]')?.click();
      buttonByText(card, '✕').click();
      component.newNode(section.id);
      component.onSave({ title: 'Nodo nuevo', description: '', nodeType: 'theory' });
      fixture.detectChanges();

      expect(sectionsSnapshot()).toEqual(before);
      expect(sectionNames(fixture).length).toBe(component.counts().sections);
    });
  });

  describe('sync with Courses (HU-37, T-37.2)', () => {
    type Fixture = ComponentFixture<CourseBuilderPageComponent>;

    function button(fixture: Fixture, label: string): HTMLElement | undefined {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
      ).find(b => b.textContent?.includes(label));
    }

    function click(fixture: Fixture, label: string): void {
      const target = button(fixture, label);
      if (!target) throw new Error(`no "${label}" button to click`);
      target.click();
      fixture.detectChanges();
    }

    function failSyncWith(status: number): void {
      vi.spyOn(TestBed.inject(RoadmapDataPort), 'syncSections').mockReturnValue(
        throwError(() => Object.assign(new Error('sync failed'), { status })),
      );
    }

    it('shows the units Courses answers after syncing', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const current = fixture.componentInstance.store.roadmap();
      if (!current) throw new Error('The seed course has no roadmap');
      vi.spyOn(TestBed.inject(RoadmapDataPort), 'syncSections').mockReturnValue(
        of({ ...current, sections: [{ ...current.sections[0], name: 'Renombrada en Cursos' }] }),
      );

      click(fixture, 'Sincronizar con Materias');

      expect(text(fixture)).toContain('1. Renombrada en Cursos');
      expect(fixture.componentInstance.counts().sections).toBe(1);
      expect(text(fixture)).not.toContain('No se sincronizaron las unidades');
    });

    it('disables the button and says it is syncing while Courses answers', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const pending = new Subject<Roadmap>();
      vi.spyOn(TestBed.inject(RoadmapDataPort), 'syncSections').mockReturnValue(
        pending.asObservable(),
      );

      click(fixture, 'Sincronizar con Materias');

      const waiting = button(fixture, 'Sincronizando…');
      expect(waiting?.querySelector('button')?.disabled).toBe(true);
      expect(button(fixture, 'Sincronizar con Materias')).toBeUndefined();
    });

    it('shows the error with Courses down, keeps the units and syncs on the retry', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const port = TestBed.inject(RoadmapDataPort);
      const before = fixture.componentInstance.counts().sections;
      failSyncWith(503);

      click(fixture, 'Sincronizar con Materias');

      expect(text(fixture)).toContain('No se sincronizaron las unidades');
      expect(text(fixture)).toContain('Materias no responde');
      expect(fixture.componentInstance.counts().sections).toBe(before);

      vi.mocked(port.syncSections).mockRestore();
      click(fixture, 'Reintentar');

      expect(text(fixture)).not.toContain('No se sincronizaron las unidades');
      expect(button(fixture, 'Reintentar')).toBeUndefined();
    });

    it('explains an archived course without offering a retry', async () => {
      const fixture = await create(COURSE_SEED_ID);
      failSyncWith(409);

      click(fixture, 'Sincronizar con Materias');

      expect(text(fixture)).toContain('La materia está archivada');
      expect(button(fixture, 'Reintentar')).toBeUndefined();
    });

    it('offers the sync on a course without roadmap too', async () => {
      const fixture = await create(NEW_COURSE);

      expect(button(fixture, 'Sincronizar con Materias')).toBeDefined();
    });

    describe('units retired in Courses (T-37.3)', () => {
      const NOTICE = 'Unidades dadas de baja en Materias';

      /** Syncs to an answer of Courses that only keeps the first unit; returns the ones gone. */
      function syncRetiringAllButFirst(fixture: Fixture): Section[] {
        const current = fixture.componentInstance.store.roadmap();
        if (!current || current.sections.length < 2) {
          throw new Error('The seed course needs two units');
        }
        const [kept, ...gone] = current.sections;
        vi.spyOn(TestBed.inject(RoadmapDataPort), 'syncSections').mockReturnValue(
          of({ ...current, sections: [kept] }),
        );
        click(fixture, 'Sincronizar con Materias');
        return gone.filter(s => s.activities.length > 0);
      }

      function notice(fixture: Fixture): HTMLElement | null {
        return (fixture.nativeElement as HTMLElement).querySelector('.retired-units');
      }

      it('shows no notice before syncing', async () => {
        const fixture = await create(COURSE_SEED_ID);

        expect(notice(fixture)).toBeNull();
      });

      it('warns about every retired unit that had nodes, with how many', async () => {
        const fixture = await create(COURSE_SEED_ID);

        const gone = syncRetiringAllButFirst(fixture);

        expect(gone.length).toBeGreaterThan(0);
        expect(notice(fixture)?.textContent).toContain(NOTICE);
        const items = Array.from(notice(fixture)?.querySelectorAll('li') ?? []).map(li =>
          li.textContent?.replace(/\s+/g, ' ').trim(),
        );
        expect(items).toEqual(
          gone.map(s => {
            const count = s.activities.length;
            return `${s.name} — ${count === 1 ? '1 nodo' : `${count} nodos`}`;
          }),
        );
        expect(fixture.componentInstance.counts().sections).toBe(1);
      });

      it('shows no notice when the sync retires nothing', async () => {
        const fixture = await create(COURSE_SEED_ID);

        click(fixture, 'Sincronizar con Materias');

        expect(notice(fixture)).toBeNull();
      });

      it('closes the notice with «Entendido»', async () => {
        const fixture = await create(COURSE_SEED_ID);
        syncRetiringAllButFirst(fixture);

        click(fixture, 'Entendido');

        expect(notice(fixture)).toBeNull();
        expect(text(fixture)).not.toContain(NOTICE);
      });
    });
  });

  describe('material of a reading node (T-04.3)', () => {
    /** First unit of the seed course and its first reading node. */
    function reading(component: CourseBuilderPageComponent): { section: Section; nodeId: string } {
      const section = component.store.sections().find(s => s.activities.some(isTheory));
      const node = section?.activities.find(isTheory);
      if (!section || !node) throw new Error('The seed course has no reading node');
      return { section, nodeId: node.id };
    }

    function isTheory(activity: { type: string }): boolean {
      return activity.type === 'theory';
    }

    it('links the material chosen in the dialog and shows the title Courses gives it', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;
      const { section, nodeId } = reading(component);
      const material = component.store.materialChoicesOf(section.id).materials[0];
      const node = section.activities.find(a => a.id === nodeId);
      if (!node) throw new Error('Reading node not found');

      expect(text(fixture)).toContain('Material: Sin material');
      component.editNode(section.id, node);
      component.onSave({
        title: node.name,
        description: '',
        nodeType: 'theory',
        contentId: material.contentId,
      });
      fixture.detectChanges();

      const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === nodeId);
      expect(saved?.contentId).toBe(material.contentId);
      expect(text(fixture)).toContain(`Material: ${material.title}`);
    });

    it('preloads the linked material into the dialog and unlinks it on request', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;
      const { section, nodeId } = reading(component);
      const material = component.store.materialChoicesOf(section.id).materials[1];
      const edit = (contentId: string | null): void => {
        const node = component.store.sectionById(section.id)?.activities.find(a => a.id === nodeId);
        if (!node) throw new Error('Reading node not found');
        component.editNode(section.id, node);
        if (contentId === null) expect(component.editing()?.contentId).toBe(material.contentId);
        component.onSave({ title: node.name, description: '', nodeType: 'theory', contentId });
      };

      edit(material.contentId);
      edit(null);

      const saved = component.store.sectionById(section.id)?.activities.find(a => a.id === nodeId);
      expect(saved?.contentId).toBeUndefined();
    });

    it('flags a linked material Courses no longer lists', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;
      const { section } = reading(component);

      expect(component.materialLabel(section.id, 'mat-gone')).toBe('no disponible en Materias');
    });

    it('reads the materials once: editing a node does not ask Courses again', async () => {
      const fixture = await create(COURSE_SEED_ID);
      const component = fixture.componentInstance;
      const { section, nodeId } = reading(component);
      const node = section.activities.find(a => a.id === nodeId);
      if (!node) throw new Error('Reading node not found');
      const list = vi.spyOn(TestBed.inject(RoadmapDataPort), 'listSectionMaterials');

      component.editNode(section.id, node);
      component.onSave({ title: 'Otro nombre', description: '', nodeType: 'theory' });
      fixture.detectChanges();

      expect(list).not.toHaveBeenCalled();
    });
  });
});
