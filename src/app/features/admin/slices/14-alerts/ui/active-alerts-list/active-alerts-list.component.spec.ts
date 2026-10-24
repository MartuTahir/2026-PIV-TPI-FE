import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { I18nPort } from '../../../../../../core/i18n';
import { provideEnglishI18n, provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { Alert } from '../../data-access/alerts.models';
import {
  ALERTS_VIEW_KEY,
  ActiveAlertsListComponent,
  CARDS_PAGE_SIZE,
  PLATFORM_ONLY,
} from './active-alerts-list.component';

describe('ActiveAlertsListComponent', () => {
  let component: ActiveAlertsListComponent;
  let fixture: ComponentFixture<ActiveAlertsListComponent>;

  const mockAlerts: Alert[] = [
    {
      id: 'al-1',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-2W2',
      currentValue: 55,
      status: 'ACTIVE',
      triggeredAt: '2026-10-07T12:00:00Z',
      resolvedAt: null,
      details: 'La tasa de reprobación superó el límite fijado.',
    },
    {
      id: 'al-2',
      thresholdId: 'th-2',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      currentValue: 20,
      status: 'RESOLVED',
      triggeredAt: '2026-10-05T10:00:00Z',
      resolvedAt: '2026-10-06T15:00:00Z',
      details: null,
    },
  ];

  /** `count` active alerts of the course, with ids `al-0`, `al-1`… */
  function manyAlerts(count: number): Alert[] {
    return Array.from({ length: count }, (_, index) => ({
      ...mockAlerts[0],
      id: `al-${index}`,
    }));
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function render(alerts: Alert[]): void {
    fixture.componentRef.setInput('alerts', alerts);
    fixture.componentRef.setInput('courseNames', new Map([['CURS-2W2', 'Programación IV']]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.removeItem(ALERTS_VIEW_KEY);
    await TestBed.configureTestingModule({
      imports: [ActiveAlertsListComponent],
      providers: [
        provideSpanishI18n(),
        provideSystemSettingsTesting(),
        {
          provide: AdminCourseCatalogService,
          useValue: { entries: signal([]), ensureLoaded: vi.fn() },
        },
        // The page that holds the list provides this lookup, which names the courses the picker offers.
        {
          provide: CourseLookupService,
          useValue: {
            names: signal(new Map([['CURS-2W2', 'Programación IV']])),
            request: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveAlertsListComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.removeItem(ALERTS_VIEW_KEY);
  });

  it('renders empty state when there are no alerts', () => {
    fixture.componentRef.setInput('alerts', []);
    fixture.detectChanges();

    const empty = root().querySelector('generic-empty-state');
    expect(empty).toBeTruthy();
    expect(empty?.textContent).toContain('No hay alertas registradas');
  });

  it('renders alert cards when alerts are provided', () => {
    render(mockAlerts);

    expect(root().querySelectorAll('.alert-card').length).toBe(2);
    // Each card has its own heading, so a screen reader can jump between them.
    expect(root().querySelectorAll('.alert-card h3').length).toBe(2);
  });

  it('template_activeAlert_offersNoManualResolution', () => {
    // GIVEN / WHEN
    render([mockAlerts[0]]);

    // THEN: the project audit dropped "Resuelto"; the backend closes alerts on its own
    expect(root().textContent).not.toContain('Marcar como resuelta');
    expect(root().querySelector('.alert-footer generic-button[variant="success"]')).toBeNull();
  });

  it('renders technical backend breach details as user-friendly Spanish text', () => {
    const backendAlert: Alert = {
      id: 'al-backend',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      currentValue: 55,
      status: 'ACTIVE',
      triggeredAt: '2026-10-13T12:00:00Z',
      resolvedAt: null,
      details:
        'Indicator FAILURE_RATE breached threshold: current value=55 (boundaries: min=null, max=50)',
    };

    render([backendAlert]);

    const detailsEl = root().querySelector('.alert-details');
    expect(detailsEl?.textContent).toContain(
      'El valor registrado (55 %) superó el límite máximo tolerado de 50 %.',
    );
    expect(detailsEl?.textContent).not.toContain('breached threshold');
    expect(detailsEl?.textContent).not.toContain('boundaries');
  });

  it('renders manually resolved alerts with friendly Spanish text', () => {
    const resolvedAlert: Alert = {
      id: 'al-res',
      thresholdId: 'th-1',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      currentValue: 25,
      status: 'RESOLVED',
      triggeredAt: '2026-10-10T12:00:00Z',
      resolvedAt: '2026-10-11T12:00:00Z',
      details: 'Alert resolved manually by administrator',
    };

    render([resolvedAlert]);

    expect(root().querySelector('.alert-details')?.textContent).toContain(
      'Alerta resuelta manualmente por el administrador.',
    );
  });

  it('statusBadge_activeAndInactive_areGreenAndRedWithTheirText', () => {
    // GIVEN / WHEN
    render(mockAlerts);

    // THEN: the colour always comes with its word
    const badges = root().querySelectorAll('generic-badge.alert-status-badge');
    expect(badges.length).toBe(2);
    expect(badges[0].textContent?.trim()).toBe('Activa');
    expect(component.statusTone(mockAlerts[0])).toBe('success');
    expect(badges[1].textContent?.trim()).toBe('Inactiva');
    expect(component.statusTone(mockAlerts[1])).toBe('danger');
  });

  it('badges_statusAndCourse_shareOneRowWithTheStatusFirst', () => {
    // GIVEN / WHEN
    render([mockAlerts[0]]);

    // THEN: both badges live in the same row, under the title
    const badges = Array.from(
      root().querySelectorAll('.alert-header > .alert-badges > generic-badge'),
      badge => badge.textContent?.trim(),
    );
    expect(badges).toEqual(['Activa', 'Programación IV']);
  });

  it('timestamps_triggeredAt_isHighlightedAndTheInactiveDateIsNot', () => {
    // GIVEN / WHEN
    render([mockAlerts[1]]);

    // THEN: only the moment it fired takes the strong style
    const triggered = root().querySelectorAll('.timestamps-row .timestamp-triggered');
    expect(triggered.length).toBe(1);
    expect(triggered[0].textContent).toContain('Disparada:');
    expect(triggered[0].textContent).not.toContain('Inactiva desde');
  });

  it('timestamps_inactiveAlert_saysSinceWhenItIsInactive', () => {
    // GIVEN / WHEN
    render([mockAlerts[1]]);

    // THEN: SYS-03 (dd/MM/yyyy HH:mm) in the SYS-02 zone: 15:00 UTC is 12:00 in Córdoba
    const stamps = root().querySelector('.timestamps-row')?.textContent ?? '';
    expect(stamps).toContain('Inactiva desde: 06/10/2026 12:00');
    expect(stamps).not.toContain('Resuelta');
  });

  it('shows the course by its name, never by its identifier', () => {
    render([mockAlerts[0]]);

    const card = root().querySelector('.alert-card');
    expect(card?.textContent).toContain('Programación IV');
    expect(card?.textContent).not.toContain('CURS-2W2');
  });

  it('says the course has no name, never shows its identifier, when it cannot be read', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.detectChanges();

    const card = root().querySelector('.alert-card');
    expect(card?.textContent).toContain('Curso sin nombre');
    expect(card?.textContent).not.toContain('CURS-2W2');
  });

  it('displays configured duration when present on alert', () => {
    render([{ ...mockAlerts[0], durationMinutes: 45 }]);

    expect(root().querySelector('.duration-row')?.textContent).toContain('45 min');
  });

  describe('search and status filter', () => {
    beforeEach(() => render(mockAlerts));

    it('filters alerts by indicator name or Spanish label', () => {
      component.searchName.set('reprobación');
      fixture.detectChanges();

      const cards = root().querySelectorAll('.alert-card');
      expect(cards.length).toBe(1);
      expect(cards[0].textContent).toContain('Tasa de reprobación');
    });

    it('search_courseName_findsTheAlertsOfThatCourse', () => {
      // WHEN
      component.searchName.set('programación iv');

      // THEN
      expect(component.filteredAlerts().map(alert => alert.id)).toEqual(['al-1']);
    });

    it('search_withoutAccents_stillFindsTheAlert', () => {
      // WHEN
      component.searchName.set('REPROBACION');

      // THEN
      expect(component.filteredAlerts().map(alert => alert.id)).toEqual(['al-1']);
    });

    it('search_friendlyDescription_isSearchedInsteadOfTheBackendText', () => {
      // GIVEN
      const backendAlert: Alert = {
        ...mockAlerts[0],
        id: 'al-3',
        details:
          'Indicator FAILURE_RATE breached threshold: current value=55 (boundaries: min=null, max=50)',
      };
      render([backendAlert]);

      // WHEN / THEN
      component.searchName.set('límite máximo');
      expect(component.filteredAlerts().length).toBe(1);
      component.searchName.set('breached');
      expect(component.filteredAlerts().length).toBe(0);
    });

    it('search_global_findsTheAlertsWithoutCourse', () => {
      component.searchName.set('global');

      expect(component.filteredAlerts().map(alert => alert.id)).toEqual(['al-2']);
    });

    it('statusFilter_inactive_showsOnlyInactiveAlerts', () => {
      // WHEN
      component.setStatusFilter('RESOLVED');
      fixture.detectChanges();

      // THEN
      expect(component.filteredAlerts().map(alert => alert.id)).toEqual(['al-2']);
      expect(root().querySelector('generic-segmented')).not.toBeNull();
    });

    it('statusFilter_unknownValue_showsEveryAlert', () => {
      component.setStatusFilter('SOMETHING');

      expect(component.filteredAlerts().length).toBe(2);
    });

    it('renders empty state when search filters match no alerts', () => {
      component.searchName.set('inexistente');
      fixture.detectChanges();

      const empty = root().querySelector('generic-empty-state');
      expect(empty?.textContent).toContain('Sin resultados');
      // Bound, not a static attribute: no native tooltip over the whole empty state.
      expect(empty?.hasAttribute('title')).toBe(false);
    });

    it('clearFilters_filteredOutList_showsEveryAlertAgain', () => {
      // GIVEN
      component.searchName.set('inexistente');
      component.setStatusFilter('ACTIVE');
      component.courseFilter.set(PLATFORM_ONLY);
      fixture.detectChanges();

      // WHEN
      root().querySelector<HTMLButtonElement>('generic-empty-state generic-button button')?.click();
      fixture.detectChanges();

      // THEN
      expect(component.hasFilters()).toBe(false);
      expect(root().querySelectorAll('.alert-card').length).toBe(2);
    });
  });

  describe('course filter', () => {
    function pickerOptions(): string[] {
      root().querySelector<HTMLInputElement>('app-course-picker input')!.click();
      fixture.detectChanges();
      return Array.from(root().querySelectorAll('app-course-picker [role="option"]')).map(
        option => option.textContent?.trim() ?? '',
      );
    }

    beforeEach(() => render(mockAlerts));

    it('uses the shared course picker, not a text box', () => {
      expect(root().querySelector('app-course-picker')).not.toBeNull();
      // The only text box left is the search.
      expect(root().querySelectorAll('generic-input').length).toBe(1);
    });

    it('offers every course, and the platform alone because some alert has no course', () => {
      expect(pickerOptions()).toEqual([
        'Todos los cursos',
        'Solo plataforma (global)',
        'Programación IV',
      ]);
    });

    it('does not offer the platform alone when every alert belongs to a course', () => {
      fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
      fixture.detectChanges();

      expect(pickerOptions()).toEqual(['Todos los cursos', 'Programación IV']);
    });

    it('filters alerts by the course picked', () => {
      component.courseFilter.set('CURS-2W2');
      fixture.detectChanges();

      const cards = root().querySelectorAll('.alert-card');
      expect(cards.length).toBe(1);
      expect(cards[0].textContent).toContain('Programación IV');
    });

    it('filters the alerts that belong to no course when only the platform is picked', () => {
      component.courseFilter.set(PLATFORM_ONLY);
      fixture.detectChanges();

      const cards = root().querySelectorAll('.alert-card');
      expect(cards.length).toBe(1);
      expect(cards[0].textContent).toContain('Global');
    });

    it('shows every alert again when all the courses are picked', () => {
      component.courseFilter.set('CURS-2W2');
      component.courseFilter.set('');
      fixture.detectChanges();

      expect(root().querySelectorAll('.alert-card').length).toBe(2);
    });
  });

  describe('notify', () => {
    it('renders enabled [ Notificar Alumnos ] button on active alerts without notifiedAt', () => {
      render([mockAlerts[0]]);

      const notifyBtn = root().querySelector<HTMLButtonElement>('.notify-button button');
      expect(notifyBtn?.textContent).toContain('Notificar Alumnos');
      expect(notifyBtn?.disabled).toBe(false);
    });

    it('emits notify event when clicking [ Notificar Alumnos ] button', () => {
      render([mockAlerts[0]]);
      let notifiedAlert: Alert | undefined;
      component.notify.subscribe((al: Alert) => {
        notifiedAlert = al;
      });

      root().querySelector<HTMLButtonElement>('.notify-button button')?.click();

      expect(notifiedAlert).toEqual(mockAlerts[0]);
    });

    it('notifyButton_activeGlobalAlert_isNotOfferedAndSaysWhy', () => {
      // GIVEN an active alert of the whole platform: the backend answers 400 to notify it
      const globalAlert: Alert = { ...mockAlerts[0], id: 'al-g', courseId: null };

      // WHEN
      render([globalAlert]);

      // THEN
      expect(root().querySelector('.notify-button')).toBeNull();
      expect(root().querySelector('.global-note')?.textContent).toContain(
        'Las alertas globales no se notifican a alumnos.',
      );
    });

    it('notifyButton_inactiveAlert_isNotOffered', () => {
      render([{ ...mockAlerts[0], status: 'RESOLVED' }]);

      expect(root().querySelector('.notify-button')).toBeNull();
      expect(root().querySelector('.global-note')).toBeNull();
    });

    it('renders disabled button with "Notificación enviada el dd/MM/yyyy a las HH:mm" when notifiedAt is present (BDD Escenario 1 & 2)', () => {
      render([{ ...mockAlerts[0], notifiedAt: '2026-10-17T14:30:00Z', notifiedBy: 'prof-1' }]);

      const notifiedBtn = root().querySelector<HTMLButtonElement>('.notified-button button');
      expect(notifiedBtn?.disabled).toBe(true);
      // 14:30 UTC is 11:30 in Córdoba (SYS-02).
      expect(notifiedBtn?.textContent?.trim()).toBe(
        'Notificación enviada el 17/10/2026 a las 11:30',
      );
      expect(root().querySelector('.notify-button')).toBeNull();
    });

    it('preserves disabled state after reload when alert is already notified (BDD Escenario 2)', () => {
      render([{ ...mockAlerts[0], notifiedAt: '2026-10-16T18:00:00Z' }]);

      expect(root().querySelector<HTMLButtonElement>('.notified-button button')?.disabled).toBe(
        true,
      );
      expect(root().querySelector('.notify-button button')).toBeNull();
    });
  });

  describe('cards or table', () => {
    it('mode_noSavedChoice_startsWithCards', () => {
      render(mockAlerts);

      expect(component.mode()).toBe('cards');
      expect(root().querySelector('generic-view-toggle')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });

    it('setMode_list_showsTheSameAlertsInATableAndRemembersIt', () => {
      // GIVEN
      render(mockAlerts);

      // WHEN
      component.setMode('list');
      fixture.detectChanges();

      // THEN
      expect(root().querySelector('generic-table')).not.toBeNull();
      expect(root().querySelectorAll('.alert-card').length).toBe(0);
      expect(component.rows().map(row => [row['indicator'], row['course'], row['status']])).toEqual(
        [
          ['Tasa de reprobación', 'Programación IV', 'Activa'],
          ['Días de inactividad', 'Global', 'Inactiva'],
        ],
      );
      expect(localStorage.getItem(ALERTS_VIEW_KEY)).toBe('list');
    });

    it('table_activeCourseAlert_offersNotifyInItsRow', () => {
      // GIVEN
      render(mockAlerts);
      component.setMode('list');
      fixture.detectChanges();
      let notified: Alert | undefined;
      component.notify.subscribe((alert: Alert) => (notified = alert));

      // WHEN
      root().querySelector<HTMLButtonElement>('generic-table .notify-button button')?.click();

      // THEN
      expect(notified?.id).toBe('al-1');
    });

    it('mode_savedList_opensInTheTable', () => {
      // GIVEN
      localStorage.setItem(ALERTS_VIEW_KEY, 'list');

      // WHEN
      const again = TestBed.createComponent(ActiveAlertsListComponent);

      // THEN
      expect(again.componentInstance.mode()).toBe('list');
    });

    it('mode_storageUnavailable_fallsBackToCards', () => {
      // GIVEN: mock the storage the component reads, independent of the DOM realm's prototype.
      localStorage.setItem(ALERTS_VIEW_KEY, 'list');
      const getItem = vi.fn<Storage['getItem']>((): string | null => {
        throw new DOMException('Storage is blocked', 'SecurityError');
      });
      vi.stubGlobal('localStorage', { getItem });

      // WHEN
      const again = TestBed.createComponent(ActiveAlertsListComponent);

      // THEN: check the fallback while storage is still unavailable.
      expect(again.componentInstance.mode()).toBe('cards');
      expect(getItem).toHaveBeenCalledWith(ALERTS_VIEW_KEY);
    });

    it('mode_storageWriteUnavailable_keepsTheChosenViewWithoutPersistingIt', () => {
      // GIVEN
      const realStorage = localStorage;
      const setItem = vi.fn<Storage['setItem']>((): void => {
        throw new DOMException('Storage is blocked', 'SecurityError');
      });
      vi.stubGlobal('localStorage', { setItem });

      // WHEN
      component.setMode('list');

      // THEN
      expect(component.mode()).toBe('list');
      expect(setItem).toHaveBeenCalledWith(ALERTS_VIEW_KEY, 'list');
      expect(realStorage.getItem(ALERTS_VIEW_KEY)).toBeNull();
    });
  });

  describe('order', () => {
    /** An inactive alert of the course, with the given id. */
    function inactive(id: string): Alert {
      return { ...mockAlerts[1], id, courseId: 'CURS-2W2' };
    }

    it('cards_inactiveSentFirst_showsTheActiveAlertsFirst', () => {
      // GIVEN: the backend sends an inactive alert before the active ones
      const alerts = [
        inactive('al-old'),
        { ...mockAlerts[0], id: 'al-a' },
        { ...mockAlerts[0], id: 'al-b' },
      ];

      // WHEN
      render(alerts);

      // THEN: active first, each status in the order it arrived
      expect(component.visible().map(alert => alert.id)).toEqual(['al-a', 'al-b', 'al-old']);
      const badges = [...root().querySelectorAll('.alert-status-badge')].map(badge =>
        badge.textContent?.trim(),
      );
      expect(badges).toEqual(['Activa', 'Activa', 'Inactiva']);
    });

    it('table_inactiveSentFirst_listsTheActiveAlertsFirst', () => {
      // GIVEN
      render([inactive('al-old'), mockAlerts[0]]);

      // WHEN
      component.setMode('list');
      fixture.detectChanges();

      // THEN
      expect(component.rows().map(row => [row['id'], row['status']])).toEqual([
        ['al-1', 'Activa'],
        ['al-old', 'Inactiva'],
      ]);
    });

    it('page_aFullPageOfInactiveSentFirst_keepsTheActiveAlertsOnTheFirstPage', () => {
      // GIVEN: more inactive alerts than fit in a page, then two active ones
      const old = Array.from({ length: CARDS_PAGE_SIZE }, (_, index) =>
        inactive(`al-old-${index}`),
      );

      // WHEN
      render([...old, { ...mockAlerts[0], id: 'al-a' }, { ...mockAlerts[0], id: 'al-b' }]);

      // THEN
      expect(
        component
          .visible()
          .slice(0, 2)
          .map(alert => alert.id),
      ).toEqual(['al-a', 'al-b']);
    });

    it('statusFilter_inactive_keepsTheOrderTheBackendSent', () => {
      // GIVEN
      render([inactive('al-x'), mockAlerts[0], inactive('al-y')]);

      // WHEN
      component.setStatusFilter('RESOLVED');

      // THEN
      expect(component.filteredAlerts().map(alert => alert.id)).toEqual(['al-x', 'al-y']);
    });
  });

  describe('pagination', () => {
    it('page_moreAlertsThanACardPage_showsThePagerAndTheSecondPage', () => {
      // GIVEN
      render(manyAlerts(CARDS_PAGE_SIZE + 2));

      // WHEN
      component.page.set(1);
      fixture.detectChanges();

      // THEN
      expect(root().querySelector('generic-pagination')).not.toBeNull();
      expect(component.visible().map(alert => alert.id)).toEqual(['al-6', 'al-7']);
      expect(component.rangeLabel()).toBe('Mostrando 7–8 de 8 alertas');
    });

    it('rangeLabel_languageChanges_isTranslatedAgain', async () => {
      // GIVEN
      render(manyAlerts(CARDS_PAGE_SIZE + 2));
      const i18n = TestBed.inject(I18nPort);
      expect(component.rangeLabel()).toBe('Mostrando 1–6 de 8 alertas');
      const translate = vi.spyOn(i18n, 't');

      // WHEN
      await i18n.setLang('en');
      component.rangeLabel();

      // THEN: the announced range follows the language, it does not stay in the one it was built in
      expect(translate.mock.calls.map(([key]) => key)).toContain('admin.alerts.list.range');
    });

    it('page_allAlertsFitInOnePage_hidesThePager', () => {
      render(mockAlerts);

      expect(root().querySelector('generic-pagination')).toBeNull();
    });

    it('page_listRefreshedWithTheSameAlerts_staysOnThePageBeingRead', () => {
      // GIVEN
      render(manyAlerts(CARDS_PAGE_SIZE + 2));
      component.page.set(1);

      // WHEN: the page reads the alerts again every few seconds
      render(manyAlerts(CARDS_PAGE_SIZE + 3));

      // THEN
      expect(component.page()).toBe(1);
    });

    it('page_newFilter_goesBackToTheFirstPage', () => {
      // GIVEN
      render(manyAlerts(CARDS_PAGE_SIZE + 2));
      component.page.set(1);

      // WHEN
      component.searchName.set('reprobación');

      // THEN
      expect(component.page()).toBe(0);
    });

    it('page_fewerAlertsAfterARefresh_isClampedToTheLastPage', () => {
      // GIVEN
      render(manyAlerts(CARDS_PAGE_SIZE + 2));
      component.page.set(1);

      // WHEN
      render(manyAlerts(3));

      // THEN
      expect(component.page()).toBe(0);
    });
  });
});

describe('ActiveAlertsListComponent in English', () => {
  it('names the indicator, the value and the description in English, and searches in English', async () => {
    localStorage.removeItem(ALERTS_VIEW_KEY);
    await TestBed.configureTestingModule({
      imports: [ActiveAlertsListComponent],
      providers: [
        provideEnglishI18n(),
        provideSystemSettingsTesting(),
        {
          provide: AdminCourseCatalogService,
          useValue: { entries: signal([]), ensureLoaded: vi.fn() },
        },
        {
          provide: CourseLookupService,
          useValue: { names: signal(new Map()), request: vi.fn() },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ActiveAlertsListComponent);
    const alert: Alert = {
      id: 'al-en',
      thresholdId: 'th-en',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      currentValue: 12,
      status: 'ACTIVE',
      triggeredAt: '2026-10-15T10:00:00Z',
      resolvedAt: null,
      details: 'Value 12 breached threshold boundaries: min=null, max=7',
    };
    fixture.componentRef.setInput('alerts', [alert]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(component.getIndicatorLabel(alert)).toBe('Days of inactivity');
    expect(component.formatValue(alert)).toBe('12 days');
    expect(text).toContain('Days of inactivity');
    expect(text).toContain('The recorded value (12 days) went over the maximum allowed of 7 days.');
    expect(text).not.toMatch(/Días de inactividad|días|El valor registrado/);

    // The search compares the texts the admin reads, in their language.
    component.searchName.set('inactivity');
    fixture.detectChanges();
    expect(component.visible().map(item => item.id)).toEqual(['al-en']);
    localStorage.removeItem(ALERTS_VIEW_KEY);
  });
});
