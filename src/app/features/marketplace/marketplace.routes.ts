import { inject } from '@angular/core';
import { CanMatchFn, Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { PermissionsService } from '../../core/services/permissions.service';

import { CatalogPageComponent } from './pages/catalog-page/catalog-page.component';
import { AuctionsPageComponent } from './pages/auctions-page/auctions-page.component';
import { OfferDetailPageComponent } from './pages/offer-detail-page/offer-detail-page.component';
import { InventoryPageComponent } from './pages/inventory-page/inventory-page.component';
import {
  CatalogManageListPageComponent,
  DEFAULT_HEADING,
  DEFAULT_SUBTITLE,
} from './pages/catalog-manage-list-page/catalog-manage-list-page.component';
import { CatalogManagePageComponent } from './pages/catalog-manage-page/catalog-manage-page.component';
import { PublishOfferPageComponent } from './pages/publish-offer-page/publish-offer-page.component';
import { EditOfferPageComponent } from './pages/edit-offer-page/edit-offer-page.component';

/**
 * Lets `/marketplace` fall through to the next route instead of redirecting:
 * unlike `permissionGuard`, a user without the capability is not sent away,
 * they get the course picker in enter mode (the next `''` route). Reads the
 * shared permission policy, so the roles are not re-checked here.
 */
const canPickCatalogCohort: CanMatchFn = () =>
  inject(PermissionsService).can('manageCourseCatalog');

export const MARKETPLACE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canMatch: [canPickCatalogCohort],
    component: CatalogManageListPageComponent,
    data: {
      heading: 'Mercado',
      subtitle: 'Elegí una cohorte para abrir y gestionar su vitrina de recompensas.',
    },
  },
  {
    path: '',
    pathMatch: 'full',
    component: CatalogManageListPageComponent,
    data: {
      mode: 'enter',
      heading: 'Mercado',
      subtitle: 'Elegí un curso para entrar a su mercado: vitrina, subastas y metas colaborativas.',
    },
  },
  { path: 'course/:courseId', component: CatalogPageComponent },
  { path: 'auctions', component: AuctionsPageComponent },
  { path: 'offers/:offerId', component: OfferDetailPageComponent },
  { path: 'inventory', component: InventoryPageComponent },
  {
    path: 'manage',
    pathMatch: 'full',
    canMatch: [permissionGuard('manageCourseCatalog')],
    component: CatalogManageListPageComponent,
    data: { heading: DEFAULT_HEADING, subtitle: DEFAULT_SUBTITLE },
  },
  { path: 'manage/:courseId', component: CatalogManagePageComponent },
  { path: 'manage/:courseId/publish', component: PublishOfferPageComponent },
  { path: 'manage/:courseId/edit/:offerId', component: EditOfferPageComponent },
];
