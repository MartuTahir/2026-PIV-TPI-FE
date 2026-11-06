import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { Roadmap, Section } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { provideRoadmapEditorTesting } from '../roadmap-editor.testing';
import { RoadmapCourseStatusComponent } from './roadmap-course-status.component';

const NEW_COURSE = '22222222-2222-2222-2222-222222222222';

describe('RoadmapCourseStatusComponent (opens and syncs the roadmap of a page)', () => {
  let fixture: ComponentFixture<RoadmapCourseStatusComponent>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideRoadmapEditorTesting()],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  function port(): RoadmapDataPort {
    return TestBed.inject(RoadmapDataPort);
  }

  function store(): RoadmapStore {
    return TestBed.inject(RoadmapStore);
  }

  /** Opens the roadmap of a course; spies on the port must be in place before calling it. */
  function open(courseId: string): void {
    fixture = TestBed.createComponent(RoadmapCourseStatusComponent);
    fixture.componentRef.setInput('courseCohortId', courseId);
    fixture.detectChanges();
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return root().textContent ?? '';
  }

  function button(label: string): HTMLElement | undefined {
    return Array.from(root().querySelectorAll<HTMLElement>('generic-button')).find(b =>
      b.textContent?.includes(label),
    );
  }

  function click(label: string): void {
    const target = button(label);
    if (!target) throw new Error(`no "${label}" button to click`);
    target.click();
    fixture.detectChanges();
  }

  function failSyncWith(status: number): void {
    vi.spyOn(port(), 'syncSections').mockReturnValue(
      throwError(() => Object.assign(new Error('sync failed'), { status })),
    );
  }

  /** Seed roadmap as the port has it, read before the page opens it. */
  function seedRoadmap(): Roadmap {
    let roadmap: Roadmap | undefined;
    port()
      .getRoadmap(COURSE_SEED_ID)
      .subscribe(r => (roadmap = r));
    if (!roadmap || roadmap.sections.length < 2) throw new Error('The seed course needs two units');
    return roadmap;
  }

  it('opens the roadmap of the cohort', () => {
    open(COURSE_SEED_ID);

    expect(store().courseCohortId()).toBe(COURSE_SEED_ID);
    expect(store().sections().length).toBeGreaterThan(0);
  });

  it('opens the new cohort when the page changes to another one', () => {
    open(COURSE_SEED_ID);

    fixture.componentRef.setInput('courseCohortId', NEW_COURSE);
    fixture.detectChanges();

    expect(store().courseCohortId()).toBe(NEW_COURSE);
  });

  describe('sync with Courses on entering (HU-37, T-37.2)', () => {
    it('has no sync button: it syncs once, after reading the roadmap, without a toast', () => {
      const calls: string[] = [];
      const read = port().getRoadmap.bind(port());
      vi.spyOn(port(), 'getRoadmap').mockImplementation((id: string): Observable<Roadmap> => {
        calls.push('read');
        return read(id);
      });
      const sync = vi.spyOn(port(), 'syncSections').mockImplementation(id => {
        calls.push('sync');
        return read(id);
      });
      const ok = vi.spyOn(TestBed.inject(SaveFeedbackService), 'ok');

      open(COURSE_SEED_ID);

      expect(button('Sincronizar')).toBeUndefined();
      expect(sync).toHaveBeenCalledTimes(1);
      expect(sync).toHaveBeenCalledWith(COURSE_SEED_ID);
      expect(calls).toEqual(['read', 'sync']);
      expect(ok).not.toHaveBeenCalled();
    });

    it('shows the units Courses answers', () => {
      const seed = seedRoadmap();
      vi.spyOn(port(), 'syncSections').mockReturnValue(
        of({ ...seed, sections: [{ ...seed.sections[0], name: 'Renombrada en Cursos' }] }),
      );

      open(COURSE_SEED_ID);

      expect(
        store()
          .sections()
          .map(s => s.name),
      ).toEqual(['Renombrada en Cursos']);
      expect(text()).not.toContain('No se actualizaron las unidades');
    });

    it('does not sync again when the roadmap changes while editing', () => {
      const sync = vi.spyOn(port(), 'syncSections');
      open(COURSE_SEED_ID);
      const section = store().sections()[0];

      store().moveActivity(section.id, section.activities[0].id, 'down');
      fixture.detectChanges();

      expect(sync).toHaveBeenCalledTimes(1);
    });

    it('shows nothing while Courses answers', () => {
      vi.spyOn(port(), 'syncSections').mockReturnValue(new Subject<Roadmap>().asObservable());

      open(COURSE_SEED_ID);

      expect(root().textContent?.trim()).toBe('');
    });

    it('shows the error with Courses down, keeps the units and syncs on the retry', () => {
      const before = seedRoadmap().sections.length;
      failSyncWith(503);

      open(COURSE_SEED_ID);

      expect(text()).toContain('No se actualizaron las unidades desde Materias');
      expect(text()).toContain('Los contenidos del curso no responden');
      expect(text()).not.toMatch(/backend/i);
      expect(store().sections().length).toBe(before);

      vi.mocked(port().syncSections).mockRestore();
      click('Reintentar');

      expect(text()).not.toContain('No se actualizaron las unidades');
      expect(button('Reintentar')).toBeUndefined();
    });

    it('explains an archived course without offering a retry', () => {
      failSyncWith(409);

      open(COURSE_SEED_ID);

      expect(text()).toContain('El curso está archivado');
      expect(button('Reintentar')).toBeUndefined();
    });

    it('says nothing when there was nothing to sync (404)', () => {
      failSyncWith(404);

      open(COURSE_SEED_ID);

      expect(root().querySelector('.sync-error')).toBeNull();
    });

    it('syncs a course without roadmap too, and shows the one Courses builds', () => {
      const seed = seedRoadmap();
      const sync = vi
        .spyOn(port(), 'syncSections')
        .mockReturnValue(of({ ...seed, courseCohortId: NEW_COURSE }));

      open(NEW_COURSE);

      expect(sync).toHaveBeenCalledWith(NEW_COURSE);
      expect(store().roadmap()?.courseCohortId).toBe(NEW_COURSE);
      expect(store().roadmapMissing()).toBe(false);
    });
  });

  describe('sections with a title too short for a unit', () => {
    function failWithShortTitles(
      sections: { sectionId: string; title: string; position: number }[],
    ): void {
      vi.spyOn(port(), 'syncSections').mockReturnValue(
        throwError(() =>
          Object.assign(new Error('sync failed'), {
            status: 400,
            code: 'ROADMAP_COURSES_SECTION_TITLE_TOO_SHORT',
            params: { min: '3', count: sections.length, sections },
          }),
        ),
      );
    }

    function openWithRename(courseId: string): void {
      fixture = TestBed.createComponent(RoadmapCourseStatusComponent);
      fixture.componentRef.setInput('courseCohortId', courseId);
      fixture.componentRef.setInput('renameAvailable', true);
      fixture.detectChanges();
    }

    function items(): string[] {
      return Array.from(root().querySelectorAll('.short-title-name')).map(
        item => item.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      );
    }

    it('names the section to rename instead of sending the teacher to support', () => {
      failWithShortTitles([{ sectionId: 's-1', title: 'a', position: 1 }]);

      openWithRename(COURSE_SEED_ID);

      expect(text()).toContain('No se actualizaron las unidades desde Materias');
      expect(text()).toContain('La sección «a» (posición 1)');
      expect(text()).not.toContain('soporte');
      expect(text()).toContain('Secciones a renombrar');
      expect(items()).toEqual(['«a» · posición 1']);
      expect(button('Reintentar')).toBeUndefined();
    });

    it('lists every section, each with its own «Renombrar»', () => {
      failWithShortTitles([
        { sectionId: 's-1', title: 'a', position: 1 },
        { sectionId: 's-2', title: 'bb', position: 3 },
      ]);

      openWithRename(COURSE_SEED_ID);

      expect(text()).toContain('2 secciones');
      expect(items()).toEqual(['«a» · posición 1', '«bb» · posición 3']);
      const renames = Array.from(root().querySelectorAll('.short-title generic-button'));
      expect(renames).toHaveLength(2);
      expect(renames[1].getAttribute('aria-label')).toBe('Renombrar la sección «bb»');
    });

    it('emits the Courses section to rename', () => {
      failWithShortTitles([
        { sectionId: 's-1', title: 'a', position: 1 },
        { sectionId: 's-2', title: 'bb', position: 3 },
      ]);
      openWithRename(COURSE_SEED_ID);
      const renamed: string[] = [];
      fixture.componentInstance.renameSection.subscribe(id => renamed.push(id));

      const second = root().querySelectorAll<HTMLElement>('.short-title generic-button')[1];
      second.click();

      expect(renamed).toEqual(['s-2']);
    });

    it('lists the sections without a button when the page cannot rename them', () => {
      failWithShortTitles([{ sectionId: 's-1', title: 'a', position: 1 }]);

      open(COURSE_SEED_ID);

      expect(items()).toEqual(['«a» · posición 1']);
      expect(button('Renombrar')).toBeUndefined();
    });

    it('clears the list once a later sync goes through', () => {
      failWithShortTitles([{ sectionId: 's-1', title: 'a', position: 1 }]);
      openWithRename(COURSE_SEED_ID);

      vi.mocked(port().syncSections).mockRestore();
      store().syncSections({ quiet: true });
      fixture.detectChanges();

      expect(root().querySelector('.short-titles')).toBeNull();
      expect(text()).not.toContain('No se actualizaron las unidades');
    });
  });

  describe('units retired in Courses (T-37.3)', () => {
    const NOTICE = 'Unidades dadas de baja en Materias';

    /** Makes the sync on entering answer only the first unit; returns the retired ones. */
    function syncKeepsOnlyFirst(): Section[] {
      const seed = seedRoadmap();
      const [kept, ...gone] = seed.sections;
      vi.spyOn(port(), 'syncSections').mockReturnValue(of({ ...seed, sections: [kept] }));
      return gone.filter(s => s.activities.length > 0);
    }

    function notice(): HTMLElement | null {
      return root().querySelector('.retired-units');
    }

    it('shows no notice when the sync retires nothing', () => {
      open(COURSE_SEED_ID);

      expect(notice()).toBeNull();
    });

    it('warns about every retired unit that had nodes, with how many', () => {
      const gone = syncKeepsOnlyFirst();

      open(COURSE_SEED_ID);

      expect(gone.length).toBeGreaterThan(0);
      expect(notice()?.textContent).toContain(NOTICE);
      const items = Array.from(notice()?.querySelectorAll('li') ?? []).map(li =>
        li.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(items).toEqual(
        gone.map(s => {
          const count = s.activities.length;
          return `${s.name} — ${count === 1 ? '1 nodo' : `${count} nodos`}`;
        }),
      );
      expect(store().sections().length).toBe(1);
    });

    it('closes the notice with «Entendido»', () => {
      syncKeepsOnlyFirst();
      open(COURSE_SEED_ID);

      click('Entendido');

      expect(notice()).toBeNull();
      expect(text()).not.toContain(NOTICE);
    });
  });

  describe('a roadmap that cannot be read (its read is quiet)', () => {
    const FAILED = 'No pudimos leer el roadmap de la materia';

    function failReadWith(status: number): void {
      vi.spyOn(port(), 'getRoadmap').mockReturnValue(
        throwError(() => Object.assign(new Error('read failed'), { status })),
      );
    }

    it('says so once, with a retry that reads it again', () => {
      failReadWith(500);

      open(COURSE_SEED_ID);

      expect(text()).toContain(FAILED);
      vi.mocked(port().getRoadmap).mockRestore();
      click('Reintentar');

      expect(text()).not.toContain(FAILED);
      expect(store().roadmapStatus()).toBe('ready');
    });

    it('leaves it to a page that shows it in place (the course editor tabs)', () => {
      failReadWith(500);

      fixture = TestBed.createComponent(RoadmapCourseStatusComponent);
      fixture.componentRef.setInput('courseCohortId', COURSE_SEED_ID);
      fixture.componentRef.setInput('reportLoadError', false);
      fixture.detectChanges();

      expect(store().roadmapStatus()).toBe('error');
      expect(text()).not.toContain(FAILED);
    });

    it('says nothing for a course without roadmap yet (404): the sync builds it', () => {
      failReadWith(404);

      open(NEW_COURSE);

      expect(store().roadmapStatus()).not.toBe('error');
      expect(text()).not.toContain(FAILED);
    });
  });

  it('reads the Courses materials once: changing the nodes does not ask again (T-04.3)', () => {
    open(COURSE_SEED_ID);
    const list = vi.spyOn(port(), 'listSectionMaterials');
    const section = store().sections()[0];

    store().moveActivity(section.id, section.activities[0].id, 'down');
    fixture.detectChanges();

    expect(store().materialChoicesOf(section.id).status).not.toBe('loading');
    expect(list).not.toHaveBeenCalled();
  });
});
