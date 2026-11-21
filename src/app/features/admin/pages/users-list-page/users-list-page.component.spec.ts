import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { GenericButton, GenericPagination } from '@2026-p4-fe/ui';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { API } from '../../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AdminUser } from '../../data-access/admin-users.model';
import { SEARCH_DEBOUNCE_MS, UsersListPageComponent } from './users-list-page.component';

/** User `i` was created on day `i + 1` of January, so a higher index is a newer account. */
function buildUsers(count: number): AdminUser[] {
  return Array.from({ length: count }, (_, i): AdminUser => ({
    id: `u-${i}`,
    publicRef: `ref-${i}`,
    firstNames: `Nombre${i}`,
    lastNames: 'Apellido',
    email: `user${i}@example.com`,
    role: i % 5 === 0 ? 'ADMIN' : 'STUDENT',
    accountStatus: i === 1 ? 'PENDING_EMAIL' : 'ACTIVE',
    createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
  }));
}

function user(id: string, createdAt?: string): AdminUser {
  return {
    id,
    firstNames: id,
    lastNames: 'Test',
    email: `${id}@example.com`,
    role: 'STUDENT',
    accountStatus: 'ACTIVE',
    createdAt,
  };
}

describe('UsersListPageComponent', () => {
  let fixture: ComponentFixture<UsersListPageComponent>;
  let http: HttpTestingController;
  let routerNavigateSpy: MockInstance<Router['navigate']>;
  let routerNavigateByUrlSpy: MockInstance<Router['navigateByUrl']>;
  let canEdit: boolean;
  let deniedCapability: string | null;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const rows = (): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>('tbody tr'));
  /** Entries of the open row menu, which the kit renders in a CDK overlay outside the page. */
  const menuItems = (): HTMLButtonElement[] =>
    Array.from(
      TestBed.inject(OverlayContainer)
        .getContainerElement()
        .querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
  const firstCells = (): string[] =>
    rows().map(row => row.querySelector('.user-name')?.textContent?.trim() ?? '');

  const directoryPage = (req: { url: string }): boolean => req.url === API.users;

  async function load(users: AdminUser[]): Promise<void> {
    http.expectOne(directoryPage).flush({
      items: users,
      page: 0,
      size: 100,
      totalElements: users.length,
      totalPages: 1,
    });
    await fixture.whenStable();
  }

  const isAdmin = signal(true);

  beforeEach(() => {
    canEdit = true;
    deniedCapability = null;
    TestBed.configureTestingModule({
      imports: [UsersListPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => capability !== deniedCapability,
            canEditUser: (): boolean => canEdit,
            canChangeUserRole: (): boolean => canEdit,
            canDeactivateUser: (): boolean => canEdit,
            assignableRoles: (): string[] => ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'],
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    isAdmin.set(true);
    Object.assign(TestBed.inject(TokenStoreService), { isAdmin: () => isAdmin() });
    fixture = TestBed.createComponent(UsersListPageComponent);
    const router = TestBed.inject(Router);
    routerNavigateSpy = vi.spyOn(router, 'navigate');
    routerNavigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
  });

  it('shows the new user button to whoever can manage the whitelist', async () => {
    await load(buildUsers(3));
    expect(host().querySelector('.toolbar-new')).not.toBeNull();
  });

  it('hides the new user button without the manageWhitelist capability', async () => {
    deniedCapability = 'manageWhitelist';
    await load(buildUsers(3));
    expect(host().querySelector('.toolbar-new')).toBeNull();
  });

  it('keeps the new user button for a GESTOR who cannot create users directly', async () => {
    deniedCapability = 'createUsers';
    await load(buildUsers(3));
    expect(host().querySelector('.toolbar-new')).not.toBeNull();
  });

  it('shows one skeleton line per row of a page while the first load is on its way', async () => {
    // The request is still pending (whenStable would wait for it), so render what is there now.
    fixture.detectChanges();

    const busy = host().querySelector('[aria-busy="true"]');
    expect(busy?.querySelectorAll('generic-skeleton').length).toBe(10);
    expect(busy?.querySelector('table')).toBeNull();
    expect(host().querySelector('[role="status"]')?.textContent?.trim()).toBe('Cargando usuarios…');

    await load(buildUsers(3));
    expect(host().querySelector('[aria-busy="true"]')).toBeNull();
    expect(host().querySelector('[role="status"]')?.textContent?.trim()).toBe('3 usuarios');
  });

  it('lists the users in the kit table, named by the screen title', async () => {
    await load(buildUsers(3));
    const table = host().querySelector('generic-table table');
    expect(table).not.toBeNull();
    expect(table?.querySelector('caption')?.textContent?.trim()).toBe('Usuarios');
    expect(
      Array.from(table?.querySelectorAll('thead th') ?? []).map(th => th.textContent?.trim()),
    ).toEqual(['Usuario', 'Rol', 'Estado', 'Alta', 'Acciones']);
  });

  it('renders one page of 10 rows out of 25 users', async () => {
    await load(buildUsers(25));
    expect(rows().length).toBe(10);
    expect(host().textContent).toContain('25 usuarios');
  });

  it('shows the pager with its summary even when all users fit in one page', async () => {
    await load(buildUsers(10));
    expect(rows().length).toBe(10);
    expect(host().querySelector('generic-pagination')).not.toBeNull();
    const summary = host().querySelector('.tpi-pager-summary')?.textContent ?? '';
    expect(summary.replace(/\s+/g, ' ').trim()).toBe('Mostrando 1–10 de 10 usuarios');
  });

  it('shows the pager once there are 11 users', async () => {
    await load(buildUsers(11));
    expect(rows().length).toBe(10);
    expect(host().querySelector('generic-pagination')).not.toBeNull();
  });

  it('filters by role', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('role', 'ADMIN');
    await fixture.whenStable();
    expect(rows().length).toBe(5);
  });

  it('filters by several roles at once', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('role', 'ADMIN');
    await fixture.whenStable();
    expect(rows().length).toBe(5);
    fixture.componentRef.setInput('role', 'ADMIN,STUDENT');
    await fixture.whenStable();
    const summary = host().querySelector('.tpi-pager-summary')?.textContent ?? '';
    expect(summary.replace(/\s+/g, ' ').trim()).toBe('Mostrando 1–10 de 25 usuarios');
  });

  it('sizes the filter controls and buttons alike: kit fields and md buttons', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('role', 'ADMIN');
    await fixture.whenStable();

    expect(
      Array.from(host().querySelectorAll('.toolbar .dropdown-trigger')).every(trigger =>
        trigger.classList.contains('tpi-control'),
      ),
    ).toBe(true);
    const sizes = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .filter(button => (button.nativeElement as HTMLElement).closest('.toolbar'))
      .map(button => (button.componentInstance as GenericButton).size());
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every(size => size === 'md')).toBe(true);
  });

  it('drops ADMIN from the URL filter for someone who cannot see administrators', async () => {
    isAdmin.set(false);
    await load(buildUsers(25));
    fixture.componentRef.setInput('role', 'ADMIN');
    await fixture.whenStable();
    // The select does not offer ADMIN, so the filter is empty and nothing hides the other users.
    expect(
      (fixture.componentInstance as unknown as { roleFilter: () => string[] }).roleFilter(),
    ).toEqual([]);
    expect(rows().length).toBe(10);
  });

  it('ignores unknown role values from the URL', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('role', 'FOO,ADMIN');
    await fixture.whenStable();
    expect(rows().length).toBe(5);
    // Five results fit in one page: the pager still tells how many there are.
    const summary = host().querySelector('.tpi-pager-summary')?.textContent ?? '';
    expect(summary.replace(/\s+/g, ' ').trim()).toBe('Mostrando 1–5 de 5 usuarios');
  });

  it('ignores unknown status values from the URL', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('status', 'BOGUS,PENDING_EMAIL');
    await fixture.whenStable();
    expect(rows().length).toBe(1);
  });

  it('shows the translated status label', async () => {
    await load(buildUsers(25));
    fixture.componentRef.setInput('status', 'PENDING_EMAIL');
    await fixture.whenStable();
    expect(rows().length).toBe(1);
    expect(rows()[0].textContent).toContain('Pendiente de email');
  });

  it('offers a retry when loading fails', async () => {
    const request = http.expectOne(directoryPage);
    // The callout below is the only message: the request asks for no global toast.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    const text = host().textContent ?? '';
    expect(text).toContain('No pudimos cargar los usuarios');
    expect(text).toContain('Reintentar');
  });

  it('keeps the name as a real link to the profile, beside the mini profile trigger', async () => {
    await load(buildUsers(25));
    const card = rows()[0].querySelector('app-user-mini-profile');
    const link = card?.querySelector<HTMLAnchorElement>('a.user-link');
    // The email shares the link, below the name.
    expect(link?.querySelector('.user-name')?.textContent?.trim()).toBe('Nombre24 Apellido');
    expect(link?.getAttribute('href')).toBe('/profile/public/ref-24');
    // A link inside the popover's trigger button would be invalid markup.
    expect(card?.querySelector('.tpi-popover-trigger a')).toBeNull();
  });

  it('opens account access inside the active organization from the user list', async () => {
    await load(buildUsers(5));
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/o/tup/admin/users');
    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    menuItems()
      .find(item => item.textContent?.trim() === 'Permisos de la cuenta')
      ?.click();

    expect(routerNavigateByUrlSpy).toHaveBeenCalledWith('/o/tup/admin/users/u-4/access');
  });

  describe('profile photos', () => {
    /** Image loader the test controls: an url containing "expired" fails, any other one loads. */
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(url: string) {
        queueMicrotask(() => (url.includes('expired') ? this.onerror?.() : this.onload?.()));
      }
    }
    const photoOf = (row: HTMLElement): string | null | undefined =>
      row.querySelector<HTMLImageElement>('generic-avatar img')?.getAttribute('src');
    const hasInitials = (row: HTMLElement): boolean =>
      row.querySelector('generic-avatar .tpi-initials') !== null;
    const settle = async (): Promise<void> => {
      await Promise.resolve();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    beforeEach(() => {
      vi.stubGlobal('Image', FakeImage);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('shows the photo of an account that has one and the initials of one that does not', async () => {
      const users = buildUsers(25);
      users[24] = { ...users[24], avatarUrl: 'https://storage/avatar-24.png' };
      await load(users);
      await settle();
      expect(photoOf(rows()[0])).toBe('https://storage/avatar-24.png');
      expect(photoOf(rows()[1])).toBeUndefined();
      expect(hasInitials(rows()[1])).toBe(true);
    });

    it('treats a null avatarUrl, as the API sends it, like an account without a photo', async () => {
      const users = buildUsers(25);
      users[24] = { ...users[24], avatarUrl: null };
      await load(users);
      await settle();
      expect(photoOf(rows()[0])).toBeUndefined();
      expect(hasInitials(rows()[0])).toBe(true);
    });

    it('shows the initials, never a broken image, for a photo that fails to load', async () => {
      const users = buildUsers(25);
      users[24] = { ...users[24], avatarUrl: 'https://storage/expired.png' };
      await load(users);
      await settle();
      expect(photoOf(rows()[0])).toBeUndefined();
      expect(hasInitials(rows()[0])).toBe(true);
    });

    it('shows the renewed photo of an account whose previous url had expired', async () => {
      const users = buildUsers(25);
      users[24] = { ...users[24], avatarUrl: 'https://storage/expired.png' };
      await load(users);
      await settle();
      expect(hasInitials(rows()[0])).toBe(true);

      // A reload (a role change, a deletion) brings a fresh presigned url for the same account.
      (fixture.componentInstance as unknown as { users: { reload(): boolean } }).users.reload();
      TestBed.tick();
      // The service answers with a new list, not the same array: only then does the page see it.
      users[24] = { ...users[24], avatarUrl: 'https://storage/fresh.png' };
      await load([...users]);
      await settle();

      expect(photoOf(rows()[0])).toBe('https://storage/fresh.png');
    });
  });

  it('puts the email below the name in the user cell, with the full address as a tooltip', async () => {
    await load(buildUsers(25));
    const email = rows()[0].querySelector<HTMLElement>('.email');
    expect(email?.textContent?.trim()).toBe('user24@example.com');
    expect(email?.getAttribute('title')).toBe('user24@example.com');
    expect(email?.closest('td')?.querySelector('.user-name')).not.toBeNull();
  });

  it('says which rows are on screen, left of the page numbers', async () => {
    await load(buildUsers(25));
    const summary = host().querySelector('.tpi-pager-summary')?.textContent ?? '';
    expect(summary.replace(/\s+/g, ' ').trim()).toBe('Mostrando 1–10 de 25 usuarios');
  });

  describe('rows per page', () => {
    // The page-size picker is a generic-select (kit 0.19), not a native <select>: drive the pager itself.
    const pager = (): GenericPagination =>
      fixture.debugElement.query(By.directive(GenericPagination))
        .componentInstance as GenericPagination;
    const pick = async (size: string): Promise<void> => {
      // The real pager sequence: the picked option goes through pickPageSize.
      pager().pickPageSize(size);
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const summary = (): string =>
      (host().querySelector('.tpi-pager-summary')?.textContent ?? '').replace(/\s+/g, ' ').trim();

    it('offers 10, 20 and 50 rows with 10 selected', async () => {
      await load(buildUsers(25));
      expect(
        pager()
          .sizeOptions()
          .map(option => option.value),
      ).toEqual(['10', '20', '50', 'custom']);
      expect(pager().pageSize()).toBe(10);
    });

    it('shows more rows when the URL asks for a bigger size', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('size', '20');
      await fixture.whenStable();
      expect(rows().length).toBe(20);
      expect(summary()).toBe('Mostrando 1–20 de 25 usuarios');
    });

    it('accepts a typed size like 7', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('size', '7');
      await fixture.whenStable();
      expect(rows().length).toBe(7);
    });

    it.each(['0', '101', '2.5', 'abc'])('ignores the invalid size %s', async size => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('size', size);
      await fixture.whenStable();
      expect(rows().length).toBe(10);
    });

    it('writes the picked size to the URL, and nothing for the default one', async () => {
      await load(buildUsers(25));
      await pick('20');
      expect(routerNavigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({ queryParams: { size: '20', page: null } }),
      );
      fixture.componentRef.setInput('size', '20');
      await fixture.whenStable();
      await pick('10');
      expect(routerNavigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({ queryParams: { size: null, page: null } }),
      );
    });

    it('shows one skeleton row per row of the chosen size while loading', async () => {
      fixture.componentRef.setInput('size', '20');
      fixture.detectChanges();
      expect(host().querySelectorAll('.table-skeleton generic-skeleton').length).toBe(20);
      await load(buildUsers(3));
    });

    it('returns to the first page when the size changes', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('page', '3');
      await fixture.whenStable();
      expect(rows().length).toBe(5);
      await pick('20');
      expect(summary()).toMatch(/^Mostrando 1–/);
    });
  });

  it('names the actions button of each row after its user', async () => {
    await load(buildUsers(25));
    const button = rows()[0].querySelector('generic-dropdown button');
    expect(button?.getAttribute('aria-label')).toContain('Acciones para Nombre24 Apellido');
  });

  it('keeps the only h1 out of sight, since the tab already names the page', async () => {
    await load(buildUsers(5));
    const titles = Array.from(host().querySelectorAll('generic-title'));
    expect(titles.length).toBe(1);
    expect(titles[0].closest('.visually-hidden')).not.toBeNull();
  });

  it('offers profile and readable access without mutation actions for a user the session cannot edit', async () => {
    canEdit = false;
    await load(buildUsers(5));
    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    const items = menuItems().map(item => item.textContent?.trim());
    expect(items).toEqual(['Ver perfil', 'Permisos de la cuenta']);
  });

  it('offers profile, role and delete in the menu of a user the session can edit', async () => {
    await load(buildUsers(5));
    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    const items = menuItems().map(item => item.textContent?.trim());
    expect(items).toEqual(['Ver perfil', 'Permisos de la cuenta', 'Cambiar rol', 'Eliminar']);
  });

  it('opens the delete confirmation as a modal over the list', async () => {
    await load(buildUsers(5));
    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    menuItems()
      .find(item => item.textContent?.trim() === 'Eliminar')
      ?.click();
    fixture.detectChanges();

    const dialog = host().querySelector('app-user-delete-dialog [role="dialog"]');
    expect(dialog?.textContent).toContain('Eliminar usuario');
    expect(dialog?.textContent).toContain('user4@example.com');
    expect(rows().length).toBe(5);
  });

  it('opens the new-admin form in a drawer and swaps it for a role drawer', async () => {
    await load(buildUsers(5));
    Array.from(host().querySelectorAll<HTMLButtonElement>('.toolbar-new button'))[0]?.click();
    fixture.detectChanges();

    const panel = (): Element | null => host().querySelector('generic-drawer');
    expect(host().querySelector('app-user-create-page generic-drawer')).not.toBeNull();
    expect(panel()?.textContent).toContain('Enviar invitación');
    // The table keeps its full width: nothing is laid out beside it any more.
    expect(host().querySelector('aside.side-panel-area')).toBeNull();

    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    menuItems()
      .find(item => item.textContent?.trim() === 'Cambiar rol')
      ?.click();
    fixture.detectChanges();
    expect(host().querySelector('app-user-create-page')).toBeNull();
    expect(host().querySelector('app-user-role-page generic-drawer')).not.toBeNull();
  });

  it('opens the role drawer over the table with the current role preselected', async () => {
    await load(buildUsers(5));
    rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    menuItems()
      .find(item => item.textContent?.trim() === 'Cambiar rol')
      ?.click();
    fixture.detectChanges();

    const panel = host().querySelector('generic-drawer');
    expect(panel?.textContent).toContain('Nombre4 Apellido');
    expect(panel?.querySelector('input[type="radio"]:checked')).not.toBeNull();
    // The table marks the row whose role is open, for sight and for assistive technology.
    expect(rows()[0].getAttribute('aria-current')).toBe('true');
    expect(rows()[0].classList.contains('tpi-row-selected')).toBe(true);
    expect(rows()[1].getAttribute('aria-current')).toBeNull();

    const close = panel?.querySelector<HTMLButtonElement>('[aria-label="Cerrar panel de rol"]');
    expect(close).not.toBeNull();
    close?.click();
    fixture.detectChanges();
    expect(host().querySelector('generic-drawer')).toBeNull();
  });

  it('returns the focus to the row menu button when the role drawer closes', async () => {
    await load(buildUsers(5));
    const menuButton = rows()[0].querySelector<HTMLButtonElement>('generic-dropdown button');
    menuButton?.click();
    fixture.detectChanges();
    menuItems()
      .find(item => item.textContent?.trim() === 'Cambiar rol')
      ?.click();
    fixture.detectChanges();

    host()
      .querySelector<HTMLButtonElement>('generic-drawer [aria-label="Cerrar panel de rol"]')
      ?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(menuButton);
  });

  describe('sorting', () => {
    const sortSelect = (): HTMLSelectElement =>
      host().querySelector<HTMLSelectElement>('.toolbar-sort select')!;
    const selectedSortLabel = (): string =>
      sortSelect().selectedOptions[0]?.textContent?.trim() ?? '';

    it('lists the newest accounts first by default and says so in the sort control', async () => {
      await load(buildUsers(25));
      expect(firstCells()[0]).toContain('Nombre24');
      expect(sortSelect().value).toBe('createdAt:desc');
      expect(selectedSortLabel()).toBe('Alta: más recientes primero');
      // The headers only get the page on screen, so none of them claims to sort the list.
      expect(host().querySelectorAll('th[aria-sort]').length).toBe(0);
      expect(host().querySelectorAll('thead th button').length).toBe(0);
    });

    it('sorts by name when the route asks for it', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('sort', 'name');
      fixture.componentRef.setInput('dir', 'asc');
      await fixture.whenStable();
      expect(firstCells()[0]).toContain('Nombre0');
      expect(sortSelect().value).toBe('name:asc');
      expect(selectedSortLabel()).toBe('Usuario: de la A a la Z');
    });

    it('offers every column in both directions', async () => {
      await load(buildUsers(3));
      expect(Array.from(sortSelect().options).map(option => option.value)).toEqual([
        'createdAt:desc',
        'createdAt:asc',
        'name:asc',
        'name:desc',
        'email:asc',
        'email:desc',
        'role:asc',
        'role:desc',
        'status:asc',
        'status:desc',
      ]);
    });

    it('writes the picked order to the URL and returns to the first page', async () => {
      await load(buildUsers(25));
      const select = sortSelect();

      select.value = 'email:desc';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expect(routerNavigateSpy).toHaveBeenCalledTimes(1);
      const [url, patch] = routerNavigateSpy.mock.calls[0];
      expect(url).toEqual([]);
      expect(patch?.queryParams).toEqual({ sort: 'email', dir: 'desc', page: null });
    });

    it('omits the defaults from the URL when the ADMIN goes back to the default order', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('sort', 'name');
      await fixture.whenStable();
      const select = sortSelect();

      select.value = 'createdAt:desc';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      const [, patch] = routerNavigateSpy.mock.calls[0];
      expect(patch?.queryParams).toEqual({ sort: null, dir: null, page: null });
    });

    it('does not navigate when the picked order is already in effect', async () => {
      await load(buildUsers(25));
      const select = sortSelect();

      select.value = 'createdAt:desc';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expect(routerNavigateSpy).not.toHaveBeenCalled();
    });

    it('puts the accounts without a creation date last in both directions', async () => {
      await load([user('a', '2026-01-01T00:00:00Z'), user('b'), user('c', '2026-02-01T00:00:00Z')]);
      expect(firstCells().map(text => text.charAt(0))).toEqual(['c', 'a', 'b']);

      fixture.componentRef.setInput('dir', 'asc');
      await fixture.whenStable();
      expect(firstCells().map(text => text.charAt(0))).toEqual(['a', 'c', 'b']);
    });

    it('sorts by role following the filter order when asked', async () => {
      const student = { ...user('st', '2026-01-01T00:00:00Z'), role: 'STUDENT' as const };
      const admin = { ...user('ad', '2026-02-01T00:00:00Z'), role: 'ADMIN' as const };
      await load([student, admin]);
      fixture.componentRef.setInput('sort', 'role');
      fixture.componentRef.setInput('dir', 'asc');
      await fixture.whenStable();
      expect(firstCells()).toEqual(['st Test', 'ad Test']);
    });

    it('sorts by email ascending when asked', async () => {
      await load([user('b'), user('a')]);
      fixture.componentRef.setInput('sort', 'email');
      fixture.componentRef.setInput('dir', 'asc');
      await fixture.whenStable();
      expect(firstCells()).toEqual(['a Test', 'b Test']);
    });
  });

  describe('search field', () => {
    const searchInput = (): HTMLInputElement =>
      host().querySelector<HTMLInputElement>('generic-search-field input')!;
    const clearButton = (): HTMLButtonElement =>
      host().querySelector<HTMLButtonElement>('.toolbar-clear button')!;
    const pageRows = (): number => rows().length;

    /** Types a value into the search box as the ADMIN would, field event included. */
    function type(text: string): void {
      const input = searchInput();
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    afterEach(() => {
      vi.useRealTimers();
    });

    it('filters the table on every keystroke without touching the URL', async () => {
      await load(buildUsers(25));

      // WHEN: the ADMIN types "Nombre2"
      type('Nombre2');

      // THEN: the list is already narrowed to the six "Nombre2*" rows, the URL is untouched
      expect(searchInput().value).toBe('Nombre2');
      expect(pageRows()).toBe(6);
      expect(routerNavigateSpy).not.toHaveBeenCalled();
    });

    it('keeps what is being typed even if a resolved navigation carries an older query', async () => {
      // GIVEN: a first search was applied, so the URL is about to carry "Nom"
      await load(buildUsers(25));
      vi.useFakeTimers();
      type('Nom');
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
      expect(routerNavigateSpy).toHaveBeenCalledTimes(1);

      // WHEN: the ADMIN keeps typing while the URL input still resolves "Nom"
      type('Nombre2');
      fixture.componentRef.setInput('q', 'Nom');
      fixture.detectChanges();

      // THEN: only external URL changes overwrite the box; the debounce never clobbers it
      expect(searchInput().value).toBe('Nombre2');
      expect(pageRows()).toBe(6);
    });

    it('writes the query to the URL once the typing stops', async () => {
      await load(buildUsers(25));
      vi.useFakeTimers();

      // WHEN: the ADMIN types three letters quickly
      type('N');
      type('No');
      type('Nom');
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
      expect(routerNavigateSpy).not.toHaveBeenCalled();

      // THEN: a single navigate lands once the typing pauses
      await vi.advanceTimersByTimeAsync(1);
      expect(routerNavigateSpy).toHaveBeenCalledTimes(1);
      const [url, patch] = routerNavigateSpy.mock.calls[0];
      expect(url).toEqual([]);
      expect(patch?.queryParams).toEqual({ q: 'Nom', page: null });
    });

    it('returns to the first page as soon as the query changes', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('page', '2');
      await fixture.whenStable();
      vi.useFakeTimers();
      expect(pageRows()).toBe(10);

      // WHEN: the ADMIN types a query broad enough to fill page one
      type('Nombre1');

      // THEN: the page resets locally before the debounce, so page one is shown at once
      expect(pageRows()).toBe(10);
      expect(firstCells()[0]).toContain('Nombre19');
    });

    it('removes q from the URL when an applied query is cleared', async () => {
      await load(buildUsers(25));
      fixture.componentRef.setInput('q', 'abc');
      await fixture.whenStable();
      vi.useFakeTimers();
      type('');
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

      expect(routerNavigateSpy).toHaveBeenCalledTimes(1);
      expect(routerNavigateSpy.mock.calls[0][1]?.queryParams).toEqual({ q: null, page: null });
      expect(pageRows()).toBe(10);
    });

    it('drops the pending search when the ADMIN clears the filters before the debounce', async () => {
      await load(buildUsers(25));
      vi.useFakeTimers();

      // WHEN: the ADMIN types and clears the filters before the 350 ms pass
      type('abc');
      clearButton().click();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

      // THEN: the pending search never fires; only the clear navigation happens
      expect(routerNavigateSpy).toHaveBeenCalledTimes(1);
      expect(routerNavigateSpy.mock.calls[0][1]?.queryParams).toEqual({
        q: null,
        role: null,
        status: null,
        page: null,
      });
      expect(searchInput().value).toBe('');
      expect(pageRows()).toBe(10);
    });

    it('does not navigate when the typed query is unchanged', async () => {
      await load(buildUsers(25));
      vi.useFakeTimers();

      // WHEN: the ADMIN types spaces only, so the applied query stays empty
      type('   ');
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

      // THEN: nothing to apply, no navigation
      expect(routerNavigateSpy).not.toHaveBeenCalled();
    });

    it('does not navigate after the page is unmounted mid-typing', async () => {
      await load(buildUsers(25));
      vi.useFakeTimers();
      type('ab');

      // WHEN: the ADMIN leaves before the debounce fires
      fixture.destroy();
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

      // THEN: no stale navigation happens
      expect(routerNavigateSpy).not.toHaveBeenCalled();
    });

    it('matches full names without looking at the case', async () => {
      await load(buildUsers(25));

      // WHEN: the ADMIN types a name in a different case
      type('nombre2');

      // THEN: the lower-cased filter still finds every "Nombre2*" row
      expect(pageRows()).toBe(6);
      expect(firstCells().some(text => text.includes('Nombre2'))).toBe(true);
    });

    it('trims surrounding spaces before filtering', async () => {
      await load(buildUsers(25));

      // WHEN: the ADMIN searches with accidental leading/trailing spaces
      type('  Nombre2  ');

      // THEN: the spaces are padding, the query still matches
      expect(pageRows()).toBe(6);
    });

    it('finds users by their whole email address', async () => {
      await load(buildUsers(25));

      // WHEN: the ADMIN searches for an exact email
      type('user3@example.com');

      // THEN: exactly one row remains and it is that account
      expect(pageRows()).toBe(1);
      expect(rows()[0].textContent).toContain('user3@example.com');
    });

    it('returns no rows when nothing matches, keeping the URL untouched', async () => {
      await load(buildUsers(25));

      // WHEN: a query without matches is typed
      type('zzz-no-existe');

      // THEN: the table is empty and the debounce has not fired yet
      expect(pageRows()).toBe(0);
      expect(routerNavigateSpy).not.toHaveBeenCalled();
    });
  });

  describe('error handling messages (ERR-069)', () => {
    it('shows network connection advice when status is 0', async () => {
      const req = http.expectOne(directoryPage);
      req.error(new ProgressEvent('error'), { status: 0 });
      fixture.detectChanges();
      await fixture.whenStable();

      expect(host().textContent).toContain('No pudimos conectar con el servidor');
    });

    it('shows server failure advice when request fails with 500 ApiError', async () => {
      const req = http.expectOne(directoryPage);
      req.flush(
        { type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'db down' },
        {
          status: 500,
          statusText: 'Internal Server Error',
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
      fixture.detectChanges();
      await fixture.whenStable();

      expect(host().textContent).toContain('El servidor no pudo procesar la solicitud');
    });
  });
});
