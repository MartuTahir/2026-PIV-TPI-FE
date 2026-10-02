import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { NavbarComponent } from './navbar.component';
import { NOTIFICATION_EVENT_SOURCE_FACTORY } from '../../../features/notifications/data-access/services/notifications.service';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { Role } from '../../models/auth.model';

/** No real SSE connection is opened in this component-only test. */
class NoopEventSource {
  addEventListener(): void {
    return undefined;
  }
  close(): void {
    return undefined;
  }
}

function stubStore(roles: Role[] = []): {
  roles: () => Role[];
  isAdmin: () => boolean;
  hasAnyRole: (allowed: Role[]) => boolean;
} {
  return {
    roles: (): Role[] => roles,
    isAdmin: (): boolean => roles.includes('ADMIN'),
    hasAnyRole: (allowed: Role[]): boolean => roles.some(role => allowed.includes(role)),
  };
}

describe('NavbarComponent', () => {
  let component: NavbarComponent;
  let fixture: ComponentFixture<NavbarComponent>;

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setup(roles: Role[]): void {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        PermissionsService,
        { provide: TokenStoreService, useValue: stubStore(roles) },
        {
          provide: NOTIFICATION_EVENT_SOURCE_FACTORY,
          useValue: (): EventSource => new NoopEventSource() as unknown as EventSource,
        },
      ],
    });
    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('hides the Admin nav item when user lacks manageUsers capability', () => {
    setup(['STUDENT']);
    const ids = component.items().map(item => item.id);
    expect(ids).not.toContain('/admin');
  });

  it('shows the Admin nav item when user has manageUsers capability (ADMIN)', () => {
    setup(['ADMIN']);
    const ids = component.items().map(item => item.id);
    expect(ids).toContain('/admin');
  });

  it('shows the Admin nav item when user has manageUsers capability (GESTOR)', () => {
    setup(['GESTOR']);
    const ids = component.items().map(item => item.id);
    expect(ids).toContain('/admin');
  });
});
