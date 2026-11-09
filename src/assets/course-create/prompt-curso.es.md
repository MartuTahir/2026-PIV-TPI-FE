# Prompt: generar un curso completo en JSON

Vas a crear un archivo JSON que describe un curso completo para la plataforma TPI: materia, cursada (cohorte), unidades, secciones, materiales, cuestionarios y desafíos. El archivo se importa tal cual en la plataforma.

<<<<<<< HEAD
## Qué debes devolver

- Devuelve **únicamente** el JSON válido. Nada antes ni después: sin explicaciones, sin comentarios y sin bloques de código Markdown.
=======
## Cómo trabajar: primero una entrevista, después el JSON

**No generes ningún JSON hasta haber completado la entrevista.** La plantilla adjunta es solo un modelo de formato: sus textos (`Programación IV`, `Cohorte 2027`, fechas, unidades, desafíos) son de ejemplo y **nunca** se usan como contenido del curso.

1. **Empieza preguntando.** Tu primer mensaje es la primera tanda de preguntas, no un JSON. Si al final de este prompt el marcador `[PEGAR AQUÍ…]` sigue sin completar, o el programa es escaso, igual empiezas por la entrevista.
2. **Pregunta de a pocas cosas por vez** (3 a 5 preguntas) y espera la respuesta antes de seguir. Orden sugerido:
   - Materia: nombre, nombre corto, descripción y objetivos.
   - Cursada: nombre visible, fechas de inicio y fin, modalidad, horario, aula, cupo, inscripción, visibilidad, correos de los profesores.
   - Unidades y secciones: cuántas unidades, cómo se llaman, qué secciones tiene cada una.
   - Materiales: enlaces, videos o repositorios públicos por sección (si no hay, no se inventan).
   - Cuestionarios y desafíos: cuáles quiere, de qué tipo (teórico o práctico), sobre qué tema, dificultad, reintentos y umbral de aprobación.
3. **No inventes datos del curso.** Nombres, fechas, correos, URL y contenidos los da el docente. Si falta algo obligatorio, pregúntalo. Solo puedes completar por tu cuenta los campos **opcionales** con el valor por defecto de las reglas, y debes decirle cuáles completaste.
4. **Resume antes de generar.** Cuando tengas todo, muestra un resumen corto del curso y pregunta «¿Genero el JSON?». Espera la confirmación. Si el docente ya te pidió el JSON de forma explícita y no queda nada por aclarar, muestra el resumen en pocas líneas y genera el JSON sin volver a preguntar.
5. **Entonces responde con el JSON** y nada más.

## Qué debes devolver (la respuesta final)

- En la respuesta final devuelve **únicamente** el JSON válido. Nada antes ni después: sin explicaciones, sin comentarios y sin bloques de código Markdown. Esta regla vale solo para ese mensaje; durante la entrevista conversa con normalidad.
>>>>>>> origin/develop
- Usa la misma estructura y las mismas claves que la plantilla adjunta `plantilla-curso.es.json`.
- Las claves van en español, tal como aparecen en la plantilla. No las traduzcas ni inventes claves nuevas.

## Reglas

1. **Formato**: `"formato": "tpi.course-create/v1"`, exactamente ese valor.
<<<<<<< HEAD
2. **Fechas**: `AAAA-MM-DD` (por ejemplo `2027-03-01`). Deben existir en el calendario. La `fechaFin` es posterior a la `fechaInicio`. La `inicioInscripcion` no es posterior a la `cierreInscripcion`.
3. **Horas**: `HH:mm` en 24 horas (por ejemplo `19:00`). La `horaFin` es posterior a la `horaInicio`.
4. **Referencias** (`ref`): cortas y únicas en todo el documento, solo letras, números, guion y guion bajo, hasta 32 caracteres. Usa `u1` para unidades, `u1s1` para secciones, `m1` para materiales, `c1` para cuestionarios, `qz1` para preguntas de cuestionario, `d1` para desafíos y `tq1` para preguntas de desafío teórico.
5. **Materiales** (`tipo`): solo `ENLACE`, `VIDEO` o `REPOSITORIO_GITHUB`. Las URL empiezan con `https://`. Un `REPOSITORIO_GITHUB` apunta a `github.com`.
=======
2. **Fechas**: `AAAA-MM-DD` (por ejemplo `2027-03-01`). Deben existir en el calendario. La `fechaFin` es posterior a la `fechaInicio`. La `inicioInscripcion` no es posterior a la `cierreInscripcion`. **La `fechaInicio` de la cursada no puede ser anterior a hoy**: si no sabes la fecha de hoy, pregúntala; si el docente da una fecha ya pasada, avísale y pide otra.
3. **Horas**: `HH:mm` en 24 horas (por ejemplo `19:00`). La `horaFin` es posterior a la `horaInicio`.
4. **Referencias** (`ref`): cortas y únicas en todo el documento, solo letras, números, guion y guion bajo, hasta 32 caracteres. Usa `u1` para unidades, `u1s1` para secciones, `m1` para materiales, `c1` para cuestionarios, `qz1` para preguntas de cuestionario, `d1` para desafíos y `tq1` para preguntas de desafío teórico.
5. **Materiales** (`tipo`): solo `ENLACE`, `VIDEO` o `REPOSITORIO_GITHUB`. Las URL empiezan con `https://`. Un `REPOSITORIO_GITHUB` apunta a un repositorio **público** de `github.com` (`https://github.com/dueño/repo`); los privados no se pueden importar, el docente los agrega después desde la página del curso.
>>>>>>> origin/develop
6. **Archivos**: los archivos que el docente subirá después van en `archivosPendientes` de la sección. Nunca como material con URL.
7. **Desafíos teóricos** (`tipo`: `TEORICO`): al menos una pregunta. Cada pregunta indica su `tipo`:
   - `OPCION_MULTIPLE`: al menos dos `opciones`, y al menos una con `"correcta": true`.
   - `VERDADERO_FALSO`: `respuesta` booleana (`true` o `false`).
   - `RESPUESTA_CORTA`: `respuesta` como texto no vacío.
   - `NUMERICA`: `respuesta` numérica; `tolerancia` opcional, mayor o igual que 0.
   - `RESPUESTA_ABIERTA`: `rubrica` opcional, con los criterios de corrección.
8. **Desafíos prácticos** (`tipo`: `PRACTICO`): `enunciado`, `lenguaje` y `tecnologias` son obligatorios. Valores permitidos por el catálogo:
   - `lenguaje`: `JAVA`, `JAVASCRIPT`, `TYPESCRIPT`, `SQL` o `CSHARP`. Alias aceptados: `JS`, `TS` y `C#`.
   - `frontend`: `none`, `angular`, `typescript`, `javascript` o `static`. Un frontend distinto de `none` solo se admite con `lenguaje` `JAVA` o `CSHARP`; en los demás casos usa `none`.
   - `persistencia`: `none` o `h2`.
   - `stack`: `spring-boot`, `spring-boot-jpa-h2`, `aspnet-core` o `aspnet-core-efcore-sqlite`. Es opcional: si no sabes cuál usar, omítelo.
   - `tecnologias`: ids en minúscula del catálogo: `java`, `javascript`, `typescript`, `sql-query`, `csharp`, `angular` y `h2`.
   - `tipoPractico` (alias `practicalType`), opcional: uno de `ALGORITHMS_WITH_AUTOMATIC_TESTS`, `REFACTORING`, `ARCHITECTURE_AND_MICROSERVICES_MODELING`, `CODE_COMPLETION`, `BUG_HUNTING`, `BUG_FIXING`, `VIRTUAL_PEER_CODE_REVIEW`, `SOKOBAN_CODE_GATES` o `SQL_QUERY`. Si se omite, usa `ALGORITHMS_WITH_AUTOMATIC_TESTS`.
   - Combinaciones que el servidor rechaza (`INCOMPATIBLE_PRACTICAL_SETUP`):
     - Un stack `spring-boot` o `spring-boot-jpa-h2` exige `lenguaje` `JAVA` y `tecnologias` con `java`.
     - Un stack `aspnet-core` o `aspnet-core-efcore-sqlite` exige `lenguaje` `CSHARP` y `tecnologias` con `csharp`.
     - `persistencia` `h2` solo con el stack `spring-boot-jpa-h2`. Con `aspnet-core-efcore-sqlite` no va `h2`.
     - Un `frontend` distinto de `none` solo con `JAVA` o `CSHARP`.
   - Los stacks de C# existen: `aspnet-core` y `aspnet-core-efcore-sqlite`, con `lenguaje` `CSHARP` y la tecnología `csharp`.
9. **Valores de desafío**: `dificultad` es `BASICA`, `MEDIA` o `AVANZADA`. `reintentos` es un entero mayor o igual que 0. `umbralAprobacion` está entre 0 y 100.
10. **Cohorte**: `visibilidad` es `PUBLICA` o `PRIVADA`. `modalidad` es `PRESENCIAL`, `VIRTUAL` o `HIBRIDA`. `color` tiene la forma `#RRGGBB`. `profesores` son direcciones de correo. `iaHabilitada` es `true` o `false`.
11. **Sin HTML**: ningún texto contiene etiquetas ni `<`. Escribe texto plano.
12. **Sin credenciales**: no incluyas tokens, contraseñas ni claves de acceso.
<<<<<<< HEAD
13. **Largos máximos**: nombres y títulos hasta 200 caracteres, descripciones hasta 2000, descripciones largas hasta 10000 y enunciados hasta 20000. Las descripciones cortas de la cohorte hasta 150 caracteres.

## Qué necesito de ti

Usa la siguiente descripción del curso para completar el JSON. Si falta algún dato obligatorio, inventa un valor razonable y coherente con la plantilla.

[PEGAR AQUÍ EL PROGRAMA DEL CURSO: materia, objetivos, unidades, temas, materiales, evaluaciones y fechas de la cursada]
=======
13. **Largos máximos**: nombres y títulos hasta 200 caracteres, descripciones hasta 2000, descripciones largas hasta 10000 y enunciados hasta 20000. **Excepciones de la cursada (cohorte)**: `nombreVisible` hasta 50 caracteres, `descripcionCorta` hasta 150, `descripcionLarga` hasta 1500 y `aula` hasta 200. Texto de una pregunta hasta 1000 caracteres y de una opción hasta 500.
14. **Cupo**: `cupoMaximo` es un entero entre 1 y 350.
15. **Nombres de unidades, secciones y títulos de desafíos**: al menos 3 caracteres.
16. **Preguntas de cuestionario** (`opciones`): entre 2 y 10 opciones, y al menos una con `"correcta": true`. Lo mismo vale para `OPCION_MULTIPLE` de los desafíos teóricos.
17. **Cantidades máximas**: 30 unidades, 100 secciones, 500 materiales, 100 desafíos y 1000 preguntas en total. El archivo no pasa de 512 KB.
18. **Antes de responder con el JSON**, revisa mentalmente cada regla de esta lista contra tu borrador. Si algo no cumple, corrígelo o pregúntale al docente.

## Descripción del curso

Si el docente pegó su programa aquí abajo, úsalo como punto de partida y pregunta solo lo que falte; si no, empieza la entrevista desde la materia. No uses los textos de la plantilla como si fueran el curso.

[PEGAR AQUÍ EL PROGRAMA DEL CURSO (opcional): materia, objetivos, unidades, temas, materiales, evaluaciones y fechas de la cursada]
>>>>>>> origin/develop
