import { Pipe, PipeTransform } from '@angular/core';

import { Role } from '../models/auth.model';

const ROLE_LABELS: Record<Role, string> = {
  STUDENT: 'Alumno',
  PROFESSOR: 'Profesor',
  GESTOR: 'Gestor',
  ADMIN: 'Administrador',
};

/**
 * Renders a role id (e.g. `PROFESSOR`) as its Spanish display label.
 * Unknown values are returned unchanged.
 */
@Pipe({ name: 'roleLabel', standalone: true })
export class RoleLabelPipe implements PipeTransform {
  transform(role: string | null | undefined): string {
    if (!role) return '';
    return ROLE_LABELS[role as Role] ?? role;
  }
}
