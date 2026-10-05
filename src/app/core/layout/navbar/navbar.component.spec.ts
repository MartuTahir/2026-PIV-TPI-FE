import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { NavbarComponent } from './navbar.component';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { Role } from '../../models/auth.model';
import { provideFakeI18n } from '../../i18n/i18n-testing';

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

  function setup(roles: Role[], dictionary: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        provideFakeI18n(dictionary),
        PermissionsService,
        { provide: TokenStoreService, useValue: stubStore(roles) },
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

  it('takes the item labels from the i18n layer', () => {
    setup(['STUDENT'], { 'navbar.items.dashboard': 'Inicio', 'navbar.items.profile': 'Perfil' });
    const labels = component.items().map(item => item.label);
    expect(labels).toContain('Inicio');
    expect(labels).toContain('Perfil');
    expect(labels).toContain('navbar.items.courses');
  });
});
