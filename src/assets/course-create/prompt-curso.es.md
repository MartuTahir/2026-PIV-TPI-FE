# Prompt: generar un curso completo en JSON

Vas a crear un archivo JSON que describe un curso completo para la plataforma TPI: materia, cursada (cohorte), unidades, secciones, materiales, cuestionarios y desafíos. El archivo se importa tal cual en la plataforma.

## Qué debes devolver

- Devuelve **únicamente** el JSON válido. Nada antes ni después: sin explicaciones, sin comentarios y sin bloques de código Markdown.
- Usa la misma estructura y las mismas claves que la plantilla adjunta `plantilla-curso.es.json`.
- Las claves van en español, tal como aparecen en la plantilla. No las traduzcas ni inventes claves nuevas.

## Reglas

1. **Formato**: `"formato": "tpi.course-create/v1"`, exactamente ese valor.
2. **Fechas**: `AAAA-MM-DD` (por ejemplo `2027-03-01`). Deben existir en el calendario. La `fechaFin` es posterior a la `fechaInicio`. La `inicioInscripcion` no es posterior a la `cierreInscripcion`.
3. **Horas**: `HH:mm` en 24 horas (por ejemplo `19:00`). La `horaFin` es posterior a la `horaInicio`.
4. **Referencias** (`ref`): cortas y únicas en todo el documento, solo letras, números, guion y guion bajo, hasta 32 caracteres. Usa `u1` para unidades, `u1s1` para secciones, `m1` para materiales, `c1` para cuestionarios, `qz1` para preguntas de cuestionario, `d1` para desafíos y `tq1` para preguntas de desafío teórico.
5. **Materiales** (`tipo`): solo `ENLACE`, `VIDEO` o `REPOSITORIO_GITHUB`. Las URL empiezan con `https://`. Un `REPOSITORIO_GITHUB` apunta a un repositorio **público** de `github.com` (`https://github.com/dueño/repo`); los privados no se pueden importar, el docente los agrega después desde la página del curso.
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
13. **Largos máximos**: nombres y títulos hasta 200 caracteres, descripciones hasta 2000, descripciones largas hasta 10000 y enunciados hasta 20000. Las descripciones cortas de la cohorte hasta 150 caracteres.

## Qué necesito de ti

Usa la siguiente descripción del curso para completar el JSON. Si falta algún dato obligatorio, inventa un valor razonable y coherente con la plantilla.

[PEGAR AQUÍ EL PROGRAMA DEL CURSO: materia, objetivos, unidades, temas, materiales, evaluaciones y fechas de la cursada]
