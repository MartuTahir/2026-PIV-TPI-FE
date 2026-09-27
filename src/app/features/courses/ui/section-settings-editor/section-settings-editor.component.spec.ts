import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { MockEditableSection } from '../../data-access/course-section.models';
import { SectionSettingsEditorComponent } from './section-settings-editor.component';

describe('SectionSettingsEditorComponent', () => {
  let fixture: ComponentFixture<SectionSettingsEditorComponent>;

  const section: MockEditableSection = {
    id: 'section-1',
    courseCohortId: 'cohort-1',
    title: 'Unidad 1',
    description: 'Descripción inicial',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 0,
    settings: { accentColor: '#00e5ff', content: '', displayStyle: 'CARD' },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionSettingsEditorComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionSettingsEditorComponent);
    fixture.componentRef.setInput('section', section);
    fixture.detectChanges();
  });

  it('emits local section changes inside the settings object', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(value: MockEditableSection) => void>();
    component.saved.subscribe(saved);
    component.accentColor.set('#ff0000');
    component.content.set('Texto introductorio');
    component.setDisplayStyle('BANNER');
    component.submit();

    expect(saved).toHaveBeenCalledWith({
      ...section,
      settings: {
        accentColor: '#ff0000',
        content: 'Texto introductorio',
        displayStyle: 'BANNER',
      },
    });
  });

  it('shows settings, resource upload and future options inside the section editor', () => {
    const component = fixture.componentInstance;

    expect(component.editorTabs.map(tab => tab.label)).toEqual(['Configuración', 'Subir recursos']);
    expect(component.moreItems.map(item => item.label)).toEqual([
      'Permisos',
      'Cohortes',
      'Filtros',
      'Restaurar sección',
      'Plantillas de plan de aprendizaje',
      'Marcos de competencias',
      'Banco de contenidos',
    ]);
    expect(component.moreItems.every(item => item.disabled)).toBe(true);
    expect(component.editorConfig.plugins).toContain('table');
    expect(component.editorConfig.plugins).toContain('code');
    expect(component.editorConfig.toolbar).toContain('image media table codesample');
  });

  it('keeps a deduplicated local resource queue until backend upload exists', () => {
    const component = fixture.componentInstance;
    const file = new File(['content'], 'guide.pdf', {
      type: 'application/pdf',
      lastModified: 10,
    });

    component.setActiveTab('resources');
    component.addResourceFiles([file, file]);
    fixture.detectChanges();

    expect(component.activeTab()).toBe('resources');
    expect(component.resourceFiles()).toEqual([file]);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('guide.pdf');

    component.removeResourceFile(file);
    expect(component.resourceFiles()).toEqual([]);
  });
});
