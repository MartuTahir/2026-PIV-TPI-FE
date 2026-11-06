# Manual de Usuario de Community (TUP)

Bienvenido al manual oficial de uso de la plataforma de **Comunidad**, el espacio colaborativo de discusión técnica, preguntas y respuestas académicas para las cohortes de la Tecnicatura Universitaria en Programación (TUP).

Este documento detalla todas las funcionalidades, flujos de trabajo e interacciones dentro de la comunidad, organizado según los tres roles de usuario: **Alumno**, **Moderador** y **Docente**.

---

## Tabla de Contenidos

- [Matriz de Roles y Permisos](#matriz-de-roles-y-permisos)
- [1. Rol Alumno (Estudiante)](#1-rol-alumno-estudiante)
  - [1.1 Navegación y Vistas de Exploración](#11-navegación-y-vistas-de-exploración)
  - [1.2 Búsqueda y Filtrado Avanzado](#12-búsqueda-y-filtrado-avanzado)
  - [1.3 Crear Publicaciones (Preguntas y Resoluciones de Desafíos)](#13-crear-publicaciones-preguntas-y-resoluciones-de-desafíos)
  - [1.4 Gestión de Etiquetas (Tags)](#14-gestión-de-etiquetas-tags)
  - [1.5 Subida y Visualización de Archivos Adjuntos](#15-subida-y-visualización-de-archivos-adjuntos)
  - [1.6 Edición y Eliminación de Publicaciones Propias](#16-edición-y-eliminación-de-publicaciones-propias)
  - [1.7 Respuestas y Comentarios en Hilo](#17-respuestas-y-comentarios-en-hilo)
  - [1.8 Sistema de Votación](#18-sistema-de-votación)
  - [1.9 Respuesta Aceptada por el Autor](#19-respuesta-aceptada-por-el-autor)
  - [1.10 Interacción con el Asistente IA (@agente)](#110-interacción-con-el-asistente-ia-agente)
  - [1.11 Reportar Contenido Inapropiado](#111-reportar-contenido-inapropiado)
- [2. Rol Moderador (Estudiante Delegado / Docente)](#2-rol-moderador-estudiante-delegado--docente)
  - [2.1 Acceso a la Bandeja de Moderación](#21-acceso-a-la-bandeja-de-moderación)
  - [2.2 Cola de Reportes y Toma de Decisiones](#22-cola-de-reportes-y-toma-de-decisiones)
  - [2.3 Moderación de Hilos: Duplicados, Bloqueo y Destacados](#23-moderación-de-hilos-duplicados-bloqueo-y-destacados)
  - [2.4 Registro Inmutable de Auditoría](#24-registro-inmutable-de-auditoría)
- [3. Rol Docente (Profesor / Gestor Académico)](#3-rol-docente-profesor--gestor-académico)
  - [3.1 Validación Docente Oficial](#31-validación-docente-oficial)
  - [3.2 Administración y Ciclo de Vida de Foros](#32-administración-y-ciclo-de-vida-de-foros)
  - [3.3 Gestión y Delegación de Moderadores Alumnos](#33-gestión-y-delegación-de-moderadores-alumnos)
- [Glosario de Estados y Badges](#glosario-de-estados-y-badges)

---

## Matriz de Roles y Permisos

| Capacidad / Acción                                  |    Alumno     | Moderador (Delegado) | Docente / Gestor |
| :-------------------------------------------------- | :-----------: | :------------------: | :--------------: |
| Explorar hilos, buscar y filtrar                    |      ✅       |          ✅          |        ✅        |
| Crear preguntas y resoluciones                      |      ✅       |          ✅          |        ✅        |
| Cargar archivos adjuntos (hasta 10, máx. 5 MB)      |      ✅       |          ✅          |        ✅        |
| Responder y comentar en hilos                       |      ✅       |          ✅          |        ✅        |
| Votar publicaciones y respuestas ajenas             |      ✅       |          ✅          |        ✅        |
| Invocar asistencia técnica con `@agente`            |      ✅       |          ✅          |        ✅        |
| Marcar respuesta aceptada (solo autor)              | ✅ _(propia)_ |    ✅ _(propia)_     |  ✅ _(propia)_   |
| Reportar contenido inapropiado o duplicado          |      ✅       |          ✅          |        ✅        |
| Ocultar / Restaurar contenido reportado             |      ❌       |          ✅          |        ✅        |
| Rechazar reportes infundados                        |      ❌       |          ✅          |        ✅        |
| Marcar hilos como duplicados vinculando al canónico |      ❌       |          ✅          |        ✅        |
| Bloquear / Cerrar hilos de discusión                |      ❌       |          ✅          |        ✅        |
| Destacar publicaciones (`Destacada`)                |      ❌       |          ✅          |        ✅        |
| Consultar registro inmutable de Auditoría           |      ❌       |          ✅          |        ✅        |
| **Validar oficialmente con medalla docente**        |      ❌       |          ❌          |        ✅        |
| Crear, ordenar y archivar Foros oficiales           |      ❌       |          ❌          |        ✅        |
| Asignar y revocar Moderadores Alumnos               |      ❌       |          ❌          |        ✅        |

---

## 1. Rol Alumno (Estudiante)

Como estudiante matriculado en la cohorte, disponés de acceso completo para colaborar, formular inquietudes, debatir enfoques de desarrollo y compartir resoluciones.

### 1.1 Navegación y Vistas de Exploración

Al ingresar a `/courses/{cohortId}/community`, encontrás la vista principal organizada en tres sectores:

1. **Cabecera y Hero de Búsqueda**: Barra compacta superior para buscar y filtrar por foro, estado y etiquetas.
2. **Barra Lateral Izquierda**:
   - **Explorar**: Accesos directos a las vistas filtradas del feed:
     - 📥 **Todas**: Listado general ordenado por actividad reciente o popularidad.
     - ⭐ **Destacadas**: Preguntas recomendadas por el cuerpo docente o moderadores por su valor pedagógico.
     - 💬 **Respondidas**: Hilos que ya cuentan con al menos una respuesta comunitaria.
     - ⏳ **Sin respuesta**: Preguntas pendientes de respuesta para colaborar con compañeros.
     - 🏆 **Resoluciones**: Publicaciones vinculadas a ejercicios y desafíos prácticos de la materia.
   - **Foros**: Listado de foros temáticos (`General`, `Trabajo Práctico`, `Consultas Teóricas`, etc.) y foros en modo _Archivado_ (solo lectura).
   - **Etiquetas populares**: Acceso rápido a las tecnologías y conceptos más consultados.
3. **Feed de Publicaciones**: Tarjetas de contenido con puntuación, autor, tiempo relativo, badges de estado, resumen y etiquetas.

![Navegación general, feed y filtros de la comunidad](img/01-navegacion-feed-y-filtros.png)

---

### 1.2 Búsqueda y Filtrado Avanzado

El bloque de búsqueda en el Hero permite localizar rápidamente información previa antes de formular una pregunta repetida:

- **Texto libre (`q`)**: Escribí términos clave (ej. `spring data jpa repository`). La búsqueda evalúa coincidencias en títulos y cuerpos de publicaciones.
- **Selector de Foro**: Filtrá por un foro específico o consultá en "Todos los foros".
- **Selector de Estado**: Filtrá por `Resuelta` (con solución aceptada), `Respondida` o `Sin respuesta`.
- **Filtro Multi-Etiquetas**: Podés seleccionar hasta un máximo de **5 etiquetas simultáneas**. Las etiquetas seleccionadas se diferencian claramente de las disponibles con estilo visual activo y contraste accesible AA.
- **Búsquedas Recientes y Filtros Activos**: Los chips bajo la barra permiten remover filtros individuales con un clic (✕) o utilizar la acción _"Limpiar todo"_.

> [!TIP]
> Antes de publicar una nueva duda, buscá las palabras clave en la barra superior. Es muy probable que un compañero o docente ya haya respondido una consulta similar.

---

### 1.3 Crear Publicaciones (Preguntas y Resoluciones de Desafíos)

Para crear una publicación, hacé clic en el botón **`+ Nueva pregunta`** del feed o utilizá el atajo _"¿Qué duda tenés hoy?"_.

El editor te solicitará:

1. **Tipo de publicación**:
   - **Pregunta**: Para consultas teóricas, dudas de código, librerías, instalación de entornos o errores de compilación/ejecución.
   - **Resolución de Desafío**: Para compartir tu enfoque ante un ejercicio práctico de la materia. Te permitirá vincular directamente el desafío específico de la cohorte.
2. **Foro de destino**: Seleccioná el foro temático adecuado a tu consulta.
3. **Título descriptivo**: Debe tener entre 10 y 255 caracteres, expresando con claridad el problema puntual.
4. **Cuerpo en Markdown**: Explicá el contexto, comportamiento esperado y error obtenido. Disponés de barra de formato con negrita, cursiva, bloques de código, listas, enlaces y citas, además de la pestaña **Previsualizar** para validar la visualización antes de enviar.

![Editor de publicaciones con markdown y zona de adjuntos](img/02-creacion-pregunta-y-adjuntos.png)

---

### 1.4 Gestión de Etiquetas (Tags)

- Toda publicación debe incluir **entre 1 y 5 etiquetas**.
- Podés tipear el nombre del tag y presionar `Enter` o `,`.
- El sistema normaliza automáticamente las etiquetas (convierte a minúsculas, reemplaza espacios por guiones medios y remueve acentos para evitar duplicaciones como `spring-boot` vs `SpringBoot`).

---

### 1.5 Subida y Visualización de Archivos Adjuntos

Podés enriquecer tu consulta adjuntando evidencia y código fuente:

- **Límites**: Hasta un máximo de **10 archivos por publicación**, con un tamaño máximo de **5 MB por archivo**.
- **Extensiones admitidas**: `.java`, `.sql`, `.txt`, `.pdf`, `.json`, `.zip`, `.png`, `.jpg`.
- **Galería interactiva**: Las imágenes (`.png`, `.jpg`) se muestran con vista previa de miniatura en el editor y galería ampliable en el hilo. Los documentos, código y PDFs se presentan como chips interactivos con tamaño legible y botón de descarga directa.

---

### 1.6 Edición y Eliminación de Publicaciones Propias

- **Editar**: Desde el menú de opciones (⋮) de tu propia publicación podés modificar el título, el cuerpo en Markdown y las etiquetas.
- **Eliminar**: Si tu publicación aún no tiene respuestas de terceros, se eliminará por completo. Si ya contiene respuestas o comentarios de la comunidad, el sistema aplica una _eliminación lógica_ preservando el hilo y las respuestas valiosas, reemplazando el cuerpo por el aviso _"Contenido eliminado por el autor"_.

---

### 1.7 Respuestas y Comentarios en Hilo

- **Responder**: Redactá tu solución en la sección _"Sumate a la conversación"_ al pie del hilo. Podés adjuntar archivos complementarios y formatear bloques de código.
- **Comentar**: Para aclaraciones breves sobre una pregunta o una respuesta específica, utilizá el botón **Comentar** en lugar de generar una respuesta completa. Esto mantiene el hilo organizado jerárquicamente.

![Hilo de discusión con interacciones, agente y respuestas](img/03-hilo-interacciones-y-agente.png)

---

### 1.8 Sistema de Votación

- En el margen izquierdo de cada publicación y respuesta disponés de controles de voto vertical:
  - ▲ **Voto positivo**: Indica que la pregunta o respuesta es clara, útil y técnicamente correcta.
  - ▼ **Voto negativo**: Señala contenido poco claro, incompleto o erróneo.
- **Regla de integridad**: **No es posible votar el contenido propio**. Podés retirar tu voto en cualquier momento volviendo a presionar el botón activo.

---

### 1.9 Respuesta Aceptada por el Autor

Si creaste una pregunta y la respuesta de un compañero o docente te resolvió el problema:

1. En la respuesta correspondiente, hacé clic en **`✓ Aceptar como solución`**.
2. La respuesta se destacará inmediatamente con borde y badge verde **`✓ Solución Aceptada por el autor`**.
3. El estado de la pregunta pasará automáticamente a **`✓ Resuelta`** en todos los listados de la comunidad.
4. Solo podés marcar una respuesta aceptada por pregunta. Si cambiás de opinión, podés desmarcarla o elegir otra en cualquier momento.

---

### 1.10 Interacción con el Asistente IA (@agente)

La plataforma cuenta con un asistente inteligente integrado entrenado con el material oficial de la materia.

#### ¿Cómo invocarlo?

Escribí `@agente` en el cuerpo de tu pregunta, respuesta o comentario, o hacé clic en el botón _"Mencionar al agente"_ en el formulario.

#### ¿Qué hace el agente?

- Lee el contexto de tu consulta y busca coincidencias semánticas en la bibliografía y apuntes de la cátedra.
- Emite una **Nota técnica del agente** destacada en color violeta, resumiendo el concepto teórico y **citando con precisión la fuente** (ej. _Unidad 4: Testing, §4.3_).

#### ¿Qué NO hace el agente? (Reglas estrictas)

> [!IMPORTANT]
>
> - **La nota del agente NO cuenta como respuesta:** No suma en el contador de respuestas del hilo (`answersCount: 0` si nadie más respondió).
> - **No puede marcarse como respuesta aceptada:** No compite con los aportes de los alumnos.
> - **No interviene en Resoluciones de Desafíos:** En publicaciones de tipo `Resolución de Desafío`, la mención a `@agente` está deshabilitada para evitar que la IA resuelva automáticamente los ejercicios de código asignados a los alumnos.

---

### 1.11 Reportar Contenido Inapropiado

Si detectás contenido que incumple las pautas de convivencia, spam o preguntas duplicadas:

1. Hacé clic en el enlace **`🚩 Reportar`** ubicado en el encabezado de la pregunta, respuesta o comentario.
2. Seleccioná el motivo:
   - **Spam**: Enlaces publicitarios o mensajes basura.
   - **Ofensivo**: Agresiones, insultos o faltas de respeto.
   - **Duplicado**: Consultas idénticas ya resueltas en otro hilo.
   - **Inapropiado**: Contenido no afín a la materia o contrario a la ética académica.
   - **Otro**: Motivos particulares (requiere justificación en el campo de texto).
3. Hacé clic en **`Enviar reporte`**. El contenido pasará a revisión inmediata del equipo de moderación.

![Modal de reporte de contenido](img/04-modal-reporte-contenido.png)

> [!NOTE]
> El sistema no permite enviar reportes duplicados: si ya reportaste un elemento, verás el aviso _"Ya reportaste este contenido. Está en revisión"_.

---

## 2. Rol Moderador (Estudiante Delegado / Docente)

Los estudiantes designados como moderadores y los docentes cuentan con herramientas para preservar el orden, la calidad técnica y el respeto dentro de la comunidad de la cohorte.

### 2.1 Acceso a la Bandeja de Moderación

- En la barra lateral izquierda, bajo la lista de foros, los moderadores visualizan la sección **Gestión de la Comunidad**.
- Si existen reportes sin resolver, se muestra un badge numérico rojo (ej. `3`).
- El acceso directo conduce a `/courses/{cohortId}/community/moderation`.

![Bandeja de moderación con cola de reportes](img/05-moderacion-cola-de-reportes.png)

---

### 2.2 Cola de Reportes y Toma de Decisiones

La pestaña **Reportes** centraliza las denuncias formuladas por los integrantes de la cohorte:

1. **Filtro de Estado**: Permite conmutar entre `Pendientes`, `Resueltos` y `Rechazados`.
2. **Buscador en Vivo**: Permite filtrar por texto del reporte, autor denunciado o denunciante (con búsqueda debounced).
3. **Acciones de Decisión sobre cada fila**:
   - **Ocultar (`HIDE`)**: Oculta el contenido para toda la cohorte y resuelve todos los reportes pendientes asociados. Requiere ingresar una justificación obligatoria en el modal de decisión.
   - **Rechazar (`DISMISS`)**: Descarta el reporte por considerarlo infundado o un falso positivo. El contenido permanece visible.
   - **Restaurar (`RESTORE`)**: Aplica sobre contenido previamente ocultado para volverlo visible tras una revisión o rectificación.
   - **Ver hilo**: Abre la publicación en contexto para evaluar la situación antes de actuar.

---

### 2.3 Moderación de Hilos: Duplicados, Bloqueo y Destacados

Desde el menú de opciones (⋮) de cualquier publicación en el hilo, un moderador puede aplicar acciones avanzadas:

#### A. Marcar como Duplicada (`DUPLICATE`)

- Cuando una pregunta repite una consulta previa, el moderador selecciona _"Marcar como duplicada"_.
- El sistema despliega un buscador de duplicados para vincular el **hilo canónico original**.
- La publicación pasa al estado `DUPLICADA` y muestra un banner azul superior informando: _"Esta publicación fue marcada como duplicada de: [Título del hilo canónico]"_.

#### B. Bloquear Hilo (`LOCKED`)

- Congela todas las interacciones (se bloquea la emisión de votos, nuevas respuestas y comentarios).
- Utilizado cuando un debate se torna hostil o un hilo concluyó su propósito.

#### C. Cerrar Pregunta (`CLOSED`)

- Impide recibir nuevas respuestas, manteniendo abiertas las interacciones de comentarios y lectura.

#### D. Destacar Publicación (`FEATURE_POST`)

- Concede el badge dorado **`⭐ Destacada`** a consultas o guías sobresalientes elaboradas por la comunidad, mostrándolas en la vista _"Destacadas"_ del menú Explorar.

#### E. Corregir Título y Etiquetas

- Si una pregunta relevante tiene un título vago (ej. _"Ayuda por favor"_) o etiquetas incorrectas, el moderador puede editarlos para mejorar la encontrabilidad de la consulta.

---

### 2.4 Registro Inmutable de Auditoría

La pestaña **Auditoría** brinda transparencia total y previene abusos de poder:

- Registra **todas** las acciones disciplinarias y de moderación ejecutadas en la cohorte.
- Columnas auditadas:
  - **Fecha y hora exacta**.
  - **Moderador interviniente**.
  - **Rol**: `Docente` o `Alumno`.
  - **Por delegación**: Indica con claridad si la acción fue ejercida por un estudiante delegado (`Sí`) o por el cuerpo docente (`No`).
  - **Acción ejecutada**: `Ocultar contenido`, `Marcar duplicado`, `Destacar publicación`, `Rechazar reporte`, etc.
  - **Objetivo**: Enlace directo a la pregunta, respuesta o comentario afectado.
  - **Motivo registrado**: Justificación obligatoria ingresada al momento de la acción.
- Filtros por tipo de acción, por moderador individual y buscador textual.

![Historial inmutable de auditoría de moderación](img/06-moderacion-auditoria-e-historial.png)

---

## 3. Rol Docente (Profesor / Gestor Académico)

El cuerpo docente posee la máxima autoridad académica sobre la comunidad, incorporando facultades exclusivas de validación curricular, administración de foros y gobernanza de moderadores.

### 3.1 Validación Docente Oficial

Además de la respuesta aceptada por el autor, los profesores pueden otorgar el aval oficial de la cátedra a una solución:

1. En cualquier respuesta técnica o resolución de desafío meritoria, el docente visualiza el botón **`🎖 Validar oficialmente`**.
2. Al presionarlo, la respuesta recibe el distintivo con medalla violeta/azul **`🎖 Validada por docente`**.
3. Este sello otorga total certeza y tranquilidad pedagógica al resto de los alumnos sobre la validez de la solución explicada.
4. El docente puede revocar o alternar la validación si la respuesta queda desactualizada.

---

### 3.2 Administración y Ciclo de Vida de Foros

Los docentes gestionan la estructura temática de la cohorte:

- **Crear Foros**: Permite añadir nuevos espacios de debate (ej. _"Foro de Preparación para el Coloquio Final"_).
- **Reordenar Foros**: Establece la prioridad visual con la que los foros aparecen en el menú lateral.
- **Archivar Foros**: Al culminar un cuatrimestre o una unidad temática, el docente puede marcar el foro como **Archivado**. Un foro archivado:
  - Muestra un badge neutral de _"Archivado"_.
  - Pasa a modo de solo lectura para los alumnos: se conservan todas las preguntas y respuestas para consulta histórica, pero se bloquea la creación de nuevos temas.

---

### 3.3 Gestión y Delegación de Moderadores Alumnos

Para fomentar la participación y el liderazgo estudiantil, los profesores pueden delegar facultades de moderación en alumnos destacados:

1. En la pantalla de moderación, accedé a la pestaña **`👥 Moderadores`**.
2. Visualizás la nómina de moderadores actuales con su legajo, quién los asignó, la fecha de designación y el vencimiento.
3. Hacé clic en **`+ Asignar moderador`** para abrir el panel lateral (_Drawer_):
   - **Estudiante**: Buscador de alumnos matriculados en la cohorte.
   - **Fecha de vencimiento (opcional)**: Fecha límite en la que cesará automáticamente el rol (o sin vencimiento para todo el cursado).
   - **Motivo de la designación**: Justificación pedagógica de la asignación.
4. **Revocación de permisos**: Si un moderador delegado no cumple con las pautas o deja de colaborar, el docente puede hacer clic en **`Revocar`**, debiendo especificar un motivo obligatorio que quedará registrado permanentemente en la auditoría.

![Panel de gestión y asignación de moderadores por el docente](img/07-gestion-de-moderadores-docente.png)

---

## Glosario de Estados y Badges

| Badge / Etiqueta                            | Significado y Contexto de Uso                                                                                 |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| **`✓ Resuelta`** (Verde)                    | La pregunta cuenta con una respuesta marcada formalmente como aceptada por su autor.                          |
| **`💬 Respondida`** (Azul)                  | La pregunta recibió una o más respuestas de la comunidad, pero aún no fue aceptada ninguna solución.          |
| **`⏳ Sin respuesta`** (Gris)               | La pregunta no cuenta con respuestas humanas. _(Nota: la intervención de `@agente` no modifica este estado)_. |
| **`⭐ Destacada`** (Dorado)                 | Publicación recomendada por moderadores o docentes por su relevancia conceptual o técnica.                    |
| **`🎖 Validada por docente`** (Violeta/Azul) | Respuesta o resolución de desafío respaldada oficialmente por el cuerpo de profesores de la cátedra.          |
| **`Duplicada`** (Naranja)                   | Pregunta marcada como redundante; incluye enlace directo al hilo canónico original.                           |
| **`Bloqueada`** (Amarillo)                  | Hilo congelado por moderación; no admite votos, respuestas ni comentarios adicionales.                        |
| **`Cerrada`** (Gris)                        | Pregunta cerrada para nuevas respuestas, manteniendo abiertos los comentarios.                                |
| **`Archivado`** (Gris)                      | Foro histórico cerrado para nuevas publicaciones, disponible para lectura y consulta.                         |

---

_Manual elaborado conforme a la versión vigente del frontend de Comunidad TUP. Para reportar inconsistencias o solicitar nuevas características, contactá al equipo de desarrollo._
