# Refused progress section, evidence

These captures show the **student progress** screen of a course (the staff view: the progress of one
student), read by a **cohort manager** whose permission pack does not include
`roadmap.students-progress.read` (_"Progreso de alumnos: ver"_). They were taken against the real
backend through the local dev server (`ng serve --port 4300 --proxy-config proxy.remote.json`), at
1920x1080 in the dark theme, as the same user, on the same course and the same student. The crop
shows the "Tu juego en el curso" card only.

| State                                                       | Evidence                       |
| ----------------------------------------------------------- | ------------------------------ |
| Before: the 403 was drawn as a failure, with a retry button | [Red error blocks](before.png) |
| After: the 403 has its own state, with no retry button      | [Refused blocks](after.png)    |

**Before.** The reads of the level and the map progress answered `403 FORBIDDEN`, and every failed
block was drawn with the same red callout: _"No pudimos cargar esta sección / Probá de nuevo en
unos segundos / Reintentar"_. The retry is useless (the same request answers 403 again) and the
wording blames the service for a permission decision.

**After.** A 403 gets its own state: the block says _"No tenés acceso a esta sección / Está
disponible para el equipo docente del curso."_ and offers no retry. The blocks that do answer (the
economy of the course here) keep drawing their data.

The "before" capture was taken with the label reverted in the working tree and the file restored
right after (verified with `git diff`, clean against the commit); the dev server rebuilt and pushed
the change on its own. The behaviour is covered by `student-progress.view.spec.ts` and
`student-progress-view.component.spec.ts`.
