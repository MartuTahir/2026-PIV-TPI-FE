import { provideHttpClient } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeCreateFormValues } from '../../utils/challenge-import-export.util';
import { ChallengeImportAssetsService } from '../../data-access/challenge-import-assets.service';
import { ChallengeImportExportDrawerComponent } from './challenge-import-export-drawer.component';

const initial: ChallengeCreateFormValues = {
  title: 'Desafío actual',
  description: 'Descripción actual',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 1,
  approvalThreshold: 60,
  practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
  language: 'JAVA',
  frontendKind: 'none',
  timeLimitMinutes: null,
  onTimeLimit: null,
  gradingMode: 'AUTOMATIC',
  itemsAllowed: true,
  scoreRounding: 'HALF_UP',
  coins: 20,
  xp: null,
  xpSemantics: 'FLAT',
  tutorEnabled: false,
  evaluatorEnabled: false,
};
const catalogs = {
  modalities: ['ALGORITHMS_WITH_AUTOMATIC_TESTS'],
  languages: ['JAVA'],
  xpByDifficulty: { easy: 10, medium: 20, hard: 30 },
};
const valid = {
  format: 'tpi.challenge-create/v1',
  title: 'Nuevo desafío',
  description: 'Una descripción',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 2,
  approvalThreshold: 70,
  practical: { language: 'JAVA', practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS' },
  settings: {
    timeLimitMinutes: null,
    onTimeLimit: null,
    gradingMode: 'AUTOMATIC',
    itemsAllowed: true,
    scoreRounding: 'HALF_UP',
    coins: 20,
    xpPoints: null,
  },
};

/** Opens the drawer the way the create page does: mounted while open, removed when it closes. */
@Component({
  imports: [ChallengeImportExportDrawerComponent],
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Importar / exportar</button>
    @if (open()) {
      <app-challenge-import-export-drawer
        [open]="true"
        [formValue]="formValue"
        [catalogs]="catalogs"
        (openChange)="onOpenChange($event)"
      />
    }
  `,
})
class DrawerHostComponent {
  readonly open = signal(false);
  readonly formValue = initial;
  readonly catalogs = catalogs;
  readonly changes: boolean[] = [];
  onOpenChange(open: boolean): void {
    this.changes.push(open);
    this.open.set(open);
  }
}

describe('ChallengeImportExportDrawerComponent', () => {
  let fixture: ComponentFixture<ChallengeImportExportDrawerComponent>;
  let component: ChallengeImportExportDrawerComponent;
  const setup = async (): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [ChallengeImportExportDrawerComponent],
      providers: [provideSpanishI18n(), provideHttpClient()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeImportExportDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('formValue', initial);
    fixture.componentRef.setInput('catalogs', catalogs);
    fixture.detectChanges();
  };
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (name: string): HTMLButtonElement | undefined =>
    [...root().querySelectorAll('button')].find((item: HTMLButtonElement) =>
      item.textContent.includes(name),
    );

  describe('when an instructions or template file cannot be downloaded', () => {
    const ASSET_ERROR = 'No pudimos obtener el archivo. Probá de nuevo.';
    const assets = (): ChallengeImportAssetsService => TestBed.inject(ChallengeImportAssetsService);
    it('says so on the copy button and asks for the file only once', async () => {
      await setup();
      const prompt = vi
        .spyOn(assets(), 'prompt')
        .mockReturnValue(throwError(() => new Error('404')));
      const copy = root().querySelector<HTMLElement>('#copyPrompt button')!;

      await component.copyInstructions(copy);

      expect(copy.textContent).toContain(ASSET_ERROR);
      expect(prompt).toHaveBeenCalledTimes(1);
    });

    it('also announces the failure to a screen reader, since the button text alone is not announced', async () => {
      await setup();
      vi.spyOn(assets(), 'prompt').mockReturnValue(throwError(() => new Error('404')));
      vi.spyOn(assets(), 'template').mockReturnValue(throwError(() => new Error('404')));
      const live = (): string =>
        root().querySelector('[role="status"][aria-live="polite"]')?.textContent?.trim() ?? '';
      expect(live()).toBe('');

      await component.copyInstructions(root().querySelector<HTMLElement>('#copyPrompt button'));
      fixture.detectChanges();
      expect(live()).toBe(ASSET_ERROR);

      await component.downloadTemplate(root().querySelector<HTMLElement>('#dlTemplate button'));
      fixture.detectChanges();
      expect(live()).toBe(ASSET_ERROR);
    });

    it('copies with the fallback using the text already loaded when only the clipboard fails', async () => {
      await setup();
      const prompt = vi.spyOn(assets(), 'prompt').mockReturnValue(of('instrucciones'));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: vi.fn().mockReturnValue(true),
      });
      const copy = root().querySelector<HTMLElement>('#copyPrompt button')!;

      await component.copyInstructions(copy);

      expect(prompt).toHaveBeenCalledTimes(1);
    });

    it('says so on the download button of the instructions', async () => {
      await setup();
      vi.spyOn(assets(), 'prompt').mockReturnValue(throwError(() => new Error('404')));
      const create = vi.spyOn(URL, 'createObjectURL');
      const download = root().querySelector<HTMLElement>('#dlPrompt button')!;

      await component.downloadPrompt(download);

      expect(download.textContent).toContain(ASSET_ERROR);
      expect(create).not.toHaveBeenCalled();
    });

    it('says so on the download button of the template', async () => {
      await setup();
      vi.spyOn(assets(), 'template').mockReturnValue(throwError(() => new Error('404')));
      const create = vi.spyOn(URL, 'createObjectURL');
      const download = root().querySelector<HTMLElement>('#dlTemplate button')!;

      await component.downloadTemplate(download);

      expect(download.textContent).toContain(ASSET_ERROR);
      expect(create).not.toHaveBeenCalled();
    });
  });

  it('shows error rows and never applies invalid JSON', async () => {
    await setup();
    const emit = vi.spyOn(component.apply, 'emit');
    component.onJsonChange('{nope');
    component.review();
    fixture.detectChanges();
    expect(root().textContent).toContain('El contenido no es un JSON válido.');
    expect(root().textContent).toContain('✕');
    expect(button('Aplicar al formulario')).toBeUndefined();
    component.applyImport();
    expect(emit).not.toHaveBeenCalled();
  });

  it('reviews valid data, applies once, and requests closing', async () => {
    await setup();
    const apply = vi.spyOn(component.apply, 'emit');
    const close = vi.spyOn(component.openChange, 'emit');
    component.onJsonChange(JSON.stringify(valid));
    component.review();
    fixture.detectChanges();
    expect(component.changes().some(change => change.label === 'Título')).toBe(true);
    expect(
      component
        .changes()
        .some(change => change.current === 'Desafío actual' && change.next === 'Nuevo desafío'),
    ).toBe(true);
    component.applyImport();
    component.applyImport();
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nuevo desafío' }));
    expect(close).toHaveBeenCalledWith(false);
  });

  it('keeps warnings visible without blocking apply', async () => {
    await setup();
    fixture.componentRef.setInput('catalogs', {
      ...catalogs,
      languages: [],
      retiredLanguages: ['JAVA'],
    });
    component.onJsonChange(JSON.stringify(valid));
    component.review();
    fixture.detectChanges();
    expect(root().textContent).toContain('El lenguaje importado está retirado');
    expect(button('Aplicar al formulario')).toBeTruthy();
  });

  it('loads the built-in sample and displays its validation report', async () => {
    await setup();
    component.tryExample();
    fixture.detectChanges();
    expect(component.rawJson()).toContain('Pila con arreglos');
    expect(component.result()?.ok).toBe(true);
    expect(component.fileName()).toBe('ejemplo.json');
  });

  it('supports arrow, Home, and End tab navigation', async () => {
    await setup();
    const event = (key: string): KeyboardEvent =>
      new KeyboardEvent('keydown', { key, cancelable: true });
    const right = event('ArrowRight');
    component.onTabKeydown(right, 'load');
    expect(right.defaultPrevented).toBe(true);
    expect(component.activeTab()).toBe('ai');
    component.onTabKeydown(event('End'), 'ai');
    expect(component.activeTab()).toBe('save');
    component.onTabKeydown(event('ArrowRight'), 'save');
    expect(component.activeTab()).toBe('load');
    component.onTabKeydown(event('Home'), 'save');
    expect(component.activeTab()).toBe('load');
  });

  it('exports an ASCII slug for accented titles', async () => {
    await setup();
    fixture.componentRef.setInput('formValue', { ...initial, title: 'Desafío de inserción' });
    fixture.detectChanges();
    expect(component.exported().filename).toBe('desafio-de-insercion.json');
    expect(root().textContent).toContain('desafio-de-insercion.json');
  });
  it('reports a file that cannot be read instead of failing', async () => {
    await setup();
    const unreadable = {
      name: 'desafio.json',
      text: () => Promise.reject(new DOMException('gone', 'NotReadableError')),
    } as unknown as File;
    await component.onFilesSelected([unreadable]);
    fixture.detectChanges();
    expect(component.result()?.ok).toBe(false);
    expect(root().textContent).toContain('No se pudo leer el archivo.');
    expect(component.fileName()).toBe('desafio.json');
    expect(button('Aplicar al formulario')).toBeUndefined();
  });

  it('shows the selected tab panel and hides the others', async () => {
    await setup();
    const tabs = [...root().querySelectorAll<HTMLElement>('[role="tab"]')];
    const panels = [...root().querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(tabs.map(tab => tab.textContent.trim())).toEqual(['Importar', 'Con IA', 'Exportar']);
    expect(panels.map(panel => panel.hidden)).toEqual([false, true, true]);
    tabs[2].click();
    fixture.detectChanges();
    expect(component.activeTab()).toBe('save');
    expect(panels.map(panel => panel.hidden)).toEqual([true, true, false]);
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(panels[2].getAttribute('aria-labelledby')).toBe(tabs[2].id);
  });

  describe('drawer contract', () => {
    let host: ComponentFixture<DrawerHostComponent>;
    const hostRoot = (): HTMLElement => host.nativeElement as HTMLElement;
    const opener = (): HTMLButtonElement => hostRoot().querySelector<HTMLButtonElement>('#opener')!;
    const dialog = (): HTMLElement | null => hostRoot().querySelector('[role="dialog"]');
    const openDrawer = async (): Promise<void> => {
      await TestBed.configureTestingModule({
        imports: [DrawerHostComponent],
        providers: [provideSpanishI18n(), provideHttpClient()],
      }).compileComponents();
      host = TestBed.createComponent(DrawerHostComponent);
      host.detectChanges();
      opener().focus();
      opener().click();
      host.detectChanges();
      await host.whenStable();
    };

    it('opens without a backdrop and moves the focus into the panel', async () => {
      await openDrawer();
      expect(dialog()).not.toBeNull();
      expect(dialog()?.getAttribute('aria-modal')).not.toBe('true');
      expect(hostRoot().querySelector('.backdrop')).toBeNull();
      expect(dialog()?.contains(document.activeElement)).toBe(true);
    });

    it.each([
      ['the close button', (): void => dialogButton('Cerrar').click()],
      ['Cancel', (): void => dialogButton('Cancelar').click()],
      [
        'Escape',
        (): void => {
          document.activeElement?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
          );
        },
      ],
    ])('closes once with %s and returns the focus to the opener', async (_, dismiss) => {
      await openDrawer();
      dismiss();
      host.detectChanges();
      await host.whenStable();
      expect(host.componentInstance.changes).toEqual([false]);
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(opener());
    });

    function dialogButton(name: string): HTMLButtonElement {
      const found = [...(dialog()?.querySelectorAll('button') ?? [])].find(
        item => item.getAttribute('aria-label') === name || item.textContent.trim() === name,
      );
      if (!found) throw new Error(`No button named ${name}`);
      return found;
    }
  });
});
