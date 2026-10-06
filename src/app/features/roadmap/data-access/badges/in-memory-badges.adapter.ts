import { Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';
import { BadgesDataPort } from './badges-data.port';
import { BadgeCatalog, GrantedBadge, NewBadge, describeBadge } from './badges.models';
import { catalogBadgesSeed, earnedBadgesSeed } from '../mocks/badges.seed';
import { GENERIC_ICONS } from '../../ui/badge-icons/generic-icons';

/**
 * Pure in-memory implementation of {@link BadgesDataPort} for specs and offline testing.
 * Starts from the seed (14 system badges) and mutates only in memory without touching localStorage.
 */
@Injectable()
export class InMemoryBadgesAdapter extends BadgesDataPort {
  private catalog: BadgeCatalog[] = catalogBadgesSeed();

  getCatalog(_courseCohortId: string): Observable<BadgeCatalog[]> {
    return of(structuredClone(this.catalog)).pipe(delay(300));
  }

  getEarnedByStudent(studentId: string): Observable<GrantedBadge[]> {
    return of(earnedBadgesSeed(studentId)).pipe(delay(300));
  }

  create(_courseCohortId: string, dto: NewBadge): Observable<BadgeCatalog> {
    const badge: BadgeCatalog = {
      badgeId: `badge-teacher-${Date.now().toString(36)}`,
      code: dto.icon,
      name: dto.name,
      description: describeBadge(dto),
      type: dto.type,
      origin: 'TEACHER',
      pendingIcon: GENERIC_ICONS[dto.icon]?.needsRework ?? false,
      criterion: dto.criterion,
      valueCriterion: dto.valueCriterion,
      nodeId: dto.nodeId,
    };
    this.catalog = [...this.catalog, badge];
    return of(structuredClone(badge)).pipe(delay(300));
  }
}
