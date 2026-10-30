# Issue #228 — Adjuntos en el hilo: bloque siempre visible y subida en 4 pasos

## Estado y línea base

- Rama de trabajo: `feature/community-attachments-suite`
- Base: `origin/develop` en `17fc7e5ac`
- Issue origen: `tpi-community#228` (Hallazgos QA Comunidad C11 + N6)
- Normativa: `AGENTS.md`, `GEMINI.md`, componentes de `@2026-p4-fe/ui`, accesibilidad WCAG 2.2 AA.

## Problema y Objetivos

1. **Espacio vertical innecesario**: En el hilo, el componente `app-post-attachment-upload` muestra un bloque grande con bordes, título y descripción incluso cuando no hay archivos seleccionados ni en cola (`items.length === 0`).
   - **Objetivo**: Colapsar el bloque cuando no hay archivos adjuntándose o en cola, mostrando únicamente un botón de acción accesible «Adjuntar archivos» (`GenericButton` con icono `upload`). Al contener archivos (en subida, error o listos), se expande para mostrar la lista con estados y progreso.
2. **Exceso de pasos para subir**: El flujo actual requiere 4 pasos («Elegir archivos» → abrir modal → «Agregar seleccionados» → botón «Subir archivos» en la página).
   - **Objetivo**: Reducir el flujo a 2 pasos:
     - Paso 1: Clic en «Adjuntar archivos» (abre `GenericFileModal`).
     - Paso 2: Seleccionar archivo y hacer clic en «Subir archivos» (en el pie del modal cuando `showUploadAction` es `true`).
     - Al confirmar en el modal, se emiten los archivos y se dispara automáticamente la subida en el hilo (`uploadRequested`), mostrando el progreso en vivo (`GenericProgress`).
3. **Preservar validaciones**: Mantener validaciones institucionales de extensiones (`.java`, `.sql`, `.txt`, `.pdf`, `.json`, `.zip`, `.png`, `.jpg`), límite de 5 MB por archivo y máximo 10 archivos.

## Secuencia TDD (RED → GREEN)

- [ ] **S1 — Colapso cuando no hay adjuntos:**
  - Si `items().length === 0`: renderizar únicamente el disparador compacto con botón accesible (`community.attachments.pickerTitle`).
  - Si `items().length > 0`: mostrar la sección completa con la lista de archivos, progreso, thumbnail, reintento y eliminación.
  - Tests en `post-attachment-upload.component.spec.ts`.
- [ ] **S2 — Subida directa en 2 pasos:**
  - Cuando `showUploadAction()` es `true`:
    - El botón primario del pie del modal muestra la etiqueta `community.attachments.upload` («Subir archivos»).
    - Al confirmar la selección (`confirmSelection()`), se emite `filesSelected` y adicionalmente `uploadRequested`.
  - Tests en `post-attachment-upload.component.spec.ts`.
- [ ] **S3 — Integración en ThreadPageComponent:**
  - Verificar que en el hilo la subida inicie de inmediato tras confirmar en el modal y actualice la lista de adjuntos del post al completar.
  - Tests en `thread-page.component.spec.ts`.
- [ ] **S4 — Verificación de Calidad y Accesibilidad:**
  - `check:fast` (ESLint, Prettier, UI Kit).
  - Tests unitarios en verde.
  - `ui:review community`.
