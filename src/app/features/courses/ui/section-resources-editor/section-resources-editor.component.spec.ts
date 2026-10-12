import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SectionResourcesEditorComponent } from './section-resources-editor.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('SectionResourcesEditorComponent', () => {
  let fixture: ComponentFixture<SectionResourcesEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [SectionResourcesEditorComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionResourcesEditorComponent);
    fixture.detectChanges();
  });

  it('opens the generic modal from the choose-file button', () => {
    const host = fixture.nativeElement as HTMLElement;
    const chooseFileButton = host.querySelector<HTMLButtonElement>(
      '.publish-panel generic-button button',
    );
    expect(chooseFileButton).not.toBeNull();

    chooseFileButton?.click();
    fixture.detectChanges();

    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(host.querySelector('generic-import-button')).not.toBeNull();
    expect(host.querySelector('generic-button[footer]')).not.toBeNull();
  });

  it('keeps the selected file local until the user confirms publication', () => {
    const selected = new File(['content'], 'guide.pdf', { type: 'application/pdf' });
    const emitted: File[] = [];
    fixture.componentInstance.fileSelected.subscribe(file => emitted.push(file));

    fixture.componentInstance.selectFiles([selected]);

    expect(fixture.componentInstance.selectedFiles()).toEqual([selected]);
    expect(emitted).toEqual([]);
  });
});
