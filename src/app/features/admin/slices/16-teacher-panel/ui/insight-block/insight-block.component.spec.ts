import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { InsightStatus } from '../../data-access/course-insights';
import { TeacherPanelInsightBlockComponent } from './insight-block.component';

/** Hosts the block with a body, to see when the body is drawn and when the state replaces it. */
@Component({
  imports: [TeacherPanelInsightBlockComponent],
  template: `
    <app-teacher-panel-insight-block
      heading="Desafíos más difíciles"
      note="Del más difícil al más fácil."
      [status]="status()"
      (retry)="retries.set(retries() + 1)"
    >
      <p class="body">Contenido del bloque</p>
    </app-teacher-panel-insight-block>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly status = signal<InsightStatus>('ready');
  readonly retries = signal(0);
}

describe('TeacherPanelInsightBlockComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
  });

  function show(status: InsightStatus): void {
    fixture.componentInstance.status.set(status);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (element().textContent ?? '').replace(/\s+/g, ' ');
  const body = (): Element | null => element().querySelector('.body');
  const retryButton = (): HTMLButtonElement | undefined =>
    Array.from(element().querySelectorAll('button')).find(button =>
      (button.textContent ?? '').includes('Reintentar'),
    );

  it('insightBlock_ready_showsItsHeadingItsNoteAndTheContent', () => {
    // GIVEN / WHEN
    show('ready');

    // THEN
    expect(element().querySelector('h3')?.textContent).toContain('Desafíos más difíciles');
    expect(text()).toContain('Del más difícil al más fácil.');
    expect(body()).not.toBeNull();
    expect(element().querySelector('[aria-busy]')?.getAttribute('aria-busy')).toBe('false');
  });

  it('insightBlock_loading_isBusyAndSaysSoToAScreenReader', () => {
    // GIVEN / WHEN
    show('loading');

    // THEN: the heading stays, the content waits
    expect(element().querySelector('[aria-busy]')?.getAttribute('aria-busy')).toBe('true');
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'Cargando los datos del curso.',
    );
    expect(text()).toContain('Desafíos más difíciles');
    expect(body()).toBeNull();
  });

  it('insightBlock_empty_saysThereIsNoDataYetAndIsNotAnError', () => {
    // GIVEN / WHEN
    show('empty');

    // THEN
    expect(text()).toContain('Todavía no hay datos de este curso');
    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(retryButton()).toBeUndefined();
    expect(body()).toBeNull();
  });

  it('insightBlock_forbidden_isAnAccessStateWithoutRetry', () => {
    // GIVEN / WHEN
    show('forbidden');

    // THEN: asking again would answer the same
    expect(text()).toContain('Sin acceso a estos datos');
    expect(text()).toContain('El resto del panel sigue disponible.');
    expect(retryButton()).toBeUndefined();
    expect(body()).toBeNull();
  });

  for (const [status, words] of [
    ['forbidden', 'Sin acceso a estos datos'],
    ['tooLarge', 'Demasiados datos para calcular este bloque'],
    ['unavailable', 'No disponible para este curso'],
  ] as const) {
    it(`insightBlock_${status}_isAnnouncedByItsOwnLiveRegion`, () => {
      // GIVEN / WHEN
      show(status);

      // THEN: the callout is the status region; nothing in it is an alert
      expect(element().querySelector('[role="status"]')?.textContent).toContain(words);
      expect(element().querySelector('[role="alert"]')).toBeNull();
    });
  }

  it('insightBlock_tooLarge_saysWhyInItsOwnWordsWithoutRetry', () => {
    // GIVEN / WHEN
    show('tooLarge');

    // THEN: asking again would answer the same
    expect(text()).toContain('Demasiados datos para calcular este bloque');
    expect(text()).toContain('El resto del panel sigue disponible.');
    expect(retryButton()).toBeUndefined();
    expect(body()).toBeNull();
  });

  it('insightBlock_unavailable_explainsItAndOffersToRetry', () => {
    // GIVEN
    show('unavailable');

    // WHEN
    retryButton()?.click();

    // THEN
    expect(text()).toContain('No disponible para este curso');
    expect(fixture.componentInstance.retries()).toBe(1);
    expect(body()).toBeNull();
  });

  it('insightBlock_error_alertsAndOffersToRetry', () => {
    // GIVEN
    show('error');

    // WHEN
    retryButton()?.click();

    // THEN
    // One alert, the paragraph: the callout around it is not a second live region.
    const alerts = element().querySelectorAll('[role="alert"]');
    expect(alerts.length).toBe(1);
    expect(element().querySelector('[role="status"]')).toBeNull();
    expect(alerts[0].textContent).toContain('No se pudo cargar este bloque');
    expect(fixture.componentInstance.retries()).toBe(1);
    expect(body()).toBeNull();
  });
});
