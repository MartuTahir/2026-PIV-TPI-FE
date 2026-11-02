import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import type { ApiResponse } from '../../../../core/models';
import {
  sanitizeModularConfig,
  type AvatarModularConfig,
} from '../../../harbor/data-access/avatar-config';
import { applyArchetype } from '../../../harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component';
import { AuthService } from '../../../../core/auth/auth.service';

export interface ProfessorCharacter {
  professorId: string;
  professorName: string;
  avatar: AvatarModularConfig | null;
  dialogues: string[];
}

interface BackendProfessorCharacter {
  professor_id: string;
  professor_name: string;
  avatar: AvatarModularConfig | null;
  dialogues: string[];
}

const PROF_LOCAL_STORAGE_KEY = 'tpi.professor_character.me';

@Injectable({ providedIn: 'root' })
export class ProfessorCharacterService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService, { optional: true });

  getMyCharacter(): Observable<ProfessorCharacter> {
    return this.http
      .get<ApiResponse<BackendProfessorCharacter> | BackendProfessorCharacter>(
        '/api/roadmap/professors/me/character',
      )
      .pipe(
        map(res => this.adapt(res)),
        tap(char => this.saveToLocal(char)),
        catchError(() => of(this.loadFromLocal())),
      );
  }

  saveMyCharacter(
    avatar: AvatarModularConfig,
    dialogues: string[],
  ): Observable<ProfessorCharacter> {
    const local = this.buildLocal(avatar, dialogues);
    this.saveToLocal(local);

    return this.http
      .put<ApiResponse<BackendProfessorCharacter> | BackendProfessorCharacter>(
        '/api/roadmap/professors/me/character',
        {
          avatar,
          dialogues,
        },
      )
      .pipe(
        map(res => this.adapt(res)),
        tap(char => this.saveToLocal(char)),
        catchError(() => of(local)),
      );
  }

  getCourseProfessors(courseId: string): Observable<ProfessorCharacter[]> {
    return this.http
      .get<ApiResponse<BackendProfessorCharacter[]> | BackendProfessorCharacter[]>(
        `/api/roadmap/courses/${courseId}/professors/characters`,
      )
      .pipe(
        map(res => {
          const rawList = Array.isArray(res)
            ? res
            : res &&
                typeof res === 'object' &&
                'data' in res &&
                Array.isArray((res as { data: unknown }).data)
              ? (res as { data: unknown[] }).data
              : [];
          const list = rawList.map(item => this.adapt(item));
          if (list.length > 0) return list;
          return [this.loadFromLocal()];
        }),
        catchError(() => of([this.loadFromLocal()])),
      );
  }

  private resolveProfessorName(candidateName?: string | null): string {
    if (candidateName && !/alumno/i.test(candidateName)) {
      return candidateName;
    }
    const user = this.auth?.currentUser();
    const parts = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
    const isStudent =
      user?.role === 'STUDENT' ||
      /alumno/i.test(parts) ||
      (user?.email ? /alumno/i.test(user.email) : false);

    if (parts.length > 0 && !isStudent) {
      return parts;
    }
    // i18n-exempt: default course mentor name
    return 'Hernán';
  }

  private buildLocal(avatar: AvatarModularConfig | null, dialogues: string[]): ProfessorCharacter {
    const user = this.auth?.currentUser();
    const name = this.resolveProfessorName();
    // i18n-exempt: default greeting template
    const defaultDialogues = dialogues.length > 0 ? dialogues : [`Hola, soy ${name}`];

    return {
      professorId: user?.id ?? 'prof-local',
      professorName: name,
      avatar,
      dialogues: defaultDialogues,
    };
  }

  private loadFromLocal(): ProfessorCharacter {
    try {
      const raw = localStorage.getItem(PROF_LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProfessorCharacter>;
        const user = this.auth?.currentUser();
        const name = this.resolveProfessorName(parsed.professorName);
        // i18n-exempt: default greeting template
        const defaultDialogues = [`Hola, soy ${name}`];
        const dialogues =
          Array.isArray(parsed.dialogues) && parsed.dialogues.length > 0
            ? parsed.dialogues.map(d =>
                /alumno/i.test(d) ? d.replace(/alumno\d*\s*tpi/gi, name) : d,
              )
            : defaultDialogues;

        return {
          professorId: parsed.professorId ?? user?.id ?? 'prof-local',
          professorName: name,
          avatar: parsed.avatar ?? this.fallbackAvatarConfig(),
          dialogues,
        };
      }
    } catch {
      // ignore
    }

    return {
      ...this.buildLocal(this.fallbackAvatarConfig(), []),
    };
  }

  private fallbackAvatarConfig(): AvatarModularConfig {
    return applyArchetype(sanitizeModularConfig(null), 'Mage');
  }

  private saveToLocal(char: ProfessorCharacter): void {
    try {
      localStorage.setItem(PROF_LOCAL_STORAGE_KEY, JSON.stringify(char));
    } catch {
      // ignore
    }
  }

  private adapt(raw: unknown): ProfessorCharacter {
    const rawObj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const item =
      rawObj && 'data' in rawObj && rawObj['data']
        ? (rawObj['data'] as BackendProfessorCharacter)
        : (raw as BackendProfessorCharacter);
    const user = this.auth?.currentUser();
    const name = this.resolveProfessorName(item?.professor_name);

    return {
      professorId: item?.professor_id ?? user?.id ?? 'prof-local',
      professorName: name,
      avatar: item?.avatar ?? null,
      dialogues:
        Array.isArray(item?.dialogues) && item.dialogues.length > 0
          ? item.dialogues
          : [`Hola, soy ${name}`],
    };
  }
}
