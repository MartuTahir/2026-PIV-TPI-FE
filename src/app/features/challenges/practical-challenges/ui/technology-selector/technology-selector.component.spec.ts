import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TechnologyOption } from '../../data-access/technology-selection.models';

import { TechnologySelectorComponent, TechnologyToggle } from './technology-selector.component';

function option(id: string, overrides: Partial<TechnologyOption> = {}): TechnologyOption {
  return {
    id,
    name: id.toUpperCase(),
    language: null,
    kind: 'backend',
    available: true,
    reason: null,
    combinations: [],
    ...overrides,
  };
}

const OPTIONS: TechnologyOption[] = [
  option('java', { name: 'Java' }),
  option('javascript', { name: 'JavaScript', kind: 'dual' }),
  option('angular', { name: 'Angular', kind: 'frontend' }),
  option('sql-query', { name: 'SQL', kind: 'neutral' }),
];

describe('TechnologySelectorComponent', () => {
  let fixture: ComponentFixture<TechnologySelectorComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const items = (): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>('li.option'));
  const boxOf = (item: HTMLElement | undefined): HTMLInputElement | null =>
    item?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TechnologySelectorComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TechnologySelectorComponent);
    fixture.componentRef.setInput('options', OPTIONS);
  });

  it('is one labelled group of native checkboxes, one per technology', () => {
    fixture.detectChanges();
    const group = host().querySelector('fieldset');
    expect(group?.querySelector('legend')?.textContent?.trim()).toBe('Tecnologías');
    expect(group?.getAttribute('aria-describedby')).toBe(host().querySelector('.hint')?.id);
    expect(host().querySelectorAll('[role="radio"], [role="group"]').length).toBe(0);
    expect(items().length).toBe(4);
    expect(items().every(item => boxOf(item) !== null)).toBe(true);
    const names = items().map(item => item.querySelector('label')?.textContent?.trim());
    expect(names).toEqual(['Java', 'JavaScript', 'Angular', 'SQL']);
  });

  it('writes the capability next to each entry, so colour is never the only cue', () => {
    fixture.detectChanges();
    const labels = items().map(item => item.querySelector('generic-badge')?.textContent?.trim());
    expect(labels).toEqual(['Backend', 'Frontend o backend', 'Frontend', 'Consulta']);
    const kinds = items().map(item => item.getAttribute('data-kind'));
    expect(kinds).toEqual(['backend', 'dual', 'frontend', 'neutral']);
  });

  it('paints frontend blue, backend red, JavaScript violet and SQL neutral from kit tones', () => {
    fixture.detectChanges();
    const tones = items().map(
      item => item.querySelector('generic-badge .tpi-badge')?.className ?? '',
    );
    expect(tones[0]).toContain('tpi-badge-danger');
    expect(tones[1]).toContain('tpi-badge-secondary');
    expect(tones[2]).toContain('tpi-badge-primary');
    expect(tones[3]).not.toMatch(/tpi-badge-(primary|secondary|danger)/);
  });

  it('emits the tick and the untick of an entry', () => {
    const toggles: TechnologyToggle[] = [];
    fixture.componentInstance.toggled.subscribe(toggle => toggles.push(toggle));
    fixture.componentRef.setInput('selection', ['java']);
    fixture.detectChanges();
    expect(boxOf(items()[0])?.checked).toBe(true);
    boxOf(items()[2])?.click();
    boxOf(items()[0])?.click();
    expect(toggles).toEqual([
      { id: 'angular', checked: true },
      { id: 'java', checked: false },
    ]);
  });

  describe('with a single pick', () => {
    const radios = (): HTMLInputElement[] =>
      Array.from(host().querySelectorAll<HTMLInputElement>('input[type="radio"]'));

    beforeEach(() => fixture.componentRef.setInput('single', true));

    it('keeps the same cards and badges, with a radio in place of each checkbox', () => {
      fixture.componentRef.setInput('selection', ['java']);
      fixture.detectChanges();
      expect(host().querySelectorAll('input[type="checkbox"]').length).toBe(0);
      expect(items().length).toBe(4);
      expect(items().every(item => item.querySelectorAll('input[type="radio"]').length === 1)).toBe(
        true,
      );
      const badges = items().map(item => item.querySelector('generic-badge')?.textContent?.trim());
      expect(badges).toEqual(['Backend', 'Frontend o backend', 'Frontend', 'Consulta']);
      expect(host().querySelector('.query-group')).not.toBeNull();
      expect(radios()[0]?.checked).toBe(true);
      expect(new Set(radios().map(radio => radio.name)).size).toBe(1);
      expect(host().querySelector('.hint')?.textContent).toContain('elegí un único lenguaje');
      expect(host().querySelector('.group-hint')?.textContent).toContain('no cambia la modalidad');
    });

    it('emits a tick of the entry picked', () => {
      const toggles: TechnologyToggle[] = [];
      fixture.componentInstance.toggled.subscribe(toggle => toggles.push(toggle));
      fixture.componentRef.setInput('selection', ['java']);
      fixture.detectChanges();
      radios()[1]?.click();
      expect(toggles).toEqual([{ id: 'javascript', checked: true }]);
    });

    it('blocks an entry listed as unavailable and only says "No disponible"', () => {
      fixture.componentRef.setInput('unavailable', ['angular']);
      fixture.detectChanges();
      expect(radios()[2]?.disabled).toBe(true);
      expect(items()[2]?.querySelector('.tpi-check-desc')?.textContent?.trim()).toBe(
        'No disponible',
      );
      expect(radios()[0]?.disabled).toBe(false);
    });

    it('disables an entry that cannot be picked and says why', () => {
      fixture.componentRef.setInput('reasons', { angular: 'solo un lenguaje' });
      fixture.detectChanges();
      expect(radios()[2]?.disabled).toBe(true);
      expect(host().textContent).toContain('No disponible: solo un lenguaje');
      expect(radios()[0]?.disabled).toBe(false);
    });
  });

  it('disables an entry that cannot be picked and says why', () => {
    fixture.componentRef.setInput('reasons', {
      angular: 'Angular frontend stack is not configured for composition',
      'sql-query': '',
    });
    fixture.detectChanges();
    expect(boxOf(items()[2])?.disabled).toBe(true);
    expect(items()[2]?.textContent).toContain(
      'No disponible: Angular frontend stack is not configured for composition',
    );
    expect(boxOf(items()[3])?.disabled).toBe(true);
    expect(items()[3]?.textContent).toContain('No se ofrece para este tipo de desafío');
    expect(boxOf(items()[0])?.disabled).toBe(false);
  });

  it('marks only the entries that carry a catalog reason, so they can take two columns', () => {
    fixture.componentRef.setInput('reasons', { angular: 'Angular is not configured' });
    fixture.detectChanges();

    expect(items().map(item => item.classList.contains('with-reason'))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  it('keeps a ticked entry untickable even when it became unavailable', () => {
    fixture.componentRef.setInput('selection', ['angular']);
    fixture.componentRef.setInput('reasons', { angular: 'Not wired' });
    fixture.detectChanges();
    expect(boxOf(items()[2])?.disabled).toBe(false);
  });

  it('disables the whole group while the screen is read only', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(host().querySelector('fieldset')?.disabled).toBe(true);
  });

  it('keeps languages and SQL in two named lists, SQL apart from the languages', () => {
    fixture.detectChanges();
    const lists = Array.from(host().querySelectorAll('ul.options'));
    expect(lists.length).toBe(2);
    expect(lists[0]?.getAttribute('aria-label')).toBe('Lenguajes y frameworks');
    const title = host().querySelector('h3.group-title');
    expect(title?.textContent?.trim()).toBe('Consulta SQL y persistencia');
    expect(lists[1]?.getAttribute('aria-labelledby')).toBe(title?.id ?? null);
    const sqlItems = Array.from(lists[1]?.querySelectorAll('li.option') ?? []);
    expect(sqlItems.map(item => item.querySelector('label')?.textContent?.trim())).toEqual(['SQL']);
    expect(lists[0]?.querySelectorAll('li.option').length).toBe(3);
  });

  it('explains that SQL is standalone and H2 only shows when the catalog lists it', () => {
    fixture.detectChanges();
    const text = host().querySelector('.group-hint')?.textContent ?? '';
    expect(text).toContain('independiente');
    expect(text).toContain('H2');
    expect(text).toContain('solo si la plataforma la ofrece');
    expect(text).toContain('confirmación');
    expect(host().textContent).not.toContain('Persistencia H2 disponible');
    expect(host().querySelectorAll('li.option').length).toBe(4);
  });

  it('lists an H2 persistence entry with the SQL group only when the catalog sends it', () => {
    fixture.componentRef.setInput('options', [
      ...OPTIONS,
      option('h2', { name: 'H2', kind: 'persistence' }),
    ]);
    fixture.detectChanges();
    const lists = Array.from(host().querySelectorAll('ul.options'));
    const sql = Array.from(lists[1]?.querySelectorAll('li.option') ?? []);
    expect(sql.map(item => item.querySelector('label')?.textContent?.trim())).toEqual([
      'SQL',
      'H2',
    ]);
    expect(sql[1]?.querySelector('generic-badge')?.textContent?.trim()).toBe('Persistencia');
  });

  it('hides the SQL group when the catalog offers neither SQL nor persistence', () => {
    fixture.componentRef.setInput('options', OPTIONS.slice(0, 3));
    fixture.detectChanges();
    expect(host().querySelector('.query-group')).toBeNull();
    expect(host().querySelectorAll('ul.options').length).toBe(1);
  });
});
