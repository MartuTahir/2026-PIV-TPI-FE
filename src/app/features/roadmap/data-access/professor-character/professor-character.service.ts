import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import type { ApiResponse } from '../../../../core/models';
import {
  readModularConfig,
  type AvatarModularConfig,
} from '../../../harbor/data-access/avatar-config';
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
      .get<ApiResponse<BackendProfessorCharacter>>('/api/roadmap/professors/me/character')
      .pipe(
        map(res => this.adapt(res.data)),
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
      .put<ApiResponse<BackendProfessorCharacter>>('/api/roadmap/professors/me/character', {
        avatar,
        dialogues,
      })
      .pipe(
        map(res => this.adapt(res.data)),
        tap(char => this.saveToLocal(char)),
        catchError(() => of(local)),
      );
  }

  getCourseProfessors(courseId: string): Observable<ProfessorCharacter[]> {
    return this.http
      .get<ApiResponse<BackendProfessorCharacter[]>>(
        `/api/roadmap/courses/${courseId}/professors/characters`,
      )
      .pipe(
        map(res => {
          const list = (res.data || []).map(item => this.adapt(item));
          if (list.length > 0) return list;
          return [this.loadFromLocal()];
        }),
        catchError(() => of([this.loadFromLocal()])),
      );
  }

  private buildLocal(avatar: AvatarModularConfig | null, dialogues: string[]): ProfessorCharacter {
    const user = this.auth?.currentUser();
    const parts = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
    const userPrefix = user?.email ? user.email.split('@')[0] : '';
    const name = parts.length > 0 ? parts : userPrefix.length > 0 ? userPrefix : 'Profesor';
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
        const parts = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
        const userPrefix = user?.email ? user.email.split('@')[0] : '';
        const defaultName =
          parts.length > 0 ? parts : userPrefix.length > 0 ? userPrefix : 'Profesor';
        const name = parsed.professorName ?? defaultName;
        // i18n-exempt: default greeting template
        const defaultDialogues = [`Hola, soy ${name}`];

        return {
          professorId: parsed.professorId ?? user?.id ?? 'prof-local',
          professorName: name,
          avatar: parsed.avatar ?? this.fallbackAvatarConfig(),
          dialogues:
            Array.isArray(parsed.dialogues) && parsed.dialogues.length > 0
              ? parsed.dialogues
              : defaultDialogues,
        };
      }
    } catch {
      // ignore
    }

    return {
      ...this.buildLocal(this.fallbackAvatarConfig(), []),
    };
  }

  private fallbackAvatarConfig(): AvatarModularConfig | null {
    try {
      return readModularConfig();
    } catch {
      return null;
    }
  }

  private saveToLocal(char: ProfessorCharacter): void {
    try {
      localStorage.setItem(PROF_LOCAL_STORAGE_KEY, JSON.stringify(char));
    } catch {
      // ignore
    }
  }

  private adapt(raw: BackendProfessorCharacter): ProfessorCharacter {
    return {
      professorId: raw.professor_id,
      professorName: raw.professor_name,
      avatar: raw.avatar,
      dialogues: raw.dialogues || [],
    };
  }
}
