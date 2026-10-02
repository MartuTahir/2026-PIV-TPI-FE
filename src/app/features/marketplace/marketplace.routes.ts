import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';

import { CatalogPageComponent } from './pages/catalog-page/catalog-page.component';
import { AuctionsPageComponent } from './pages/auctions-page/auctions-page.component';
import { OfferDetailPageComponent } from './pages/offer-detail-page/offer-detail-page.component';
import { InventoryPageComponent } from './pages/inventory-page/inventory-page.component';
import { CatalogManageListPageComponent } from './pages/catalog-manage-list-page/catalog-manage-list-page.component';
import { CatalogManagePageComponent } from './pages/catalog-manage-page/catalog-manage-page.component';
import { PublishOfferPageComponent } from './pages/publish-offer-page/publish-offer-page.component';
import { EditOfferPageComponent } from './pages/edit-offer-page/edit-offer-page.component';

export const MARKETPLACE_ROUTES: Routes = [
  { path: '', component: CatalogPageComponent },
  { path: 'course/:courseId', component: CatalogPageComponent },
  { path: 'auctions', component: AuctionsPageComponent },
  { path: 'offers/:offerId', component: OfferDetailPageComponent },
  { path: 'inventory', component: InventoryPageComponent },
  {
    path: 'manage',
    pathMatch: 'full',
    canMatch: [permissionGuard('manageCourseCatalog')],
    component: CatalogManageListPageComponent,
  },
  { path: 'manage/:courseId', component: CatalogManagePageComponent },
  { path: 'manage/:courseId/publish', component: PublishOfferPageComponent },
  { path: 'manage/:courseId/edit/:offerId', component: EditOfferPageComponent },
];
