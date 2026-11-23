/**
 * The ui-review rule catalogue. Every kit name comes from the profile (kit-profile.mjs); the only
 * constants are project decisions, documented in ../rules.md. Titles and fixes are Spanish because
 * they go straight into the report for the teams.
 */
import { stripCssComments } from '../../../../scripts/harness/kit-tokens.mjs';
import { closestToken, hasComponent, hasDirective, tokensOf, toPx } from './kit-profile.mjs';
import { staticValue, tagsIn } from './scan.mjs';

/** Project decisions (rules.md "Decisions"). */
export const PAGE_SIZES = [10, 12, 20];
const CENTERED_BLOCK = 'max-width: 75rem; margin-inline: auto';
const DESTRUCTIVE =
  /elimin|borr|quit|archiv|desactiv|descart|revoc|bloque|expuls|delete|remove|archive|disable|discard|revoke|block|destroy|reset|leave|salir|abandon|rechaz|reject|declin/i;

const isCss = path => path.endsWith('.css');
const isTs = path => path.endsWith('.ts');
const hasTemplate = path => /\.(html|ts)$/.test(path);
const isPage = path => path.includes('/pages/') && path.endsWith('.component.ts');

const needsFamily = (fam, label) => profile =>
  tokensOf(profile, fam).length > 0 ? null : `el kit instalado no trae tokens de ${label}`;
const needsComponent = selector => profile =>
  hasComponent(profile, selector) ? null : `el kit instalado no trae <${selector}>`;
/** On for as long as the kit still offers `value` on that component input; inactive otherwise. */
const needsValue = (selector, input, value) => profile =>
  profile.components.get(selector)?.inputs.get(input)?.values?.includes(value)
    ? null
    : `<${selector}> ya no acepta ${input}="${value}"`;
const needsKitTypes = profile =>
  profile.components.size > 0 ? null : 'no se pudo leer el .d.ts del kit';

function* declarations(ctx, propTest) {
  const clean = stripCssComments(ctx.text);
  for (const match of clean.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    if (!propTest.test(match[1])) continue;
    yield {
      prop: match[1],
      value: match[2].trim(),
      line: ctx.lineOf(match.index + match[0].indexOf(match[1])),
    };
  }
}

const firstLine = (ctx, re) => {
  const match = re.exec(ctx.text);
  return match ? ctx.lineOf(match.index) : null;
};

const tokenList = (profile, fam) =>
  tokensOf(profile, fam)
    .map(t => `var(${t})`)
    .join(' o ');

const SPACING =
  /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/;

const STYLE_RULES = [
  {
    id: 'UI-001',
    title: 'Esquina escrita a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('radius', 'radio'),
    check: ctx =>
      [...declarations(ctx, /^border(-[a-z]+)*-radius$/)]
        .filter(d => !d.value.includes('var(') && !/%|^0$|^(inherit|initial|unset)$/.test(d.value))
        .map(d => ({
          line: d.line,
          used: `${d.prop}: ${d.value}`,
          fix: tokenList(ctx.profile, 'radius'),
        })),
  },
  {
    id: 'UI-002',
    title: 'Sombra escrita a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('shadow', 'sombra'),
    check: ctx =>
      [...declarations(ctx, /^box-shadow$/)]
        .filter(d => !d.value.includes('var(') && !/^(none|inherit|initial|unset)$/.test(d.value))
        .map(d => ({
          line: d.line,
          used: `${d.prop}: ${d.value}`,
          fix: tokenList(ctx.profile, 'shadow'),
        })),
  },
  {
    id: 'UI-003',
    title: 'Espaciado escrito a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('space', 'espaciado'),
    check: ctx =>
      [...declarations(ctx, SPACING)].flatMap(d => {
        const parts = d.value.split(/\s+/);
        const literal = parts.some(p => (toPx(p) ?? 0) > 0);
        if (!literal || d.value.includes('calc(')) return [];
        const fixed = parts.map(p => {
          const px = toPx(p);
          return px === null || px <= 0 ? p : `var(${closestToken(ctx.profile, 'space', px)})`;
        });
        return [
          { line: d.line, used: `${d.prop}: ${d.value}`, fix: `${d.prop}: ${fixed.join(' ')}` },
        ];
      }),
  },
  {
    id: 'UI-004',
    title: '::ng-deep sobre un componente del kit',
    severity: 'suggestion',
    applies: isCss,
    check: ctx =>
      [...ctx.text.matchAll(/::ng-deep/g)].map(m => ({
        line: ctx.lineOf(m.index),
        used: '::ng-deep',
        fix: 'estilar el contenedor propio; si falta una variante, pedirla al kit (npm run ui-kit:issue)',
      })),
  },
  {
    id: 'UI-005',
    title: 'Foco oculto sin reemplazo',
    severity: 'suggestion',
    applies: isCss,
    check: ctx =>
      stripCssComments(ctx.text).includes(':focus-visible')
        ? []
        : [...declarations(ctx, /^outline$/)]
            .filter(d => /^(none|0)$/.test(d.value))
            .map(d => ({
              line: d.line,
              used: `outline: ${d.value}`,
              fix: 'agregar un estilo :focus-visible visible (contraste 3:1, 2px)',
            })),
  },
  {
    id: 'UI-006',
    title: 'Animación sin prefers-reduced-motion',
    severity: 'suggestion',
    applies: isCss,
    check: ctx => {
      if (stripCssComments(ctx.text).includes('prefers-reduced-motion')) return [];
      const line = firstLine(ctx, /@keyframes|(?:^|[;{\s])animation(?:-name)?\s*:/m);
      return line
        ? [
            {
              line,
              used: 'animación',
              fix: '@media (prefers-reduced-motion: reduce) { animation: none; }',
            },
          ]
        : [];
    },
  },
];

const NAME_ATTRS = ['label', 'aria-label', 'ariaLabel'];
const hasAttr = (tag, names) => tag.attrs.some(attr => names.includes(attr.name) && !attr.event);
const componentOf = (ctx, tag) => ctx.profile.components.get(tag.name);

/** A kit directive the tag carries, e.g. `<a genericButton>` -> the selector `a[genericButton]`. */
function directiveOf(ctx, tag) {
  for (const [selector, directive] of ctx.profile.directives) {
    const match = /^([\w-]*)\[([\w-]+)\]$/.exec(selector);
    if (match && (!match[1] || match[1] === tag.name) && hasAttr(tag, [match[2]])) return directive;
  }
  return null;
}

/** A kit form field: it takes a `label` and holds a value (the kit's own shape, not a name list). */
const isField = (profile, name) => {
  const inputs = profile.components.get(name)?.inputs;
  return Boolean(inputs?.has('label') && (inputs.has('value') || inputs.has('checked')));
};
const hit = (ctx, index, used, fix) => ({ line: ctx.lineOf(index), used, fix });

function* inputUses(ctx) {
  for (const tag of tagsIn(ctx, /./)) {
    const component = componentOf(ctx, tag) ?? directiveOf(ctx, tag);
    if (!component) continue;
    for (const attr of tag.attrs) {
      if (attr.event) continue;
      const input = component.inputs.get(attr.name);
      if (input) yield { tag, attr, input, value: staticValue(attr) };
    }
  }
}

function* templateMatches(ctx, re) {
  for (const template of ctx.templates) {
    for (const match of template.text.matchAll(re)) {
      yield { match, index: template.offset + match.index };
    }
  }
}

const COMPONENT_RULES = [
  {
    id: 'UI-010',
    title: 'Estilos dentro del .ts',
    severity: 'suggestion',
    applies: isTs,
    check: ctx =>
      [...ctx.text.matchAll(/\bstyles\s*:\s*[[`]/g)].map(m =>
        hit(ctx, m.index, 'styles: [...]', 'mover al .component.css (styleUrl)'),
      ),
  },
  {
    id: 'UI-011',
    title: 'Estilo en línea',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /./)].flatMap(tag =>
        tag.attrs
          .filter(attr => attr.raw === 'style')
          .map(attr =>
            hit(ctx, attr.index, `style="${attr.value}"`, 'una clase en el .css del componente'),
          ),
      ),
  },
  {
    id: 'UI-020',
    title: 'Valor deprecado del kit',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(use => use.value !== null && use.input.deprecatedValues.has(use.value))
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}="${use.value}">`,
            use.input.deprecatedValues.get(use.value),
          ),
        ),
  },
  {
    id: 'UI-021',
    title: 'Input deprecado del kit',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(use => use.input.deprecated)
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}>`,
            `${use.input.deprecated} Sacar el input.`,
          ),
        ),
  },
  {
    id: 'UI-022',
    title: 'Valor que el componente no tiene',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(
          use => use.value !== null && use.input.values && !use.input.values.includes(use.value),
        )
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}="${use.value}">`,
            `uno de: ${use.input.values.filter(v => !use.input.deprecatedValues.has(v)).join(', ')}`,
          ),
        ),
  },
  {
    id: 'UI-030',
    title: 'Botón con [loading]',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-button')?.inputs.has('loading') === false
        ? null
        : 'el botón del kit acepta loading o no está',
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)].flatMap(tag =>
        tag.attrs
          .filter(a => a.name === 'loading')
          .map(a =>
            hit(
              ctx,
              a.index,
              '[loading]',
              '[disabled]="saving()" y cambiar el texto ("Guardando…")',
            ),
          ),
      ),
  },
  {
    id: 'UI-031',
    title: 'Botón usado para navegar',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      hasDirective(profile, 'genericButton')
        ? null
        : 'el kit instalado no trae la directiva genericButton',
    check: ctx => [
      ...[...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => hasAttr(tag, ['routerLink', 'href']))
        .map(tag =>
          hit(ctx, tag.index, '<generic-button routerLink>', '<a genericButton routerLink="…">'),
        ),
      ...[...templateMatches(ctx, /<a\b(?:[^>"']|"[^"]*"|'[^']*')*>\s*(<generic-button)/g)].map(
        ({ match, index }) =>
          hit(
            ctx,
            index + match[0].lastIndexOf('<generic-button'),
            '<a><generic-button>',
            '<a genericButton …> (sin anidar)',
          ),
      ),
    ],
  },
  {
    id: 'UI-032',
    title: 'Botón de ícono sin nombre',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => hasAttr(tag, ['iconOnly']) && !hasAttr(tag, ['ariaLabel', 'aria-label']))
        .map(tag => hit(ctx, tag.index, 'iconOnly sin ariaLabel', '[ariaLabel]="\'clave\' | t"')),
  },
  {
    id: 'UI-033',
    title: 'Clase tpi-btn escrita a mano',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /./)]
        .filter(tag => classMatches(tag, /\btpi-btn\b/))
        .map(tag =>
          hit(ctx, tag.index, 'class="tpi-btn"', '<button genericButton> o <a genericButton>'),
        ),
  },
  {
    id: 'UI-034',
    title: 'Botón rojo en una acción que no destruye',
    severity: 'review',
    applies: hasTemplate,
    requires: needsValue('generic-button', 'variant', 'danger'),
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => tag.attrs.some(a => a.name === 'variant' && staticValue(a) === 'danger'))
        .filter(
          tag => !DESTRUCTIVE.test(`${tag.inner} ${tag.attrs.map(a => a.value ?? '').join(' ')}`),
        )
        .map(tag =>
          hit(
            ctx,
            tag.index,
            'variant="danger"',
            'secondary; danger solo para confirmar eliminar, archivar o desactivar',
          ),
        ),
  },
  {
    id: 'UI-035',
    title: 'Más de un botón principal',
    severity: 'review',
    applies: hasTemplate,
    requires: needsValue('generic-button', 'variant', 'primary'),
    check: ctx => {
      const primaries = [...tagsIn(ctx, /^generic-button$/)].filter(tag => {
        const variant = tag.attrs.find(a => a.name === 'variant');
        return !variant || staticValue(variant) === 'primary';
      });
      if (primaries.length < 2) return [];
      return [
        hit(
          ctx,
          primaries[1].index,
          `${primaries.length} botones primary (sin variant cuenta como primary)`,
          'uno solo primary por zona; el resto secondary o ghost (revisar ramas @if)',
        ),
      ];
    },
  },
  {
    id: 'UI-040',
    title: 'Campo sin etiqueta',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-/)]
        .filter(tag => isField(ctx.profile, tag.name) && !hasAttr(tag, NAME_ATTRS))
        .map(tag =>
          hit(
            ctx,
            tag.index,
            `<${tag.name}> sin label`,
            'label="…" (o aria-label si el diseño la oculta)',
          ),
        ),
  },
  {
    id: 'UI-041',
    title: 'Modal o drawer sin título',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-(modal|drawer)$/)]
        .filter(tag => componentOf(ctx, tag)?.inputs.has('title') && !hasAttr(tag, ['title']))
        .map(tag => hit(ctx, tag.index, `<${tag.name}> sin title`, '[title]="\'clave\' | t"')),
  },
  {
    id: 'UI-042',
    title: 'Tabla sin caption',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-table')?.inputs.has('caption')
        ? null
        : 'la tabla del kit no tiene caption',
    check: ctx =>
      [...tagsIn(ctx, /^generic-table$/)]
        .filter(tag => !hasAttr(tag, ['caption', 'aria-label']))
        .map(tag =>
          hit(ctx, tag.index, '<generic-table> sin caption', '[caption]="\'clave\' | t"'),
        ),
  },
  {
    id: 'UI-043',
    title: 'Filtro por columna en la tabla',
    severity: 'suggestion',
    applies: isTs,
    check: ctx =>
      [...ctx.text.matchAll(/\bfilterable\s*:\s*true/g)].map(m =>
        hit(
          ctx,
          m.index,
          'filterable: true',
          'sacarlo; filtrar desde la barra de la página (segmented o combobox)',
        ),
      ),
  },
  {
    id: 'UI-044',
    title: 'Columna de acciones armada a mano',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-table')?.inputs.has('actions')
        ? null
        : 'la tabla del kit no tiene actions',
    check: ctx =>
      [...templateMatches(ctx, /genericTableCell\s*=\s*"(actions|acciones)"/g)].map(({ index }) =>
        hit(
          ctx,
          index,
          'genericTableCell="actions"',
          '[actions] + (actionClick) (menú ⋮ por fila)',
        ),
      ),
  },
  {
    id: 'UI-045',
    title: 'Campo de hora nativo',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      hasComponent(profile, 'generic-time-field') ||
      hasComponent(profile, 'generic-date-time-field')
        ? null
        : 'el kit instalado no trae campos de hora',
    check: ctx =>
      [...tagsIn(ctx, /^input$/)].flatMap(tag => {
        const typeAttr = tag.attrs.find(a => a.name === 'type');
        const type = typeAttr ? staticValue(typeAttr) : null;
        if (type !== 'time' && type !== 'datetime-local') return [];
        const selector = type === 'time' ? 'generic-time-field' : 'generic-date-time-field';
        return hasComponent(ctx.profile, selector)
          ? [hit(ctx, tag.index, `<input type="${type}">`, `<${selector}>`)]
          : [];
      }),
  },
  {
    id: 'UI-046',
    title: 'Modal grande o con formulario',
    severity: 'review',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-modal$/)].flatMap(tag => {
        const sizeAttr = tag.attrs.find(a => a.name === 'size');
        const size = sizeAttr ? staticValue(sizeAttr) : null;
        const fields = [...tag.inner.matchAll(/<(generic-[\w-]+)\b/g)].filter(m =>
          isField(ctx.profile, m[1]),
        ).length;
        const big = size === 'lg' || size === 'xl';
        if (!big && fields < 4) return [];
        return [
          hit(
            ctx,
            tag.index,
            big ? `size="${size}"` : `${fields} campos`,
            'modal solo para confirmar o decidir, sm o md; formularios y detalles en drawer o página',
          ),
        ];
      }),
  },
];

const simple = (id, title, selector, re, used, fix, applies = hasTemplate) => ({
  id,
  title,
  severity: 'suggestion',
  applies,
  requires: selector ? needsComponent(selector) : undefined,
  check: ctx => {
    const source =
      applies === hasTemplate
        ? [...templateMatches(ctx, re)]
        : [...ctx.text.matchAll(re)].map(match => ({ match, index: match.index }));
    return source.map(({ index }) => hit(ctx, index, used, fix));
  },
});

const classMatches = (tag, re) => tag.attrs.some(a => a.name === 'class' && re.test(a.value ?? ''));

const PATTERN_RULES = [
  {
    id: 'UI-050',
    title: 'Paginación propia',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsComponent('generic-pagination'),
    check: ctx => {
      let insideUntil = -1;
      return (
        [...tagsIn(ctx, /^(?!generic-pagination$)/)]
          // A wrapper that only places the kit pagination is the recommended pattern, not a copy.
          .filter(
            tag =>
              classMatches(tag, /\b(pagination|pager)/) &&
              !tag.inner.includes('<generic-pagination'),
          )
          // One finding per pager: skip its own nested pagination elements.
          .filter(tag => {
            if (tag.index < insideUntil) return false;
            insideUntil = tag.end + tag.inner.length;
            return true;
          })
          .map(tag =>
            hit(ctx, tag.index, 'paginación armada a mano', '<generic-pagination> centrada'),
          )
      );
    },
  },
  simple(
    'UI-051',
    'Volver propio',
    'generic-back-link',
    /←[^<]{0,60}?(volver|back)/gi,
    '← Volver',
    '<generic-back-link> o <generic-breadcrumb>',
  ),
  simple(
    'UI-052',
    'Sección desplegable propia',
    'generic-disclosure',
    /<details\b/g,
    '<details>',
    '<generic-disclosure>',
  ),
  simple(
    'UI-053',
    'Barra de progreso propia',
    'generic-progress',
    /role="progressbar"|\[style\.width\.%\]/g,
    'barra de progreso propia',
    '<generic-progress>',
  ),
  {
    id: 'UI-054',
    title: 'Pasos armados a mano',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsComponent('generic-stepper'),
    check: ctx =>
      [...tagsIn(ctx, /^(?!generic-)/)]
        .filter(tag => classMatches(tag, /\b(stepper|steps)\b/))
        .map(tag => hit(ctx, tag.index, 'class="stepper"', '<generic-stepper>')),
  },
  simple(
    'UI-055',
    'Iniciales armadas a mano',
    'generic-avatar',
    /\.charAt\(0\)|\binitials\(/g,
    'iniciales a mano',
    '<generic-avatar [name]="…">',
    path => isTs(path) || path.endsWith('.html'),
  ),
  simple(
    'UI-056',
    'Ícono dibujado a mano',
    'generic-icon',
    /<svg\b/g,
    '<svg>',
    '<generic-icon name="…"> (si falta el ícono, pedirlo al kit)',
  ),
  {
    id: 'UI-057',
    title: 'Carácter usado como ícono',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsComponent('generic-icon'),
    check: ctx =>
      [...templateMatches(ctx, />\s*([←→↑↓✓✔×✕▾▴▸◂⋮])\s*</g)].map(({ match, index }) =>
        hit(
          ctx,
          index + match[0].indexOf(match[1]),
          'carácter como ícono',
          '<generic-icon> (con ariaLabel si está solo en un botón)',
        ),
      ),
  },
  {
    id: 'UI-058',
    title: 'Ayuda con title',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsComponent('generic-tooltip'),
    check: ctx =>
      [...tagsIn(ctx, /^(?!generic-)/)].flatMap(tag =>
        tag.attrs
          .filter(a => a.name === 'title' && !a.event)
          .map(a => hit(ctx, a.index, 'title="…"', '<generic-tooltip>')),
      ),
  },
  simple(
    'UI-059',
    'Diálogo del navegador',
    null,
    /(?<![\w.$])(?:window\.)?(?:confirm|alert)\(\s*['"`]|window\.(?:confirm|alert)\(/g,
    'confirm()/alert()',
    'confirmación en línea con dos generic-button',
    isTs,
  ),
  {
    id: 'UI-060',
    title: 'Spinner de página',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      needsComponent('generic-skeleton')(profile) ??
      needsValue('generic-spinner', 'size', 'sm')(profile),
    check: ctx =>
      [...tagsIn(ctx, /^generic-spinner$/)]
        .filter(tag => !tag.attrs.some(a => a.name === 'size' && staticValue(a) === 'sm'))
        .map(tag =>
          hit(
            ctx,
            tag.index,
            '<generic-spinner>',
            '<generic-skeleton> con la forma del contenido, o botón deshabilitado con "Guardando…"',
          ),
        ),
  },
];

const pageHtml = ctx => ctx.siblings.html ?? ctx.templates.map(t => t.text).join('\n');
const pageCss = ctx => `${ctx.siblings.css ?? ''}\n${ctx.text}`;
const isListPage = ctx => /<generic-table\b|<generic-pagination\b/.test(pageHtml(ctx));
const pageLine = ctx => firstLine(ctx, /@Component\(/) ?? 1;

const LIST_RULES = [
  {
    id: 'UI-070',
    title: 'Listado sin cambio de vista',
    severity: 'review',
    applies: isPage,
    requires: needsComponent('generic-view-toggle'),
    check: ctx =>
      isListPage(ctx) && !/<generic-view-toggle\b/.test(pageHtml(ctx))
        ? [
            {
              line: pageLine(ctx),
              used: 'listado sin generic-view-toggle',
              fix: '<generic-view-toggle> (cards ↔ lista) en la barra',
            },
          ]
        : [],
  },
  {
    id: 'UI-071',
    title: 'Listado sin bloque centrado',
    severity: 'review',
    applies: isPage,
    check: ctx => {
      const css = pageCss(ctx);
      const centered = /max-width\s*:/.test(css) && /margin(-inline)?\s*:[^;]*\bauto\b/.test(css);
      return isListPage(ctx) && !centered
        ? [{ line: pageLine(ctx), used: 'listado a todo el ancho', fix: CENTERED_BLOCK }]
        : [];
    },
  },
  {
    id: 'UI-072',
    title: 'Listado sin estados de carga, vacío o error',
    severity: 'review',
    applies: isPage,
    requires: profile =>
      needsComponent('generic-skeleton')(profile) ?? needsComponent('generic-empty-state')(profile),
    check: ctx => {
      const html = pageHtml(ctx);
      const states = /<generic-skeleton\b/.test(html) && /<generic-empty-state\b/.test(html);
      return isListPage(ctx) && !states
        ? [
            {
              line: pageLine(ctx),
              used: 'faltan estados',
              fix: 'generic-skeleton al cargar; generic-empty-state vacío y con error (con Reintentar)',
            },
          ]
        : [];
    },
  },
  {
    id: 'UI-073',
    title: 'Cantidad de elementos por página fuera de 10, 12 o 20',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...ctx.text.matchAll(/pageSizeOptions\]?\s*=\s*"?\[([\d,\s]+)\]/g)]
        .filter(m =>
          m[1]
            .split(',')
            .map(Number)
            .some(n => !PAGE_SIZES.includes(n)),
        )
        .map(m =>
          hit(ctx, m.index, `[${m[1].trim()}]`, `[${PAGE_SIZES.join(', ')}] (o un subconjunto)`),
        ),
  },
];

const LETTERS = /[A-Za-zÁÉÍÓÚÜáéíóúüÑñ]{2,}/;
const A11Y_TEXT_ATTRS = ['aria-label', 'alt', 'placeholder', 'title', 'label', 'ariaLabel'];
/** Format hints such as a hex color or a URL are not copy to translate. */
const FORMAT_HINT = /^(#?[0-9a-f]{3,8}|https?:\/\/\S*)$/i;
const blank = text => text.replace(/[^\n]/g, ' ');

/** Same-length mask of interpolations, quoted values and control-flow conditions, so a `>` inside them is not read as the end of a tag. */
function maskTemplate(text) {
  let out = text.replace(/\{\{[\s\S]*?\}\}/g, blank).replace(/"[^"]*"|'[^']*'/g, blank);
  for (const match of out.matchAll(/@(?:else\s+)?\w+\s*\(/g)) {
    let depth = 0;
    let end = match.index + match[0].length - 1;
    for (; end < out.length; end++) {
      if (out[end] === '(') depth++;
      if (out[end] === ')' && --depth === 0) break;
    }
    out = out.slice(0, match.index) + blank(out.slice(match.index, end + 1)) + out.slice(end + 1);
  }
  return out;
}

const I18N_RULES = [
  {
    id: 'UI-080',
    title: 'Texto fijo en el template',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      ctx.templates.flatMap(template =>
        [...maskTemplate(template.text).matchAll(/>([^<>]+)</g)].flatMap(match => {
          const text = match[1].replace(/@\w+/g, ' ').replace(/[{}]/g, ' ').replace(/&\w+;/g, ' ');
          const word = LETTERS.exec(text);
          if (!word) return [];
          return [
            hit(
              ctx,
              template.offset + match.index + 1 + word.index,
              text.trim().slice(0, 40),
              "{{ 'clave' | t }}",
            ),
          ];
        }),
      ),
  },
  {
    id: 'UI-081',
    title: 'Nombre accesible fijo',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /./)].flatMap(tag =>
        tag.attrs
          .filter(
            a =>
              !a.bound &&
              !a.event &&
              A11Y_TEXT_ATTRS.includes(a.name) &&
              LETTERS.test(a.value ?? '') &&
              !FORMAT_HINT.test(a.value.trim()),
          )
          .map(a =>
            hit(
              ctx,
              a.index,
              `${a.name}="${a.value}"`,
              `[${a.name === 'aria-label' ? 'attr.aria-label' : a.name}]="'clave' | t"`,
            ),
          ),
      ),
  },
];

/** What only a person can judge; the report prints it as a checklist (rules.md "Human review"). */
export const HUMAN = [
  {
    id: 'H-01',
    title:
      'Cada modal se justifica (confirmar o decidir); formularios y detalles van en drawer o página',
  },
  { id: 'H-02', title: 'Una sola acción principal por zona' },
  {
    id: 'H-03',
    title:
      'Errores: el de un campo o de la carga de pantalla en callout danger junto a lo que falló; el de una acción puntual en toast danger',
  },
  { id: 'H-04', title: 'Los textos de error dicen qué pasó y cómo seguir' },
  { id: 'H-05', title: 'El color nunca es la única señal (estado, nota, dificultad)' },
  {
    id: 'H-06',
    title:
      'Cards: misma disposición en arcade y sobrio; en arcade cuadradas con tpi-card tpi-studs; el color del curso solo en el borde superior',
  },
  {
    id: 'H-07',
    title: 'Cards de listado armadas a mano que podrían ser el componente de card del kit',
  },
  { id: 'H-08', title: 'Mismos datos y acciones en vista de cards y de lista' },
  { id: 'H-09', title: 'Se usa con teclado: foco visible, orden lógico, Esc cierra overlays' },
  { id: 'H-10', title: 'Se ve bien en celular (320px sin scroll horizontal) y con zoom al 200%' },
];

export const RULES = [
  ...STYLE_RULES,
  ...COMPONENT_RULES,
  ...PATTERN_RULES,
  ...LIST_RULES,
  ...I18N_RULES,
];
