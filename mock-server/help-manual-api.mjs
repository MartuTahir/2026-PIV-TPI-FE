/**
 * Help Center mock: the structured manual of llm-service (`GET /api/llm/v1/help/features` and
 * `/features/{number}`), with the shapes of the backend SDD (snake_case, blocks already split in
 * items). Local development ONLY: the content is a short excerpt of the administrators' manual.
 *
 * Guide 12.3 carries a `route`; 12.2 does not, so both states of "Abrir la pantalla" can be seen.
 */

const MANUAL = { audience: 'ADMIN', version: 3, activated_at: '2026-11-08T14:02:11Z' };
const GROUP = {
  number: 12,
  title: 'Monitoreo, reportes, configuración e inteligencia artificial de la plataforma',
};

const item = (label, text, children = []) => ({ label, text, children });

const GUIDES = {
  12.1: {
    title: 'Consultar el Resumen general del estado de la plataforma',
    purpose:
      'El «Resumen» es la pantalla de inicio de la administración: reúne alertas abiertas, alumnos en riesgo y satisfacción.',
    route: '/admin',
    location: ['Menú lateral', '«Resumen»'],
    blocks: [
      [
        'LOGICA',
        4,
        [item('Condiciones previas', 'Necesitás una cuenta con rol de administrador.')],
      ],
      ['PROCEDIMIENTO', 4, [item(null, 'Entrá a «Resumen» desde el menú lateral.')]],
    ],
  },
  12.2: {
    title: 'Configurar umbrales de alerta para vigilar los indicadores de los cursos',
    purpose:
      'Un umbral fija el rango aceptable de un indicador y genera una alerta cuando sale de él.',
    route: null,
    location: ['Menú lateral', '«Monitoreo»', 'pestaña «Alertas y umbrales»'],
    blocks: [
      [
        'LOGICA',
        4,
        [
          item('Condiciones previas', 'Rol de administrador.'),
          item('Frecuencia de medición', 'Los umbrales habilitados se miden cada 15 minutos.'),
        ],
      ],
      [
        'PROCEDIMIENTO',
        4,
        [
          item(null, 'Tocá «Nuevo umbral».'),
          item(null, 'En «Indicador a monitorear» (obligatorio), elegí el indicador.'),
          item(null, 'Tocá «Crear umbral».'),
        ],
      ],
      [
        'RESULTADO',
        5,
        [item('Respuesta visual inmediata', 'Aparece «Umbral creado correctamente.».')],
      ],
      [
        'ERRORES',
        5,
        [
          item('«Ya existe un umbral para el indicador…»', 'Editá el umbral existente.'),
          item('Reversibilidad', 'Eliminarlo no se puede deshacer.'),
        ],
      ],
    ],
    references: ['12.3'],
  },
  12.3: {
    title: 'Revisar las alertas activas y notificar a los alumnos afectados',
    purpose:
      'La pestaña «Alertas» lista las alertas que generaron los umbrales. Desde una alerta de un curso podés avisarles a los alumnos afectados.',
    route: '/admin/alerts',
    location: ['Menú lateral', '«Monitoreo»', 'pestaña «Alertas y umbrales»', 'pestaña «Alertas»'],
    blocks: [
      [
        'LOGICA',
        4,
        [
          item(
            'Condiciones previas',
            'Rol de administrador y al menos un umbral habilitado (ver 12.2).',
          ),
          item(
            'Reglas y límites operativos',
            'Una alerta sigue «Activa» mientras el valor esté fuera del rango.',
            [
              '«Notificar Alumnos» aparece una sola vez por alerta.',
              'Las alertas globales no se notifican a alumnos.',
            ],
          ),
        ],
      ],
      [
        'PROCEDIMIENTO',
        4,
        [
          item(null, 'Buscá la alerta con el campo «Buscar alertas».'),
          item(null, 'En una alerta activa de un curso, tocá «Notificar Alumnos».'),
          item(null, 'Tocá «Enviar notificación».'),
        ],
      ],
      [
        'RESULTADO',
        5,
        [
          item(
            'Respuesta visual inmediata',
            'Aparece «Notificación enviada a los alumnos afectados.».',
          ),
          item('Transición de estados', 'La alerta sigue su ciclo normal.'),
        ],
      ],
      [
        'ERRORES',
        5,
        [
          item('«No se pudieron cargar los alumnos afectados»', 'Tocá reintentar antes de enviar.'),
          item('Límites de capacidad', 'Una sola notificación por alerta.'),
          item('Reversibilidad', 'Una notificación enviada no se puede retirar.'),
        ],
      ],
    ],
    references: ['12.2'],
  },
};

const LABELS = {
  LOGICA: 'Cómo funciona',
  UBICACION: 'Dónde encontrarlo',
  PROCEDIMIENTO: 'Paso a paso',
  RESULTADO: 'Qué esperar',
  ERRORES: 'Errores comunes, límites y reversibilidad',
};

export function registerHelpManualMock(app, { requireSession }) {
  app.get('/api/llm/v1/help/features', (req, res) => {
    if (!requireSession(req, res)) return;
    res.json({
      manual: MANUAL,
      groups: [
        {
          ...GROUP,
          features: Object.entries(GUIDES).map(([number, guide]) => ({
            number,
            title: guide.title,
            purpose: guide.purpose,
          })),
        },
      ],
    });
  });

  app.get('/api/llm/v1/help/features/:number', (req, res) => {
    if (!requireSession(req, res)) return;
    const guide = GUIDES[req.params.number];
    if (!guide) {
      res.status(404).json({ title: 'Not found', status: 404, code: 'NOT_FOUND' });
      return;
    }
    res.json({
      number: req.params.number,
      title: guide.title,
      purpose: guide.purpose,
      group: GROUP,
      manual: MANUAL,
      location: guide.location,
      route: guide.route,
      blocks: guide.blocks.map(([type, page, items]) => ({
        type,
        label: LABELS[type],
        page,
        items,
      })),
      references: (guide.references ?? []).map(number => ({ number, title: GUIDES[number].title })),
    });
  });
}
