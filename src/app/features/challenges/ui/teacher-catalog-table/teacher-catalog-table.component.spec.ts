import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { GenericMenuItem } from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { TeacherCatalogTableComponent } from './teacher-catalog-table.component';

const draft: Challenge = {
  id: 'draft-1',
  authorId: 'teacher-1',
  title: 'Ordenamiento',
  description: 'Ordenar un arreglo.',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: true,
  currentVersion: 2,
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 3,
  approvalThreshold: 70,
  createdAt: '2026-10-01T00:00:00',
};

describe('TeacherCatalogTableComponent', () => {
  let fixture: ComponentFixture<TeacherCatalogTableComponent>;
  let component: TeacherCatalogTableComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherCatalogTableComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TeacherCatalogTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challenges', [draft]);
    fixture.componentRef.setInput('currentUserId', 'teacher-1');
    fixture.componentRef.setInput('canViewHistory', true);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  it('renders table columns and data accurately', () => {
    const text = element.textContent;
    for (const label of [
      'Ordenamiento',
      'Práctico',
      'Medio',
      'Obligatorio',
      'Borrador',
      '70 / 100',
      '—',
      'Predeterminado',
    ]) {
      expect(text).toContain(label);
    }
    expect(element.querySelector('generic-table')).not.toBeNull();
    expect(element.querySelector('.pips')?.getAttribute('data-level')).toBe('MEDIUM');
  });

  it('describes configured XP as a maximum reward', () => {
    const challenge = {
      ...draft,
      settings: {
        ...CHALLENGE_SETTINGS_DEFAULTS,
        xp: 150,
        xpSemantics: 'MAX_PROPORTIONAL' as const,
      },
    };
    expect(component.rewardFacts(challenge).xp).toBe('hasta 150 XP');
  });

  it('describes flat XP as an amount and treats missing semantics as flat', () => {
    const flat = {
      ...draft,
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS, xp: 150, xpSemantics: 'FLAT' as const },
    };
    expect(component.rewardFacts(flat).xp).toBe('150 XP');

    const unspecified = { ...draft, settings: { ...CHALLENGE_SETTINGS_DEFAULTS, xp: 150 } };
    expect(component.rewardFacts(unspecified).xp).toBe('150 XP');
  });

  it('emits selectChallenge when the challenge title is clicked', () => {
    let selected: Challenge | null = null;
    component.selectChallenge.subscribe(item => {
      selected = item;
    });

    const toggle = element.querySelector<HTMLButtonElement>('.title-toggle')!;
    toggle.click();

    expect(selected as Challenge | null).toEqual(draft);
  });

  it('marks the open challenge row as current through the table selectedRowKey', async () => {
    expect(element.querySelector('tr[aria-current="true"]')).toBeNull();

    fixture.componentRef.setInput('selectedChallengeId', draft.id);
    await fixture.whenStable();

    const current = element.querySelector('tr[aria-current="true"]');
    expect(current?.querySelector('.title-toggle')?.textContent).toContain(draft.title);
  });

  it('exposes the panel relationship from the row trigger', async () => {
    const toggle = element.querySelector<HTMLButtonElement>('.title-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('challenge-side-panel');

    fixture.componentRef.setInput('selectedChallengeId', draft.id);
    await fixture.whenStable();

    expect(element.querySelector('.title-toggle')?.getAttribute('aria-expanded')).toBe('true');
  });

  describe('cards view', () => {
    beforeEach(async () => {
      fixture.componentRef.setInput('viewMode', 'cards');
      await fixture.whenStable();
    });

    it('renders the same challenges as cards without the table', () => {
      expect(element.querySelector('generic-table')).toBeNull();
      const cards = element.querySelector('.cards');
      expect(cards?.getAttribute('aria-label')).toContain('Catálogo');
      expect(element.textContent).toContain('Ordenamiento');
      expect(element.textContent).toContain('Borrador');
      expect(element.textContent).toContain('Obligatorio');
      expect(element.textContent).toContain('70 / 100');
      expect(element.querySelector('h3 .title-toggle')).not.toBeNull();
    });

    it('sets the stagger index on each card', () => {
      const items = Array.from(element.querySelectorAll<HTMLElement>('.cards > li'));
      expect(items.length).toBeGreaterThan(0);
      items.forEach((item, index) => {
        expect(item.style.getPropertyValue('--i')).toBe(String(index));
      });
    });

    it('emits selectChallenge from the card title and marks the open card', async () => {
      let selected: Challenge | null = null;
      component.selectChallenge.subscribe(item => {
        selected = item;
      });

      element.querySelector<HTMLButtonElement>('.cards .title-toggle')!.click();
      expect(selected as Challenge | null).toEqual(draft);

      fixture.componentRef.setInput('selectedChallengeId', draft.id);
      await fixture.whenStable();

      expect(element.querySelector('.is-selected-card')).not.toBeNull();
      expect(element.querySelector('.cards .title-toggle')?.getAttribute('aria-expanded')).toBe(
        'true',
      );
    });

    it('offers the same authoring actions as the table', () => {
      const items = component.rowActionsFor(draft);
      expect(items.map(i => i.id)).toContain('publish');

      let publishFired = false;
      component.publish.subscribe(() => {
        publishFired = true;
      });
      component.onActionSelect(draft, 'publish');
      expect(publishFired).toBe(true);
      expect(element.querySelector('.cards generic-dropdown')).not.toBeNull();
    });
  });

  it('exposes kebab menu actions and emits authoring events', async () => {
    const kebab = element.querySelector<HTMLButtonElement>('generic-dropdown button');
    expect(kebab).not.toBeNull();
    kebab!.click();
    await fixture.whenStable();

    const items = component.rowActionsFor(draft);
    expect(items.map(i => i.id)).toEqual([
      'preview',
      'studentAttempts',
      'content',
      'publish',
      'history',
      'remove',
    ]);

    let publishFired = false;
    component.publish.subscribe(() => {
      publishFired = true;
    });
    component.onActionSelect(draft, 'publish');
    expect(publishFired).toBe(true);

    let attemptsFired = false;
    component.viewStudentAttempts.subscribe(() => {
      attemptsFired = true;
    });
    component.onActionSelect(draft, 'studentAttempts');
    expect(attemptsFired).toBe(true);

    let historyFired = false;
    component.openHistory.subscribe(() => {
      historyFired = true;
    });
    component.onActionSelect(draft, 'history');
    expect(historyFired).toBe(true);
  });

  it('disables the publish action and shows progress for its pending challenge', async () => {
    fixture.componentRef.setInput('publishingChallengeId', draft.id);
    await fixture.whenStable();

    const action = component.rowActionsFor(draft).find(item => item.id === 'publish');
    expect(action?.disabled).toBe(true);
    expect(action?.label).toBe('Publicando...');
  });

  it('uses the score scale and configured rewards', async () => {
    fixture.componentRef.setInput('challenges', [
      {
        ...draft,
        approvalThreshold: 7,
        dueDate: '2026-10-20T21:30:00Z',
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 10, coins: 0, xp: 0 },
      },
    ]);
    await fixture.whenStable();

    expect(element.textContent).toContain('7 / 10');
    expect(element.textContent).toContain('0 XP');
    expect(element.querySelector('time[datetime="2026-10-20T21:30:00Z"]')?.textContent).toContain(
      '20/10/2026 18:30',
    );
  });

  it('restricts authoring actions for non-authors unless admin', async () => {
    fixture.componentRef.setInput('currentUserId', 'other-teacher');
    await fixture.whenStable();

    const nonAuthorActions = component.rowActionsFor(draft);
    expect(nonAuthorActions.map(i => i.id)).toEqual(['preview', 'studentAttempts', 'history']);
    expect(component.canEdit(draft)).toBe(false);

    fixture.componentRef.setInput('isAdmin', true);
    await fixture.whenStable();

    expect(component.canEdit(draft)).toBe(true);
    expect(component.rowActionsFor(draft).some(i => i.id === 'content')).toBe(true);
  });

  it('omits history action from row actions when canViewHistory is false', async () => {
    fixture.componentRef.setInput('canViewHistory', false);
    await fixture.whenStable();

    const actions = component.rowActionsFor(draft);
    expect(actions.some(a => a.id === 'history')).toBe(false);
  });

  describe('visible edit action', () => {
    it('offers a row Edit button, outside the menu, that asks the page to edit', () => {
      const button = element.querySelector<HTMLButtonElement>('.table-actions generic-button')!;
      expect(button.textContent).toContain('Editar');

      let edited: Challenge | null = null;
      component.edit.subscribe(item => (edited = item));
      button.click();

      expect(edited as Challenge | null).toEqual(draft);
      expect(component.rowActionsFor(draft).some(a => a.id === 'edit')).toBe(false);
    });

    it('offers the same Edit button in the cards view', async () => {
      fixture.componentRef.setInput('viewMode', 'cards');
      await fixture.whenStable();

      const button = element.querySelector<HTMLButtonElement>(
        '.cards .table-actions generic-button',
      )!;
      expect(button.textContent).toContain('Editar');
    });

    it('hides the Edit button for an archived challenge and for a non-author', async () => {
      fixture.componentRef.setInput('challenges', [{ ...draft, status: 'ARCHIVED' }]);
      await fixture.whenStable();
      expect(element.querySelector('.table-actions generic-button')).toBeNull();

      fixture.componentRef.setInput('challenges', [draft]);
      fixture.componentRef.setInput('currentUserId', 'other-teacher');
      await fixture.whenStable();
      expect(element.querySelector('.table-actions generic-button')).toBeNull();
    });
  });

  it('names each row menu with its challenge title', () => {
    const kebab = element.querySelector<HTMLButtonElement>('generic-dropdown button');
    expect(kebab?.getAttribute('aria-label')).toBe('Acciones de Ordenamiento');
  });

  describe('a row whose status request is running', () => {
    it('disables the whole row: title, menu and every action', async () => {
      fixture.componentRef.setInput('archivingChallengeId', draft.id);
      await fixture.whenStable();

      expect(element.querySelector<HTMLButtonElement>('.title-toggle')?.disabled).toBe(true);
      // The kit's trigger is disabled through aria-disabled; its menu items get the real disabled.
      expect(element.querySelector('generic-dropdown button')?.getAttribute('aria-disabled')).toBe(
        'true',
      );
      const actions = component.rowActionsFor(draft);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions.every(action => action.disabled)).toBe(true);
    });

    it('holds the row the same way while its publish request runs', async () => {
      fixture.componentRef.setInput('publishingChallengeId', draft.id);
      await fixture.whenStable();

      expect(element.querySelector<HTMLButtonElement>('.title-toggle')?.disabled).toBe(true);
      expect(element.querySelector('generic-dropdown button')?.getAttribute('aria-disabled')).toBe(
        'true',
      );
      // Its publish item keeps the visible-but-disabled contract of the menu.
      const publish = component.rowActionsFor(draft).find(action => action.id === 'publish');
      expect(publish?.disabled).toBe(true);
    });

    it('leaves the other rows of the catalog alone', async () => {
      const other: Challenge = { ...draft, id: 'draft-2', title: 'Otro' };
      fixture.componentRef.setInput('challenges', [draft, other]);
      fixture.componentRef.setInput('archivingChallengeId', draft.id);
      await fixture.whenStable();

      const titles = element.querySelectorAll<HTMLButtonElement>('.title-toggle');
      expect(titles[0]?.disabled).toBe(true);
      expect(titles[1]?.disabled).toBe(false);
      expect(component.rowActionsFor(other).some(action => action.disabled)).toBe(false);
    });

    it('applies the same disable in the cards view', async () => {
      fixture.componentRef.setInput('viewMode', 'cards');
      fixture.componentRef.setInput('archivingChallengeId', draft.id);
      await fixture.whenStable();

      expect(element.querySelector<HTMLButtonElement>('.cards .title-toggle')?.disabled).toBe(true);
      expect(
        element.querySelector('.cards generic-dropdown button')?.getAttribute('aria-disabled'),
      ).toBe('true');
    });
  });

  describe('pool badge', () => {
    it('names the variants of a pool without counting the base', async () => {
      fixture.componentRef.setInput('variantCounts', new Map([[draft.id, 3]]));
      await fixture.whenStable();

      expect(element.querySelector('.pool-badge')?.textContent).toContain('2 variantes');
    });

    it('shows no badge for a challenge without variants or missing from the list', async () => {
      fixture.componentRef.setInput('variantCounts', new Map([[draft.id, 1]]));
      await fixture.whenStable();
      expect(element.querySelector('.pool-badge')).toBeNull();

      fixture.componentRef.setInput('variantCounts', new Map());
      await fixture.whenStable();
      expect(element.querySelector('.pool-badge')).toBeNull();
    });

    it('shows the badge in the cards view as well', async () => {
      fixture.componentRef.setInput('variantCounts', new Map([[draft.id, 2]]));
      fixture.componentRef.setInput('viewMode', 'cards');
      await fixture.whenStable();

      expect(element.querySelector('.pool-badge')?.textContent).toContain('1 variante');
    });
  });

  describe('attempt tracking action', () => {
    const published: Challenge = { ...draft, id: 'published-1', status: 'PUBLISHED' };

    it('offers tracking on a published challenge when the viewer can track', async () => {
      fixture.componentRef.setInput('canViewTracking', true);
      await fixture.whenStable();

      const actions = component.rowActionsFor(published);
      expect(actions.some(a => a.id === 'tracking')).toBe(true);
      // A single attempts entry: tracking replaces the plain attempts page here.
      expect(actions.filter(a => a.id === 'tracking' || a.id === 'studentAttempts').length).toBe(1);

      let tracked: Challenge | null = null;
      component.tracking.subscribe(item => {
        tracked = item;
      });
      component.onActionSelect(published, 'tracking');
      expect(tracked as Challenge | null).toEqual(published);
    });

    it('omits tracking on a draft, where no attempt can exist yet', async () => {
      fixture.componentRef.setInput('canViewTracking', true);
      await fixture.whenStable();

      const actions = component.rowActionsFor(draft);
      expect(actions.some(a => a.id === 'tracking')).toBe(false);
      expect(actions.some(a => a.id === 'studentAttempts')).toBe(true);
    });

    it('omits tracking when the viewer has no own cohorts', async () => {
      fixture.componentRef.setInput('canViewTracking', false);
      await fixture.whenStable();

      const actions = component.rowActionsFor(published);
      expect(actions.some(a => a.id === 'tracking')).toBe(false);
      expect(actions.some(a => a.id === 'studentAttempts')).toBe(true);
    });
  });

  describe('marketplace sharing', () => {
    const theoretical: Challenge = { ...draft, id: 'theory-1', type: 'THEORETICAL' };

    it('offers to share a theoretical challenge that is not shared', async () => {
      fixture.componentRef.setInput('challenges', [theoretical]);
      await fixture.whenStable();

      const items = component.rowActionsFor(theoretical);
      expect(items.some(i => i.id === 'share')).toBe(true);
      expect(items.some(i => i.id === 'unshare')).toBe(false);

      let sharedItem: Challenge | null = null;
      component.share.subscribe(item => {
        sharedItem = item;
      });
      component.onActionSelect(theoretical, 'share');
      expect(sharedItem as Challenge | null).toEqual(theoretical);
    });

    it('offers to withdraw a shared challenge', async () => {
      const shared: Challenge = {
        ...theoretical,
        sharingId: 'sharing-1',
        sharedAt: '2026-10-11T15:00:00Z',
      };
      fixture.componentRef.setInput('challenges', [shared]);
      await fixture.whenStable();

      const items = component.rowActionsFor(shared);
      expect(items.some(i => i.id === 'unshare')).toBe(true);
      expect(items.some(i => i.id === 'share')).toBe(false);

      let unsharedItem: Challenge | null = null;
      component.unshare.subscribe(item => {
        unsharedItem = item;
      });
      component.onActionSelect(shared, 'unshare');
      expect(unsharedItem as Challenge | null).toEqual(shared);
    });

    it('does not offer sharing for practical or archived challenges', async () => {
      fixture.componentRef.setInput('challenges', [draft]);
      await fixture.whenStable();

      const practicalItems = component.rowActionsFor(draft);
      expect(practicalItems.some(i => i.id === 'share' || i.id === 'unshare')).toBe(false);

      const archived: Challenge = { ...theoretical, status: 'ARCHIVED' };
      fixture.componentRef.setInput('challenges', [archived]);
      await fixture.whenStable();

      const archivedItems = component.rowActionsFor(archived);
      expect(archivedItems.some(i => i.id === 'share' || i.id === 'unshare')).toBe(false);
    });

    it('disables sharing action while request is in flight', async () => {
      fixture.componentRef.setInput('challenges', [theoretical]);
      fixture.componentRef.setInput('sharingBusyId', theoretical.id);
      await fixture.whenStable();

      const items = component.rowActionsFor(theoretical);
      const shareItem = items.find(i => i.id === 'share');
      expect(shareItem?.disabled).toBe(true);
    });
  });

  describe('edit questions action', () => {
    const theoretical: Challenge = { ...draft, id: 'theory-1', type: 'THEORETICAL' };
    const action = (item: Challenge): GenericMenuItem | undefined =>
      component.rowActionsFor(item).find(entry => entry.id === 'editQuestions');

    it('offers it enabled on a theoretical draft the viewer manages, and asks the page to open it', () => {
      expect(action(theoretical)?.disabled).toBeFalsy();

      let asked: Challenge | null = null;
      component.editQuestions.subscribe(item => {
        asked = item;
      });
      component.onActionSelect(theoretical, 'editQuestions');
      expect(asked as Challenge | null).toEqual(theoretical);
    });

    it('offers it enabled on a published challenge too: its attempts keep their version', () => {
      const published: Challenge = { ...theoretical, status: 'PUBLISHED' };

      expect(action(published)).toBeDefined();
      expect(action(published)?.disabled).toBeFalsy();
    });

    it('does not offer it for a practical challenge, which has no quiz', () => {
      expect(action(draft)).toBeUndefined();
    });

    it('does not offer it for an archived challenge nor to someone who cannot manage it', async () => {
      expect(action({ ...theoretical, status: 'ARCHIVED' })).toBeUndefined();

      fixture.componentRef.setInput('currentUserId', 'someone-else');
      await fixture.whenStable();
      expect(action(theoretical)).toBeUndefined();
    });
  });
});
