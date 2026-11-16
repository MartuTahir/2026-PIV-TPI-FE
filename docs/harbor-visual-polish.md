# Muelle 3D — Contraste sólido del HUD, centrado de categorías y menú de opciones

## Resultado esperado

1. **Superficies sólidas en el HUD y controles flotantes:** Durante la edición del personaje y en la vista principal del muelle, todos los paneles, tarjetas, pestañas y botones flotantes (**✨ Editar personaje**, **Menú** y **Listo**) mantienen un fondo oscuro sólido en cualquier hora del día (mañana, tarde o noche), evitando que el cielo claro o las velas blancas del barco reduzcan la legibilidad del texto.
2. **Centrado de etiquetas en el riel de categorías:** Los botones verticales de selección de categoría (_Cabeza_, _Cuerpo_, _Espalda_, _Manos_, _Mascota_, _Emotes_) centran su texto tanto horizontal como verticalmente dentro de la píldora.
3. **Acceso al menú de opciones desde el muelle sin scroll ni secciones duplicadas:** El muelle incluye el botón **Menú** junto a **✨ Editar personaje** mostrando únicamente el apartado **Opciones** (`[optionsOnly]="true"`), con todas las preferencias visibles en una sola vista sin necesidad de hacer scroll vertical (volumen de música, efectos de sonido, cámaras y efectos visuales).

## Problema y causa

- **Efecto translúcido (`glass`) sobre fondos diurnos:** `HarborAvatarHudComponent` definía variables `--hud-glass*` con baja opacidad (`rgba(..., 0.5–0.75)`) combinadas con `backdrop-filter: blur(...)`. Además, en modo `sober`, las variantes `secondary` y `gold` de `generic-button` usan `background: transparent`, por lo que los botones flotantes sobre el canvas 3D dejaban pasar el color blanco de las velas o el celeste del cielo diurno.
- **Alineación en el riel de categorías:** `button.hud-rail-tab` tenía `justify-content: flex-start` dentro de un contenedor flex en columna con `align-items: stretch`, desplazando el texto hacia la izquierda en las etiquetas más cortas.
- **Ausencia del menú de opciones en el muelle y desborde vertical con avisos de vista general:** `HarborPageComponent` reproducía la música de etapa (`StageMusicService`) pero no exponía `WorldSettingsComponent`. Además, en modo `overview`, los párrafos `.world-settings-hint` conservaban `margin-bottom: var(--space-4)` encima del `gap` de `.world-options-group`, empujando el interruptor de **Efectos visuales** fuera del área visible del modal.

## Implementación

- En `src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.ts`, `hud-category-rail.component.css` y `hud-option-carousel.component.css`:
  - Se reemplazaron los tokens `--hud-glass`, `--hud-glass-alt`, `--hud-glass-card`, `--hud-glass-hover`, `--hud-glass-hover-alt`, `--hud-chip-bg`, `--hud-accent-bg`, `--hud-active-tab-gradient` y `--hud-selected-card-gradient` por colores sólidos opacos (`#0a0f1d`, `#0f172a`, `#1e293b`, `#334155`, `#475569`, `#3b280c`) y se elevaron los tonos de texto secundario (`#e2e8f0`, `#cbd5e1`).
  - Se eliminaron las propiedades `backdrop-filter: blur(...)` de los contenedores flotantes y se fijaron tokens oscuros (`--bg-surface`, `--bg-surface-alt`, `--text-primary`, `--border-control`, `--border-highlight`) en `.hud-ready` y `.harbor-controls` para que los botones `secondary` mantengan fondo oscuro sólido (`#0f172a`) y texto claro (`#f8fafc`) tanto en tema claro como en tema oscuro.
  - Se configuró `justify-content: center` y `text-align: center` en `button.hud-rail-tab`.
- En `src/app/features/roadmap/ui/world-settings/world-settings.component.ts` y `world-settings.component.css`:
  - Se añadió el input `optionsOnly = input(false)` para restringir la navegación lateral a **Opciones** cuando el menú se abre desde el muelle.
  - Se compactó el espaciado vertical de `.world-options-group` y `.world-settings-hint` (`margin: 0`) para que las 5 preferencias y los avisos de vista general entren en el panel sin scroll.
- En `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts`:
  - Se agregó el botón `.harbor-menu-btn` en `.harbor-controls` y se conectó `<app-world-settings>` con `[overview]="true"` y `[optionsOnly]="true"`.

## Validación reproducible

```powershell
npx ng test --no-watch --include src/app/features/harbor/pages/harbor-page/harbor-page.component.spec.ts --include src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.spec.ts --include src/app/features/harbor/ui/hud-category-rail/hud-category-rail.component.spec.ts --include src/app/features/roadmap/ui/world-settings/world-settings.component.spec.ts
node scripts/harness/check-fast.mjs
```
