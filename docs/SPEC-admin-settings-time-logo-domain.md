# Especificación Técnica: Configuración Horaria, Logo Multitenant y Alineación de Dominios

## 1. Contexto y Objetivos

Esta especificación cubre tres mejoras en la pantalla `/admin/settings` (slice `18-system-settings`) y en el shell (`app-sidebar`, `app-topbar`):

1. **Formato de hora (12 h vs 24 h)**: elegir explícitamente entre el ciclo de 12 horas (`hh:mm a`) y el de 24 horas (`HH:mm`), componiendo y persistiendo el patrón bajo `SYS-03` (`dateTimeFormat`). **El default es 24 h** (`dd/MM/yyyy HH:mm`, igual que el seed `V36` del backoffice).
2. **Logotipo de la organización (multitenant, `SYS-07`)**: configurar y persistir el logo de la organización como data URL base64. El shell lo dibuja en el rail del sidebar y en el topbar, con fallback a la marca neutral "Plataforma". **Detrás del flag `environment.organizationLogoEnabled` (apagado)** hasta que el backoffice conozca `SYS-07`.
3. **Alineación del botón `+ Agregar` en dominios institucionales**: reemplazar el margen mágico (`margin-top: var(--space-6)`) por el patrón del UI kit, alineado con el `generic-input`.

---

## 2. Decisiones de Arquitectura y Tradeoffs

### 2.1 Formato de hora (12 h vs 24 h)

- **Persistencia**: el backend valida `SYS-03` con `DATE_TIME_PATTERN = /^(?=.*d)(?=.*M)(?=.*y)[dMyHhmsa /.:,-]+$/`. Los patrones de 12 h (`hh:mm a`, `h:mm a`) y de 24 h (`HH:mm`) cumplen la expresión y los entiende el `DatePipe` de Angular.
- **Ciclo derivado, no guardado**: el ciclo (`TimeCycle = '12h' | '24h' | 'none'`) se lee del patrón por sus letras de hora (`h` → 12 h, `H` → 24 h, sin hora → `none`). No hay una segunda fuente de verdad: el selector de ciclo y el de formato editan el mismo `SYS-03` y siempre coinciden.
- **Patrones solo fecha**: con un patrón sin hora (p. ej. `dd/MM/yyyy`) el selector de ciclo se deshabilita y muestra "Sin hora"; el patrón no se modifica.
- **Ida y vuelta sin pérdida**: `applyTimeCycle` es idempotente y reversible. Cambiar 24 h → 12 h → 24 h devuelve el patrón original, y todo formato ofrecido en `DATE_TIME_FORMATS` se transforma en otro formato ofrecido.

### 2.2 Logotipo de la organización (multitenant)

- **Restricciones del archivo**:
  - **Tamaño**: de 1 B a 512 KiB (`MAX_ORGANIZATION_LOGO_BYTES`). En base64 la data URL pesa hasta ~683 KB.
  - **Formatos**: SVG, PNG y WebP (`ORGANIZATION_LOGO_TYPES`). Si el navegador no informa el MIME (algunos Windows lo dejan vacío) se usa la extensión, y la data URL se arma con el tipo validado.
  - **Caja de render**: el logo se contiene (`object-fit: contain`) en la caja de la marca; no se validan dimensiones en píxeles.
- **Persistencia**: `organizationLogo: string | null` en `SystemSettings`, mapeado a `SYS-07`, default `null`. Quitar el logo envía `null`.
- **Seguridad**: solo se aceptan `data:image/(svg+xml|png|webp);base64,…`; cualquier otro valor del backend cae a "sin logo". El SVG se dibuja dentro de `<img>`, que no ejecuta scripts.
- **Accesibilidad**: el link de la marca lleva `aria-label` ("Inicio"); la imagen es decorativa (`alt=""`). Si la imagen falla se vuelve al texto "Plataforma".
- **Pendiente antes de prender el flag**: que el backoffice incorpore la regla y el seed de `SYS-07` (tipo, tamaño máximo, semántica de borrado); revisar el peso del payload de `/system-settings`, que todo usuario carga en el shell; ocultar una de las dos marcas (rail o topbar) según el ancho y fijar la caja del logo en el topbar.

### 2.3 Alineación del botón de agregar dominio

- **Causa raíz**: `.add-domain-btn` usaba `margin-top: var(--space-6)` para igualar la caja del `generic-input`, que tiene un `<label>` arriba.
- **Solución**: el patrón institucional (commit `673e7cb85`): wrapper `.add-domain-submit` con `gap: 5px`, `font-size: var(--fs-small)`, `font-weight: 600` y `::before { content: '\00a0'; }` mientras input y botón comparten la línea.
- **Layout por el ancho de la fila**: `.add-domain` es su propio contenedor (`container: add-domain / inline-size`) y la fila no hace wrap. Por debajo de 24rem de la fila se apilan a propósito y el espaciador se quita (`content: none`), así el botón nunca queda debajo del input con un hueco vacío.

---

## 3. Diseño Técnico y Contratos

### 3.1 `core/config/system-settings/system-settings.models.ts`

```typescript
export const SYSTEM_SETTING_KEYS = {
  ...
  organizationLogo: 'SYS-07',
} as const;

export const ORGANIZATION_LOGO_TYPES = ['image/svg+xml', 'image/png', 'image/webp'] as const;
export const MAX_ORGANIZATION_LOGO_BYTES = 512 * 1024;

export interface SystemSettings {
  ...
  organizationLogo: string | null;
}
```

### 3.2 `18-system-settings/data-access/system-settings-form.ts`

- `extractTimeCycle(pattern: string): TimeCycle` — `'12h' | '24h' | 'none'`.
- `applyTimeCycle(pattern: string, cycle: SelectableTimeCycle): string` — `SelectableTimeCycle = '12h' | '24h'`.
- `isSelectableTimeCycle(value: string): value is SelectableTimeCycle`.
- `organizationLogoType(file: File): OrganizationLogoType | null` — MIME informado o, si falta, el de la extensión.
- `validateOrganizationLogoFile(file: File): string | null` — clave i18n del error (`logoFormat`, `logoEmpty`, `logoTooLarge`).
- `readOrganizationLogo(file: File, type: OrganizationLogoType): Promise<string>` — data URL base64 con el tipo validado.

### 3.3 Shell: `core/layout/organization-brand/organization-brand.component.ts`

Lo usan el sidebar y el topbar, solo con `environment.organizationLogoEnabled` en `true`:

```html
<a class="brand-link" [routerLink]="homePath()" [attr.aria-label]="'navbar.home' | t">
  @if (logoUrl(); as logo) {
  <img class="brand-logo" [src]="logo" alt="" (error)="onLogoError()" />
  } @else {
  <span class="brand-text">Plataforma</span>
  }
</a>
```
