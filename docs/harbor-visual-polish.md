# Muelle 3D — Contraste sólido del HUD, centrado de categorías y menú de opciones

## Resultado esperado

1. **Superficies sólidas en el HUD y controles flotantes:** Durante la edición del personaje y en la vista principal del muelle, todos los paneles, tarjetas, pestañas y botones flotantes (**✨ Editar personaje**, **Menú** y **Listo**) mantienen un fondo oscuro sólido en cualquier hora del día (mañana, tarde o noche), evitando que el cielo claro o las velas blancas del barco reduzcan la legibilidad del texto.
2. **Centrado de etiquetas en el riel de categorías:** Los botones verticales de selección de categoría (_Cabeza_, _Cuerpo_, _Espalda_, _Manos_, _Mascota_, _Emotes_) centran su texto tanto horizontal como verticalmente dentro de la píldora.
3. **Acceso al menú del mundo desde el muelle sin duplicar la edición de personaje:** El muelle incluye el botón **Menú** junto a **✨ Editar personaje** para ajustar el volumen de la música y los efectos de sonido. Dentro de ese menú, la pestaña **Perfil** conserva el resumen del estudiante (nombre, vidas, monedas y nivel/XP) pero oculta el editor de personaje embebido y su acción de guardado para no duplicar la edición que ya ofrece el muelle 3D.

## Problema y causa

- **Efecto translúcido (`glass`) sobre fondos diurnos:** `HarborAvatarHudComponent` definía variables `--hud-glass*` con baja opacidad (`rgba(..., 0.5–0.75)`) combinadas con `backdrop-filter: blur(...)`. Además, en modo `sober`, las variantes `secondary` y `gold` de `generic-button` usan `background: transparent`, por lo que los botones flotantes sobre el canvas 3D dejaban pasar el color blanco de las velas o el celeste del cielo diurno.
- **Alineación en el riel de categorías:** `button.hud-rail-tab` tenía `justify-content: flex-start` dentro de un contenedor flex en columna con `align-items: stretch`, desplazando el texto hacia la izquierda en las etiquetas más cortas.
- **Ausencia del menú de sonido en el muelle:** `HarborPageComponent` reproducía la música de etapa (`StageMusicService`) pero no exponía `WorldSettingsComponent` para regular el volumen de música y efectos.

## Implementación

- En `src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.ts`, `hud-category-rail.component.css` y `hud-option-carousel.component.css`:
  - Se reemplazaron los tokens `--hud-glass`, `--hud-glass-alt`, `--hud-glass-card`, `--hud-glass-hover`, `--hud-glass-hover-alt`, `--hud-chip-bg`, `--hud-accent-bg`, `--hud-active-tab-gradient` y `--hud-selected-card-gradient` por colores sólidos opacos (`#0a0f1d`, `#0f172a`, `#1e293b`, `#334155`, `#475569`, `#3b280c`) y se elevaron los tonos de texto secundario (`#e2e8f0`, `#cbd5e1`).
  - Se eliminaron las propiedades `backdrop-filter: blur(...)` de los contenedores flotantes y se añadió fondo sólido a `.hud-ready` y `.harbor-controls generic-button`.
  - Se configuró `justify-content: center` y `text-align: center` en `button.hud-rail-tab`.
- En `src/app/features/roadmap/ui/world-settings/menu-profile.component.ts` y `world-settings.component.ts`:
  - Se añadió el input `hideAvatarEditor = input(false)`. Cuando es `true`, `MenuProfileComponent` muestra el resumen del alumno pero omite `<app-harbor-avatar-hud [embedded]="true">`, y `WorldSettingsComponent` omite el botón `Guardar` del pie del modal.
- En `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts`:
  - Se agregó el botón `.harbor-menu-btn` en `.harbor-controls` y se conectó `<app-world-settings>` con `[overview]="true"` y `[hideAvatarEditor]="true"`.

## Validación reproducible

```powershell
npx ng test --no-watch --include src/app/features/harbor/pages/harbor-page/harbor-page.component.spec.ts --include src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.spec.ts --include src/app/features/harbor/ui/hud-category-rail/hud-category-rail.component.spec.ts --include src/app/features/roadmap/ui/world-settings/world-settings.component.spec.ts --include src/app/features/roadmap/ui/world-settings/world-menu-panels.spec.ts
node scripts/harness/check-fast.mjs
```
