import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseGeneralLink } from '../../data-access/cohort-settings.models';
import {
  CohortGeneralLinksComponent,
  MAX_LINK_DESCRIPTION_LENGTH,
} from './cohort-general-links.component';

describe('CohortGeneralLinksComponent', () => {
  let fixture: ComponentFixture<CohortGeneralLinksComponent>;
  let component: CohortGeneralLinksComponent;
  let emitted: CourseGeneralLink[][];

  const mockLinks: CourseGeneralLink[] = [
    {
      id: 'link-1',
      name: 'Discord Oficial',
      description: 'Canal de dudas',
      url: 'https://discord.gg/utn',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGeneralLinksComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGeneralLinksComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.linksChange.subscribe(links => emitted.push(links));
  });

  it('renders existing links in the list', () => {
    fixture.componentRef.setInput('links', mockLinks);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Discord Oficial');
    expect(compiled.textContent).toContain('Canal de dudas');
  });

  it('renders empty state when there are no links', () => {
    fixture.componentRef.setInput('links', []);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.empty-links-state')).toBeTruthy();
  });

  it('rejects saving a link when description exceeds max length', () => {
    fixture.componentRef.setInput('links', []);
    fixture.detectChanges();

    component.openAddForm();
    fixture.detectChanges();

    // Set valid name and url, but description longer than MAX_LINK_DESCRIPTION_LENGTH (150)
    const longDesc = 'a'.repeat(MAX_LINK_DESCRIPTION_LENGTH + 1);
    (component as unknown as { formName: { set: (v: string) => void } }).formName.set('Drive');
    (component as unknown as { formUrl: { set: (v: string) => void } }).formUrl.set(
      'https://drive.google.com',
    );
    (component as unknown as { formDescription: { set: (v: string) => void } }).formDescription.set(
      longDesc,
    );

    component.saveLink();
    fixture.detectChanges();

    expect(emitted.length).toBe(0);
    const formError = (component as unknown as { formError: () => string }).formError();
    expect(formError).toContain(MAX_LINK_DESCRIPTION_LENGTH.toString());
  });

  it('reports the text of the open form until the link is added or the form closes', () => {
    const drafts: boolean[] = [];
    component.draftChange.subscribe(value => drafts.push(value));
    fixture.componentRef.setInput('links', []);
    fixture.detectChanges();

    component.openAddForm();
    fixture.detectChanges();
    expect(drafts.at(-1)).toBe(false);

    (component as unknown as { formName: { set: (v: string) => void } }).formName.set('Drive');
    fixture.detectChanges();
    expect(drafts.at(-1)).toBe(true);

    component.closeForm();
    fixture.detectChanges();
    expect(drafts.at(-1)).toBe(false);
  });

  it('saves a valid link and emits updated links list', () => {
    fixture.componentRef.setInput('links', []);
    fixture.detectChanges();

    component.openAddForm();
    fixture.detectChanges();

    (component as unknown as { formName: { set: (v: string) => void } }).formName.set('Drive');
    (component as unknown as { formUrl: { set: (v: string) => void } }).formUrl.set(
      'drive.google.com',
    );
    (component as unknown as { formDescription: { set: (v: string) => void } }).formDescription.set(
      'Carpeta compartida',
    );

    component.saveLink();
    fixture.detectChanges();

    expect(emitted.length).toBe(1);
    expect(emitted[0][0].name).toBe('Drive');
    expect(emitted[0][0].url).toBe('https://drive.google.com');
    expect(emitted[0][0].description).toBe('Carpeta compartida');
  });

  it('deletes a link when delete button is triggered', () => {
    fixture.componentRef.setInput('links', mockLinks);
    fixture.detectChanges();

    component.deleteLink(0);
    fixture.detectChanges();

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual([]);
  });
});
