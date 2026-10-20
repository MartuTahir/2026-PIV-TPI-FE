# Especificación Técnica: Configuración Horaria, Logo Multitenant y Alineación de Dominios

## 1. Contexto y Objetivos

Esta especificación cubre tres mejoras prioritarias en la pantalla `/admin/settings` (Slice `18-system-settings`) y en la estructura de navegación del shell (`app-sidebar`):

1. **Configuración horaria (12h AM/PM vs 24h)**: Permitir seleccionar explícitamente entre ciclo horario de 12 horas (`hh:mm a`) y 24 horas (`HH:mm`), componiendo y persistiendo el patrón bajo la clave estándar `SYS-03` (`dateTimeFormat`).
2. **Logotipo de Organización en Sidebar (Multitenancy)**: Permitir configurar y persistir la URL/asset del logotipo de la organización institucional. El sidebar (`SidebarComponent`) debe renderizar reactivamente el logo personalizado del tenant activo, cumpliendo estrictas restricciones de peso, formato y accesibilidad, con fallback resiliente al texto institucional "TUP".
3. **Alineación del Botón `+ Agregar` en Dominios Institucionales**: Corregir la desalineación visual causada por el margen mágico (`margin-top: var(--space-6)`) en `.add-domain-row`, asegurando una alineación fluida y accesible con el control de entrada `generic-input`.

---

## 2. Decisiones de Arquitectura y Tradeoffs

### 2.1 Formato Horario (12h vs 24h)

- **Persistencia y Compatibilidad**: El backend valida `SYS-03` mediante `DATE_TIME_PATTERN = /^(?=.*d)(?=.*M)(?=.*y)[dMyHhmsa /.:,-]+$/`.
  Los patrones en 12 horas (con `hh:mm a` o `h:mm a`) y en 24 horas (`HH:mm`) son 100% compatibles con la expresión regular y con `DatePipe` de Angular.
- **UI/UX**: Se incorpora el selector de ciclo horario (`timeCycle`: `'12h' | '24h'`) en el grupo "Formatos", que actualiza reactivamente el patrón `dateTimeFormat` y el preview en tiempo real.

### 2.2 Logotipo de Organización Multitenant

- **Restricciones de Asset**:
  - **Tamaño máximo**: 512 KB (estándar para logos web en rail de 64px, previene latencia en el renderizado inicial).
  - **Formatos válidos**: SVG (vectorial recomendado), PNG (con transparencia), WebP (comprimido moderno).
  - **Dimensiones**: Máximo 120x40px, renderizado en el rail del sidebar con `height: 40px` y `object-fit: contain`.
- **Persistencia**: Se incorpora `organizationLogo` dentro de `SystemSettings` (mapeado a `SYS-07` / clave extendida de organización) con valor inicial/default `null`.
- **Accesibilidad**: Texto descriptivo alternativo dinámico con `attr.aria-label` y fallback al texto "TUP" si no hay logo o falla la carga.

### 2.3 Alineación del Botón de Agregar Dominio

- **Causa Raíz**: `.add-domain-btn` aplicaba `margin-top: var(--space-6)` para intentar coincidir con la caja del `generic-input` (que posee un `<label>` superior).
- **Solución**: Adoptar el patrón institucional validado en commit `673e7cb85`: wrapper `.submit` con `gap: 5px`, `font-size: var(--fs-small)`, `font-weight: 600` y pseudo-elemento `::before { content: '\00a0'; }` cuando están lado a lado, que se remueve limpiamente (`content: none`) cuando la vista se apila en pantallas angostas.

---

## 3. Diseño Técnico y Contratos

### 3.1 `system-settings.models.ts`

```typescript
export const SYSTEM_SETTING_KEYS = {
  ...
  organizationLogo: 'SYS-07',
} as const;

export interface SystemSettings {
  ...
  organizationLogo: string | null;
}
```

### 3.2 `system-settings-form.ts`

- `extractTimeCycle(pattern: string): '12h' | '24h'`
- `applyTimeCycle(pattern: string, cycle: '12h' | '24h'): string`
- `MAX_LOGO_SIZE_BYTES = 512 * 1024` (512 KB)
- `ALLOWED_LOGO_FORMATS = ['image/svg+xml', 'image/png', 'image/webp']`

### 3.3 `sidebar.component.ts`

```typescript
<a class="brand" [routerLink]="homePath()" [attr.aria-label]="'navbar.home' | t">
  @if (logoUrl(); as logo) {
    <img [src]="logo" [alt]="'navbar.home' | t" class="brand-logo" (error)="onLogoError()" />
  } @else {
    <span class="brand-text">TUP</span>
  }
</a>
```
