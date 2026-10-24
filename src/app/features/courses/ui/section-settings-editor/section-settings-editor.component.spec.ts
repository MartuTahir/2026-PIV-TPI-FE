import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
} from '../../data-access/section.models';
import {
  SectionEditorValue,
  SectionSettingsEditorComponent,
} from './section-settings-editor.component';

describe('SectionSettingsEditorComponent', () => {
  let fixture: ComponentFixture<SectionSettingsEditorComponent>;

  const section: SectionResponse = {
    id: 'section-1',
    courseCohortId: 'cohort-1',
    title: 'Unidad 1',
    description: 'Descripción inicial',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 0,
    settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [SectionSettingsEditorComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionSettingsEditorComponent);
    fixture.componentRef.setInput('section', section);
    fixture.detectChanges();
  });

  it('emits core data and the complete typed settings document', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);
    component.title.set('Unidad editada');
    component.accentColor.set('#FF0000');
    component.description.set('Resumen breve');
    component.contentHtml.set('<p>Texto introductorio</p>');
    component.setDisplayStyle('BANNER');
    component.submit(new Event('submit') as SubmitEvent);

    const emitted = saved.mock.calls[0][0];
    expect(emitted.title).toBe('Unidad editada');
    expect(emitted.description).toBe('Resumen breve');
    expect(emitted.settings.schemaVersion).toBe(1);
    expect(emitted.settings.content).toEqual({
      format: 'HTML',
      html: '<p>Texto introductorio</p>',
    });
    expect(emitted.settings.presentation.accentColor).toBe('#FF0000');
    expect(emitted.settings.presentation.displayStyle).toBe('BANNER');
  });

  it('allows picking MARKDOWN format and emits it in settings', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);

    expect(component.formatOptions().map(opt => opt.value)).toEqual(['HTML', 'MARKDOWN']);

    component.setContentFormat('MARKDOWN');
    component.contentHtml.set('# Título en Markdown\n- Elemento 1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-textarea#section-content-editor')).not.toBeNull();
    expect(host.querySelector('editor#section-content-editor')).toBeNull();

    component.submit(new Event('submit') as SubmitEvent);

    const emitted = saved.mock.calls[0][0];
    expect(emitted.settings.content).toEqual({
      format: 'MARKDOWN',
      html: '# Título en Markdown\n- Elemento 1',
    });
  });

  it('keeps PLAIN_TEXT as an option only for a section that already has it', () => {
    const plain: SectionResponse = {
      ...section,
      settings: {
        ...DEFAULT_SECTION_SETTINGS_RESPONSE,
        content: { format: 'PLAIN_TEXT', html: 'Texto sin formato' },
      },
    };
    fixture.componentRef.setInput('section', plain);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.contentFormat()).toBe('PLAIN_TEXT');
    expect(component.formatOptions().map(opt => opt.value)).toEqual([
      'HTML',
      'MARKDOWN',
      'PLAIN_TEXT',
    ]);

    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);
    component.submit(new Event('submit') as SubmitEvent);
    expect(saved.mock.calls[0][0].settings.content).toEqual({
      format: 'PLAIN_TEXT',
      html: 'Texto sin formato',
    });
  });

  it('shows settings, an enabled resource tab and future options', () => {
    const component = fixture.componentInstance;

    expect(component.editorTabs().map(tab => tab.label)).toEqual([
      'Configuración',
      'Subir recursos',
    ]);
    expect(component.editorTabs()[1].disabled).not.toBe(true);
    expect(component.moreItems().map(item => item.label)).toEqual([
      'Permisos',
      'Cursos',
      'Filtros',
      'Restaurar sección',
      'Plantillas de plan de aprendizaje',
      'Marcos de competencias',
      'Banco de contenidos',
    ]);
    expect(component.moreItems().every(item => item.disabled)).toBe(true);
    expect(component.editorConfig.plugins).toContain('table');
    expect(component.editorConfig.plugins).toContain('code');
    expect(component.editorConfig.plugins).not.toContain('image');
    expect(component.editorConfig.skin).toBe('oxide-dark');
    expect(component.editorConfig.content_css).toBe('dark');
    expect(component.editorConfig.content_style).toContain('background: #121316');
  });

  it('opens directly on resources when requested by the routed container', () => {
    fixture.componentRef.setInput('initialTab', 'resources');
    fixture.detectChanges();

    expect(fixture.componentInstance.activeTab()).toBe('resources');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-section-resources-editor'),
    ).toBeTruthy();
  });

  it('does not emit a tab change while synchronizing the input tab', () => {
    const changed = vi.fn<(tab: 'settings' | 'resources') => void>();
    fixture.componentInstance.activeTabChanged.subscribe(changed);

    fixture.componentRef.setInput('initialTab', 'resources');
    fixture.detectChanges();

    expect(fixture.componentInstance.activeTab()).toBe('resources');
    expect(changed).not.toHaveBeenCalled();

    fixture.componentInstance.setActiveTab('settings');

    expect(changed).toHaveBeenCalledWith('settings');
  });

  it('keeps collapsedByDefault false when collapsing is disabled', () => {
    const component = fixture.componentInstance;
    component.collapsedByDefault.set(true);

    component.setCollapsible(false);

    expect(component.collapsible()).toBe(false);
    expect(component.collapsedByDefault()).toBe(false);
  });

  it('renders a plain summary and the rich content editor', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const groups = compiled.querySelectorAll<HTMLElement>('generic-disclosure');

    expect(groups.length).toBe(2);
    expect(groups[0].querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(compiled.textContent).toContain('Resumen');
    expect(compiled.querySelector('generic-textarea')).toBeTruthy();
    expect(compiled.querySelector('#section-content-editor')).toBeTruthy();
    expect(compiled.textContent).not.toContain('Navegación');
    expect(compiled.textContent).not.toContain('Experiencia del estudiante');
    expect(compiled.textContent).not.toContain('Vista previa de settings JSON');
    expect(compiled.querySelector('.json-preview')).toBeNull();
  });

  it('preserves hidden navigation and student experience settings when saving', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);
    const navigation = {
      displayInCourseIndex: false,
      openMode: 'SEPARATE_PAGE' as const,
      permalinkEnabled: false,
    };
    const studentExperience = { showProgress: false, showCompletion: false };
    fixture.componentRef.setInput('section', {
      ...section,
      settings: {
        ...section.settings,
        navigation,
        studentExperience,
      },
    });
    fixture.detectChanges();

    component.submit(new Event('submit') as SubmitEvent);

    const emitted = saved.mock.calls[0][0];
    expect(emitted.settings.navigation).toBe(navigation);
    expect(emitted.settings.studentExperience).toBe(studentExperience);
  });

  it('moves a legacy HTML description into the content and keeps a plain summary', () => {
    const html = `<h2>Programación III</h2><p>${'Material de la clase. '.repeat(80)}</p>`;
    fixture.componentRef.setInput('section', { ...section, description: html });
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.contentHtml()).toBe(html);
    expect(component.description().startsWith('Programación III Material')).toBe(true);
    expect(component.description()).not.toContain('<');
    expect(component.description().length).toBe(1000);
  });

  it('keeps the saved content HTML over the description', () => {
    fixture.componentRef.setInput('section', {
      ...section,
      settings: { ...section.settings, content: { format: 'HTML', html: '<p>Cuerpo</p>' } },
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.contentHtml()).toBe('<p>Cuerpo</p>');
    expect(fixture.componentInstance.description()).toBe('Descripción inicial');
  });

  it('rejects a summary longer than 1000 characters', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);
    component.description.set('x'.repeat(1001));

    component.submit(new Event('submit') as SubmitEvent);

    expect(component.descriptionError()).toContain('1000');
    expect(saved).not.toHaveBeenCalled();
  });

  it('requires a title before emitting', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: SectionEditorValue) => void>();
    component.saved.subscribe(saved);
    component.title.set('   ');

    component.submit(new Event('submit') as SubmitEvent);

    expect(component.titleError()).toContain('obligatorio');
    expect(saved).not.toHaveBeenCalled();
  });
});
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
