import { Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';
import { BadgesDataPort } from './badges-data.port';
import {
  BadgeCatalog,
  NewBadge,
  StudentBadge,
  StudentBadges,
  describeBadge,
} from './badges.models';
import { catalogBadgesSeed } from '../mocks/badges.seed';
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

  getStudentBadges(_courseCohortId: string, _studentId: string): Observable<StudentBadges> {
    const pending: StudentBadge[] = this.catalog.map(b => ({
      badgeId: b.badgeId,
      code: b.code,
      name: b.name,
      description: b.description,
      type: b.type,
      criterion: b.criterion,
      valueCriterion: b.valueCriterion,
      nodeId: b.nodeId,
      grantedIn: undefined,
    }));
    return of({ earned: [], pending }).pipe(delay(300));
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
