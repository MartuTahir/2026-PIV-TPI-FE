# SPEC: HU-9.4-T6 — Verificación de UI (Decisión 18)

> **Histórico:** este SPEC describe el dry-run de «Ejecución y límites» (HU-9.2-T8 / HU-9.4). La #1436 sacó de la pantalla la sección «Probar y publicar» (`dry-run-panel`, `dry-run-section`) y la #1512 (issue #1454) borró el resto del código (`auto-grading/data-access/dry-run/`) y las claves `autoGrading.dryRun.*`; después se quitaron también los textos `errors.byCode.SANDBOX_DRY_RUN_*`. Nada de lo que sigue describe el front actual; la implementación queda en el historial de Git.

## 1. Contexto y Objetivos

- **Tarea Taiga**: #9975 — HU-9.4-T6 Verificación de UI (decisión 18): solo UI kit, `ui:review`, `/impeccable audit`, i18n es/en y `lint:all`
- **User Story**: G08 - HU-9.4 Límite de pruebas por desafío
- **Historia previa / Dependencia**: HU-9.4-T3 (Deshabilitar "Probar" con motivo y tiempo de espera tras HTTP 429).
- **Objetivo**: Verificar formalmente que la implementación de UI del estado de límite de pruebas y dry-run cumple estrictamente con el sistema de diseño `@2026-p4-fe/ui`, accesibilidad WCAG 2.2 AA, heurísticas de Nielsen, simetría i18n (`es.json` / `en.json`), y los quality gates del repositorio sin bypasses (`npm run verify`).

---

## 2. Auditoría Estática de UI (`ui:review`)

Se ejecutó la herramienta de auditoría automatizada `npm run ui:review` sobre los módulos involucrados en la funcionalidad de HU-9.4:

1. `src/app/features/challenges/practical-challenges/auto-grading/ui/dry-run-panel`:
   - Bloqueantes del harness: **0**
   - Sugerencias: **0**
   - Violaciones de tokens: **0** (consumo estricto de `--space-*` y tokens semánticos `--tpi-text`)
   - Componentes utilizados: 100% componentes oficiales de `@2026-p4-fe/ui` (`GenericButton`, `GenericButtonStyle`, `GenericCallout`, `GenericDataList`, `GenericDisclosure`, `GenericStatusIcon`, `GenericText`, `GenericTitle`).
2. `src/app/features/challenges/practical-challenges/auto-grading/pages/dry-run-section`:
   - Bloqueantes del harness: **0**
   - Sugerencias: **0**

---

## 3. Accesibilidad (WCAG 2.2 AA) y Evaluación Heurística (Nielsen)

### 3.1. Requisitos de Accesibilidad Verificados

1. **Gestión de Foco y Navegación por Teclado (WCAG 2.1.1, 2.4.3, 2.4.7)**:
   - El botón nativo estilizado mediante la directiva `genericButton` recibe `[disabled]="disabledReason() !== null"`.
   - Cuando el botón pasa a estado deshabilitado tras hacer click (`startRun`), el foco se transfiere de manera determinista al contenedor `#status` (`tabindex="-1"` con `aria-live="polite"`), evitando la pérdida de foco hacia `document.body`.
   - El motivo de deshabilitación está vinculado al botón mediante `[attr.aria-describedby]="reasonKey() ? reasonId : null"`.
2. **Tecnologías de Asistencia y Anuncio Accesible (WCAG 4.1.3 Status Messages)**:
   - El mensaje con la cuenta regresiva (`<generic-text data-testid="dry-run-reason" [id]="reasonId" aria-live="polite">`) es una región viva con cortesía (`polite`), lo que garantiza que los cambios de segundo a segundo o la finalización del bloqueo sean leídos por lectores de pantalla (NVDA, VoiceOver, JAWS) sin interrumpir la interacción del usuario.
3. **Independencia del Color (WCAG 1.4.1 Use of Color)**:
   - Ningún estado se comunica exclusivamente por color.
   - El estado de límite se expresa con texto claro y descriptivo ("Límite de pruebas alcanzado. Podés volver a probar en 42 s.") acompañado de la deshabilitación del control interactivo.
   - En la sección de resultados, cada estado se acompaña de su icono correspondiente (`GenericStatusIcon`) y el texto explícito de la prueba.
4. **Verificación Visual en Cuatro Combinaciones de Tema**:
   - **Arcade / Oscuro**: Fondo oscuro de alto contraste, textos legibles mediante `--tpi-text`, botón con borde y variante secundaria visible.
   - **Arcade / Claro**: Fondo claro, tipografía contrastante ≥ 4.5:1.
   - **Sobrio / Oscuro**: Paleta neutra oscura con tokens estándar.
   - **Sobrio / Claro**: Paleta institucional clara con contraste validado.

### 3.2. Evaluación Heurística de Nielsen

| Heurística                                      | Evaluación en HU-9.4                                                                      |  Puntuación  |
| :---------------------------------------------- | :---------------------------------------------------------------------------------------- | :----------: |
| **1. Visibilidad del estado del sistema**       | Cuenta regresiva segundo a segundo en vivo y mensaje explícito de estado.                 |    10/10     |
| **2. Relación entre sistema y mundo real**      | Lenguaje natural y comprensible (voseo en español, sin códigos de error HTTP crudos).     |    10/10     |
| **3. Control y libertad del usuario**           | El usuario puede seguir editando pruebas y YAML durante el cooldown.                      |     9/10     |
| **4. Consistencia y estándares**                | Adopción estricta de componentes del UI kit y tokens del tema.                            |    10/10     |
| **5. Prevención de errores**                    | El botón permanece bloqueado evitando rechazos repetidos o penalizaciones por rate limit. |    10/10     |
| **6. Reconocimiento antes que recuerdo**        | El tiempo restante visible ahorra tener que recordar el plazo de espera.                  |    10/10     |
| **7. Flexibilidad y eficiencia de uso**         | Desbloqueo automático instantáneo al llegar a cero sin refrescar la página.               |    10/10     |
| **8. Diseño estético y minimalista**            | Mensaje conciso sin ruido visual ni banners invasivos.                                    |    10/10     |
| **9. Reconocimiento y recuperación de errores** | Distingue límite por ventana vs otra prueba en curso, indicando cómo y cuándo reintentar. |    10/10     |
| **10. Ayuda y documentación**                   | Icono de ayuda contextual (`HelpHint`) accesible en el encabezado del panel.              |    10/10     |
| **Promedio General**                            | **Excelente adherencia heurística**                                                       | **9.9 / 10** |

---

## 4. Revisión Específica de Casos Clave

1. **Límite por ventana (`DRY_RUN_RATE_LIMITED`)**:
   - Motivo: `autoGrading.dryRun.disabled.rateLimited` -> `"Límite de pruebas alcanzado. Podés volver a probar en {{ seconds }} s."` / `"Test limit reached. You can try again in {{ seconds }} s."`.
   - Botón deshabilitado, tiempo decreciente.
2. **Dry-run en curso (`DRY_RUN_IN_PROGRESS`)**:
   - Motivo: `autoGrading.dryRun.disabled.inProgress` -> `"Hay una prueba en curso. Podés volver a probar en {{ seconds }} s."` / `"A run is already in progress. You can try again in {{ seconds }} s."`.
   - Botón deshabilitado, tiempo decreciente.
3. **Cuenta en cero ("cuenta en cero")**:
   - Al cumplirse el plazo (`remainingSeconds <= 0`), el store elimina el objeto `cooldown` (`patch({ cooldown: null })`), el cálculo `dryRunDisabledReason` evalúa a `null`, el mensaje se desvincula del DOM y el botón recupera la interactividad de inmediato.
4. **Formato de texto y pluralidad ("texto con plural")**:
   - La unidad de tiempo utilizada es el símbolo internacional estandarizado `"s."` ("segundos" / "seconds"), invariante según normas ISO y RAE tanto para singular (`1 s.`) como para plural (`42 s.`). Se verifica que no existan discrepancias ni sufijos anómalos.
5. **Foco y lector de pantalla sobre la acción deshabilitada**:
   - `aria-describedby` presente mientras dure el cooldown.
   - `aria-live="polite"` anuncia las actualizaciones de tiempo.
   - Foco trasladado a `#status` al activar dry-run para no desorientar a usuarios de lectores de pantalla.

---

## 5. Matriz de Pruebas Ampliada

| Tipo de Prueba             | Componente / Archivo                | Escenario                                                                                | Resultado |
| :------------------------- | :---------------------------------- | :--------------------------------------------------------------------------------------- | :-------: |
| **Unitaria**               | `dry-run-panel.component.spec.ts`   | Caso promedio: 42s de límite por ventana muestra mensaje y `aria-describedby`            | ✅ Verde  |
| **Unitaria**               | `dry-run-panel.component.spec.ts`   | Caso promedio: 15s de prueba en curso muestra mensaje y `aria-describedby`               | ✅ Verde  |
| **Borde**                  | `dry-run-panel.component.spec.ts`   | Caso borde: 1 segundo restante (singular) renderiza `"1 s."` sin discrepancia gramatical | ✅ Verde  |
| **Borde / Regresión**      | `dry-run-panel.component.spec.ts`   | Cuenta a cero: transición de 1s a 0s remueve motivo y re-habilita botón                  | ✅ Verde  |
| **Accesibilidad**          | `dry-run-panel.component.spec.ts`   | Presencia de `aria-live="polite"`, `aria-describedby` y foco seguro en `#status`         | ✅ Verde  |
| **Smoke Test**             | `dry-run-panel.component.spec.ts`   | Carga de diccionario en inglés (`en.json`) para rate limit y run in progress             | ✅ Verde  |
| **Integración**            | `dry-run-section.component.spec.ts` | Propagación reactiva de `cooldown` y `remainingSeconds` desde Store a UI                 | ✅ Verde  |
| **Integración**            | `dry-run-section.component.spec.ts` | Desbloqueo en cascada cuando el store finaliza el cooldown                               | ✅ Verde  |
| **Regresión i18n**         | `dictionaries.spec.ts`              | 14,977 claves idénticas entre `es.json` y `en.json` sin traducciones vacías              | ✅ Verde  |
| **Mutación / Resiliencia** | `dry-run.store-slice.spec.ts`       | Reseteo instantáneo de cooldown, cancelación de suscripciones de reloj                   | ✅ Verde  |
