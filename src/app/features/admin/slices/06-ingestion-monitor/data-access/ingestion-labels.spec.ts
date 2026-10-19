import { eventLabel, sourceLabel } from './ingestion-labels';

describe('ingestion-labels', () => {
  it('sourceLabel_knownTeam_returnsTheSpanishName', () => {
    expect(sourceLabel('T03')).toBe('Desafíos');
  });

  it('sourceLabel_unknownTeam_keepsTheCode', () => {
    expect(sourceLabel('T99')).toBe('T99');
  });

  it('eventLabel_knownType_returnsTheSpanishName', () => {
    expect(eventLabel('CHALLENGE_COMPLETED')).toBe('Desafío completado');
    expect(eventLabel('COURSE_MATERIAL_PUBLISHED')).toBe('Material de curso publicado');
    expect(eventLabel('COURSE_MATERIAL_RETIRED')).toBe('Material de curso retirado');
    expect(eventLabel('COHORT_INVITATIONS_REQUESTED')).toBe('Invitaciones a cohorte solicitadas');
    expect(eventLabel('STUDENT_ENROLLED')).toBe('Alumno inscripto');
    expect(eventLabel('ATTEMPT_EXPIRED')).toBe('Intento expirado');
    expect(eventLabel('PROFESSOR_ASSIGNED')).toBe('Profesor asignado');
    expect(eventLabel('ATTEMPT_CANCELED')).toBe('Intento cancelado');
    expect(eventLabel('ATTEMPT_STARTED')).toBe('Intento iniciado');
  });

  it('eventLabel_unknownType_humanizesFallbackInsteadOfRawEnum', () => {
    expect(eventLabel('V2_EVENT__NEW')).toBe('V2 evento nuevo');
    expect(eventLabel('UNKNOWN_NEW_EVENT')).toBe('Desconocido nuevo evento');
  });

  it('labels_codeNamedLikeAPrototypeMember_handlesSafely', () => {
    expect(eventLabel('toString')).toBe('To string');
    expect(sourceLabel('constructor')).toBe('constructor');
  });

  it('sourceLabel_T07_usesTheNameTheReportBuilderUsesToo', () => {
    expect(sourceLabel('T07')).toBe('Evaluación con IA');
  });
});
