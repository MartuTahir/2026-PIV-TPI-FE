import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { ParameterHistoryPageComponent } from './parameter-history-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

const entry: ParameterHistoryEntry = {
  version: 2,
  value: 12,
  previousValue: 10,
  reason: 'Ajuste por calibración',
  changedBy: 'usr-admin-1',
  changedAt: '2026-09-26T10:00:00Z',
};

describe('ParameterHistoryPageComponent', () => {
  let fixture: ComponentFixture<ParameterHistoryPageComponent>;
  let resource: FakeResource<ParameterHistoryEntry[]>;
  let capturedKey: (() => string) | undefined;

  async function createFixture(state: {
    value?: ParameterHistoryEntry[];
    isLoading?: boolean;
    error?: unknown;
  }): Promise<void> {
    resource = {
      value: (): ParameterHistoryEntry[] | undefined => state.value,
      isLoading: (): boolean => state.isLoading ?? false,
      error: (): unknown => state.error,
      reload: (): boolean => {
        resource.reloadCalls++;
        return true;
      },
      reloadCalls: 0,
    };
    await TestBed.configureTestingModule({
      imports: [ParameterHistoryPageComponent],
      providers: [
        {
          provide: ParameterHistoryService,
          useValue: {
            historyResource: (
              key: () => string,
            ): HttpResourceRef<ParameterHistoryEntry[] | undefined> => {
              capturedKey = key;
              return resource as unknown as HttpResourceRef<ParameterHistoryEntry[] | undefined>;
            },
          },
        },
        provideRouter([]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ParameterHistoryPageComponent);
    fixture.componentRef.setInput('key', 'PAR-13');
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('should query the history of the key from the route and follow its changes', async () => {
    await createFixture({ value: [entry] });
    expect(capturedKey?.()).toBe('PAR-13');

    fixture.componentRef.setInput('key', 'PAR-01');

    expect(capturedKey?.()).toBe('PAR-01');
  });

  it('should render the history entries', async () => {
    await createFixture({ value: [entry] });

    expect(element().textContent).toContain('Ajuste por calibración');
    expect(element().textContent).toContain('PAR-13');
  });

  it('should show the backend message and reload on retry', async () => {
    await createFixture({
      error: new HttpErrorResponse({ status: 404, error: { message: 'Parámetro inexistente' } }),
    });

    expect(element().textContent).toContain('Parámetro inexistente');
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();

    expect(resource.reloadCalls).toBe(1);
  });

  it('should link back to the catalog', async () => {
    await createFixture({ value: [] });

    const back = element().querySelector('a.tpi-back');

    expect(back?.getAttribute('href')).toBe('/admin/parameters');
  });

  it('should list the newest version first and mark it as the one in force', async () => {
    await createFixture({ value: [{ ...entry, version: 1, previousValue: null }, entry] });

    const items = Array.from(element().querySelectorAll('ol.version-list > li'));

    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('v2');
    expect(items[0].textContent).toContain('Vigente');
    expect(items[1].textContent).toContain('v1');
    expect(items[1].textContent).toContain('Valor inicial');
    expect(items[1].textContent).not.toContain('Vigente');
  });

  it('should count the versions in the subtitle', async () => {
    await createFixture({ value: [entry] });

    expect(element().textContent).toContain('1 versión');
  });
});
