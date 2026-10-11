import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { AdminUser } from '../../../../data-access/admin-users.model';
import { ParameterHistoryPageComponent } from './parameter-history-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
  hasValue?: () => boolean;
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
  let usersResource: FakeResource<AdminUser[]>;
  let capturedKey: (() => string) | undefined;

  async function createFixture(state: {
    value?: ParameterHistoryEntry[];
    isLoading?: boolean;
    error?: unknown;
    users?: AdminUser[];
    usersLoading?: boolean;
    usersError?: unknown;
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
      hasValue: (): boolean => state.value !== undefined,
    };
    usersResource = {
      value: (): AdminUser[] | undefined => state.users,
      isLoading: (): boolean => state.usersLoading ?? false,
      error: (): unknown => state.usersError ?? null,
      reload: (): boolean => true,
      reloadCalls: 0,
      hasValue: (): boolean => state.users !== undefined,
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
            usersDirectoryResource: (): HttpResourceRef<AdminUser[] | undefined> =>
              usersResource as unknown as HttpResourceRef<AdminUser[] | undefined>,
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

  function authorName(): HTMLElement | null {
    return element().querySelector<HTMLElement>('.version-actor strong[tabindex]');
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

  it('should show the previous and the new value with the unit of the parameter', async () => {
    await createFixture({ value: [entry] });

    expect(element().querySelector('.change .before')?.textContent?.trim()).toBe('10 intentos');
    expect(element().querySelector('.change .after')?.textContent?.trim()).toBe('12 intentos');
  });

  it('should show object values as labelled values instead of JSON', async () => {
    await createFixture({
      value: [
        {
          ...entry,
          value: { easy: 100, hard: 500, medium: 250 },
          previousValue: { easy: 80, hard: 400, medium: 200 },
        },
      ],
    });
    fixture.componentRef.setInput('key', 'PAR-01');
    fixture.detectChanges();

    const labels = Array.from(element().querySelectorAll('.change-label'), node =>
      node.textContent?.trim(),
    );
    expect(labels).toEqual(['Fácil', 'Medio', 'Difícil']);
    expect(element().querySelector('.changes')?.textContent).not.toContain('{');
    expect(element().querySelector('pre')).toBeNull();
  });

  it('should show only the initial value for the first version', async () => {
    await createFixture({ value: [{ ...entry, version: 1, previousValue: null }] });

    expect(element().querySelector('.before')).toBeNull();
    expect(element().querySelectorAll('.after').length).toBe(1);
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

  it('should show only the options that changed and name the ones that did not', async () => {
    await createFixture({
      value: [
        {
          ...entry,
          value: { easy: 100, hard: 500, medium: 250 },
          previousValue: { easy: 80, hard: 500, medium: 250 },
        },
      ],
    });
    fixture.componentRef.setInput('key', 'PAR-01');
    fixture.detectChanges();

    expect(element().querySelectorAll('.change').length).toBe(1);
    expect(element().querySelector('.unchanged')?.textContent).toContain('Medio, Difícil');
  });

  it('should count the versions in the subtitle', async () => {
    await createFixture({ value: [entry] });

    expect(element().textContent).toContain('1 versión');
  });

  it('should render the author full name, email and tooltip when found in users directory', async () => {
    await createFixture({
      value: [entry],
      users: [
        {
          id: 'usr-admin-1',
          firstNames: 'Luciano',
          lastNames: 'Paz',
          email: 'lpaz@example.com',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
      ],
    });

    const meta = element().querySelector('.version-actor');
    expect(meta?.textContent).toContain('Luciano Paz');
    expect(meta?.textContent).toContain('(lpaz@example.com)');
    expect(authorName()?.textContent?.trim()).toBe('Luciano Paz');
  });

  describe('author identifier tooltip', () => {
    const adminUser: AdminUser = {
      id: 'usr-admin-1',
      firstNames: 'Luciano',
      lastNames: 'Paz',
      email: 'lpaz@example.com',
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    };

    it('should not rely on the native title attribute, which keyboard and touch cannot reach', async () => {
      await createFixture({ value: [entry], users: [adminUser] });

      expect(authorName()?.hasAttribute('title')).toBe(false);
    });

    it('should keep the identifier hidden until the author is hovered or focused', async () => {
      await createFixture({ value: [entry], users: [adminUser] });

      expect(element().querySelector('[role="tooltip"]')).toBeNull();
      expect(authorName()?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('should show the original identifier when the author name receives keyboard focus', async () => {
      await createFixture({ value: [entry], users: [adminUser] });
      const name = authorName();

      name?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      fixture.detectChanges();

      const tooltip = element().querySelector('[role="tooltip"]');
      expect(name?.getAttribute('tabindex')).toBe('0');
      expect(tooltip?.textContent?.trim()).toBe('usr-admin-1');
      expect(name?.getAttribute('aria-describedby')).toBe(tooltip?.id);
    });

    it('should show the original identifier on mouse hover', async () => {
      await createFixture({ value: [entry], users: [adminUser] });

      element()
        .querySelector('generic-tooltip')
        ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
      fixture.detectChanges();

      expect(element().querySelector('[role="tooltip"]')?.textContent?.trim()).toBe('usr-admin-1');
    });

    it('should hide the identifier again when the focus leaves the author name', async () => {
      await createFixture({ value: [entry], users: [adminUser] });
      const name = authorName();
      name?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      fixture.detectChanges();

      name?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      fixture.detectChanges();

      expect(element().querySelector('[role="tooltip"]')).toBeNull();
      expect(name?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('should keep SYSTEM_SEED apart from SYSTEM in the tooltip', async () => {
      await createFixture({ value: [{ ...entry, changedBy: 'SYSTEM_SEED' }] });

      authorName()?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      fixture.detectChanges();

      expect(authorName()?.textContent?.trim()).toBe('Sistema');
      expect(element().querySelector('[role="tooltip"]')?.textContent?.trim()).toBe('SYSTEM_SEED');
    });
  });

  it('should resolve every author of the history once the users directory arrives', async () => {
    await createFixture({
      value: [entry, { ...entry, version: 1, previousValue: null, changedBy: 'SYSTEM_SEED' }],
      users: [
        {
          id: 'usr-admin-1',
          firstNames: 'Luciano',
          lastNames: 'Paz',
          email: 'lpaz@example.com',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
      ],
    });

    const names = Array.from(element().querySelectorAll('.version-actor strong[tabindex]'), node =>
      node.textContent?.trim(),
    );
    expect(names).toEqual(['Luciano Paz', 'Sistema']);
  });

  it('should fallback to changedBy when author is not in users directory', async () => {
    await createFixture({
      value: [entry],
      users: [],
    });

    const meta = element().querySelector('.version-actor');
    expect(meta?.textContent).toContain('usr-admin-1');
  });

  it('should show a loading label instead of the raw identifier while the directory loads', async () => {
    await createFixture({ value: [entry], users: undefined, usersLoading: true });

    expect(element().querySelector('.version-actor')?.textContent).toContain('Cargando autor…');
    expect(element().querySelector('.version-actor')?.textContent).not.toContain('usr-admin-1');
  });

  it('should keep the author identifier and show no error when the directory fails', async () => {
    await createFixture({
      value: [entry],
      users: undefined,
      usersError: new HttpErrorResponse({ status: 500, error: { message: 'Caída' } }),
    });

    expect(element().querySelector('.version-actor')?.textContent).toContain('usr-admin-1');
    expect(element().querySelector('generic-callout')).toBeNull();
    expect(element().textContent).toContain('Ajuste por calibración');
  });

  it('should display Sistema when changedBy is SYSTEM or SYSTEM_SEED', async () => {
    await createFixture({
      value: [{ ...entry, changedBy: 'SYSTEM_SEED' }],
    });

    const meta = element().querySelector('.version-actor');
    expect(meta?.textContent).toContain('Sistema');
  });
});
