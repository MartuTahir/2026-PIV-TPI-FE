import { randomUUID } from 'node:crypto';

/**
 * Mock endpoints for cohort community (Tema 08 - Grupo 8),
 * supporting forums, paginated feed of posts, thread detail, voting,
 * active vs read-only (archived) modes, and 409 conflict scenario.
 */
export function registerCommunityMock(app) {
  const base = '/api/community';

  let globalReadOnlyState = false;

  function isReadOnly(req, cohortId) {
    if (req.query.readonly === 'true' || req.query.read_only === 'true') return true;
    if (req.query.readonly === 'false' || req.query.read_only === 'false') return false;
    const lower = (cohortId || '').toLowerCase();
    if (lower.includes('archived') || lower.includes('readonly') || lower.includes('read-only')) {
      return true;
    }
    return globalReadOnlyState;
  }

  function is409Scenario(req, cohortId) {
    if (req.query.scenario === '409' || req.query.conflict === 'true') return true;
    return (cohortId || '').toLowerCase().includes('409');
  }

  function sendCommunityReadOnlyConflict(res, cohortId) {
    res.status(409).json({
      type: 'https://tpi.utn.edu.ar/errors/community-read-only',
      title: 'community-read-only',
      status: 409,
      detail: 'Esta comunidad está archivada y se encuentra en modo solo lectura.',
      instance: `/api/community/cohorts/${cohortId}`,
      request_id: randomUUID(),
    });
  }

  const initialPosts = [
    {
      id: 'post-1',
      forum_id: 'f-general',
      post_type: 'QUESTION',
      title: '¿Cómo implementar ChangeDetectionStrategy.OnPush correctamente con Signals?',
      status: 'OPEN',
      author: {
        user_id: 'u-1',
        display_name: 'Martín Gómez',
        avatar_url: null,
      },
      tags: [
        { id: 't-angular', name: 'Angular', normalized_name: 'angular', usage_count: 14 },
        { id: 't-signals', name: 'Signals', normalized_name: 'signals', usage_count: 9 },
      ],
      score: 18,
      answers_count: 4,
      is_featured: true,
      has_accepted_answer: true,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
    {
      id: 'post-2',
      forum_id: 'f-practicos',
      post_type: 'QUESTION',
      title: 'TP3: Error de compilación al inyectar HttpGenericService en Zoneless',
      status: 'OPEN',
      author: {
        user_id: 'u-2',
        display_name: 'Sofía Rossi',
        avatar_url: null,
      },
      tags: [
        { id: 't-tp3', name: 'TP3', normalized_name: 'tp3', usage_count: 6 },
        { id: 't-zoneless', name: 'Zoneless', normalized_name: 'zoneless', usage_count: 4 },
      ],
      score: 7,
      answers_count: 1,
      is_featured: false,
      has_accepted_answer: false,
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    },
    {
      id: 'post-3',
      forum_id: 'f-teoria',
      post_type: 'QUESTION',
      title: 'Duda sobre complejidad temporal en algoritmos de árbol B+ y hash distribuido',
      status: 'OPEN',
      author: {
        user_id: 'u-3',
        display_name: 'Lucas Benítez',
        avatar_url: null,
      },
      tags: [
        { id: 't-algoritmos', name: 'Algoritmos', normalized_name: 'algoritmos', usage_count: 8 },
        { id: 't-arboles', name: 'Estructuras', normalized_name: 'estructuras', usage_count: 3 },
      ],
      score: 12,
      answers_count: 0,
      is_featured: false,
      has_accepted_answer: false,
      created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'post-4',
      forum_id: 'f-general',
      post_type: 'CHALLENGE_RESOLUTION',
      title: 'Resolución Desafío 2: Consulta SQL con Window Functions y CTEs optimizadas',
      status: 'OPEN',
      author: {
        user_id: 'u-4',
        display_name: 'Valentina Cruz',
        avatar_url: null,
      },
      tags: [
        { id: 't-sql', name: 'SQL', normalized_name: 'sql', usage_count: 11 },
        { id: 't-desafios', name: 'Desafíos', normalized_name: 'desafios', usage_count: 5 },
      ],
      score: 25,
      answers_count: 5,
      is_featured: true,
      has_accepted_answer: true,
      created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    },
    {
      id: 'post-5',
      forum_id: 'f-practicos',
      post_type: 'QUESTION',
      title:
        '¿Qué librería de tokens de diseño se debe consumir en los estilos de cada componente?',
      status: 'OPEN',
      author: {
        user_id: 'u-5',
        display_name: 'Joaquín Silva',
        avatar_url: null,
      },
      tags: [
        { id: 't-ui', name: 'UI-Kit', normalized_name: 'ui-kit', usage_count: 15 },
        { id: 't-css', name: 'Tokens', normalized_name: 'tokens', usage_count: 7 },
      ],
      score: 3,
      answers_count: 0,
      is_featured: false,
      has_accepted_answer: false,
      created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    },
  ];

  // GET /api/community/cohorts/:cohortId
  app.get(`${base}/cohorts/:cohortId`, (req, res) => {
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    const readOnly = isReadOnly(req, cohortId);

    res.json({
      id: `comm-${cohortId}`,
      cohort_id: cohortId,
      course_base_id: 'course-base-p4',
      name: `Comunidad Cohorte ${cohortId}`,
      status: readOnly ? 'READ_ONLY' : 'ACTIVE',
      created_at: '2026-10-15T12:00:00Z',
      archived_at: readOnly ? '2026-10-19T18:00:00Z' : null,
    });
  });

  // GET /api/community/cohorts/:cohortId/me
  app.get(`${base}/cohorts/:cohortId/me`, (req, res) => {
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    const readOnly = isReadOnly(req, cohortId);

    res.json({
      user_id: 'user-mock-123',
      cohort_id: cohortId,
      cohort_role: 'STUDENT',
      is_cohort_moderator: false,
      is_read_only: readOnly,
      permissions: {
        can_create_posts: !readOnly,
        can_reply: !readOnly,
        can_vote: !readOnly,
        can_edit_tags_and_titles: false,
        can_close_questions: false,
        can_mark_duplicates: false,
        can_hide_content: false,
        can_manage_reports: false,
        can_validate_officially: false,
        can_lock_posts: false,
        can_feature_posts: false,
        can_assign_moderators: false,
        can_view_audit: false,
        can_create_forums: false,
      },
    });
  });

  // GET /api/community/cohorts/:cohortId/forums
  app.get(`${base}/cohorts/:cohortId/forums`, (req, res) => {
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    res.json([
      {
        id: 'f-general',
        cohort_id: cohortId,
        title: 'General',
        description: 'Consultas generales del curso y anuncios de la cátedra',
        display_order: 1,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
      {
        id: 'f-practicos',
        cohort_id: cohortId,
        title: 'Trabajos Prácticos',
        description: 'Dudas y consultas sobre los TPs y entregas',
        display_order: 2,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
      {
        id: 'f-teoria',
        cohort_id: cohortId,
        title: 'Teoría y Algoritmos',
        description: 'Debates conceptuales y preguntas de examen',
        display_order: 3,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
    ]);
  });

  // GET /api/community/cohorts/:cohortId/posts (feed)
  app.get(`${base}/cohorts/:cohortId/posts`, (req, res) => {
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    let posts = [...initialPosts];

    // Filter by forum
    if (req.query.forum_id) {
      posts = posts.filter(p => p.forum_id === req.query.forum_id);
    }

    // Filter by search query
    if (req.query.q) {
      const q = String(req.query.q).toLowerCase().trim();
      posts = posts.filter(
        p =>
          p.title.toLowerCase().includes(q) ||
          p.tags.some(t => t.name.toLowerCase().includes(q) || t.normalized_name.includes(q)),
      );
    }

    // Filter by tag
    if (req.query.tag) {
      const tagQuery = String(req.query.tag).toLowerCase().trim();
      posts = posts.filter(p =>
        p.tags.some(t => t.name.toLowerCase() === tagQuery || t.normalized_name === tagQuery),
      );
    }

    // Tab sort / filter
    const tab = req.query.tab || 'recent';
    if (tab === 'popular') {
      posts.sort((a, b) => b.score - a.score);
    } else if (tab === 'unanswered') {
      posts = posts.filter(p => p.answers_count === 0);
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else if (tab === 'featured') {
      posts = posts.filter(p => p.is_featured);
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else if (tab === 'resolutions') {
      posts = posts.filter(p => p.post_type === 'CHALLENGE_RESOLUTION');
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else {
      // 'recent'
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    const page = Math.max(0, parseInt(req.query.page, 10) || 0);
    const size = Math.max(1, parseInt(req.query.size, 10) || 20);
    const total = posts.length;
    const paginated = posts.slice(page * size, (page + 1) * size);

    res.json({
      items: paginated,
      page,
      size,
      total,
    });
  });

  // GET /api/community/posts/:postId (Thread Detail)
  app.get(`${base}/posts/:postId`, (req, res) => {
    const { postId } = req.params;
    const post = initialPosts.find(p => p.id === postId) || initialPosts[0];

    res.json({
      id: post.id,
      cohort_id: 'c1',
      forum_id: post.forum_id,
      author_user_id: post.author.user_id,
      author: post.author,
      post_type: post.post_type,
      title: post.title,
      content_markdown:
        'Buenas tardes gente,\n\n¿Podrían darme una mano con esto? Estoy revisando la arquitectura del proyecto y me surge la duda de cómo asegurar reactividad pura sin ciclos con los Signals de Angular 22.\n\n```typescript\nreadonly count = signal(0);\nreadonly double = computed(() => this.count() * 2);\n```\n\n¡Gracias de antemano!',
      status: post.status,
      score: post.score,
      upvotes_count: post.score,
      downvotes_count: 0,
      my_vote: null,
      answers_count: post.answers_count,
      views_count: 42,
      is_featured: post.is_featured,
      is_teacher_validated: post.has_accepted_answer,
      is_deleted: false,
      created_at: post.created_at,
      updated_at: post.created_at,
      tags: post.tags,
      attachments: [],
      comments: [],
      answers: post.has_accepted_answer
        ? [
            {
              id: 'ans-1',
              post_id: post.id,
              author_user_id: 'u-docente',
              author: {
                user_id: 'u-docente',
                display_name: 'Prof. Carlos Sánchez',
                avatar_url: null,
              },
              content_markdown:
                '¡Excelente pregunta! La clave está en no emitir efectos colaterales dentro de los `computed()`. Toda mutación debe ser disparada por eventos de usuario o suscripciones en el store.',
              score: 15,
              upvotes_count: 15,
              downvotes_count: 0,
              my_vote: null,
              is_accepted: true,
              is_teacher_validated: true,
              is_author_accepted: true,
              created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
              updated_at: new Date(Date.now() - 3600 * 1000).toISOString(),
              comments: [],
            },
          ]
        : [],
      page: 0,
      size: 50,
      total_answers: post.has_accepted_answer ? 1 : 0,
      totalPages: 1,
    });
  });

  // PUT /api/community/posts/:postId/vote
  app.put(`${base}/posts/:postId/vote`, (req, res) => {
    const { postId } = req.params;
    const post = initialPosts.find(p => p.id === postId);
    const value = req.body?.value;
    const delta = value === 'UP' ? 1 : value === 'DOWN' ? -1 : 0;
    const newScore = (post?.score ?? 0) + delta;

    res.json({
      target_id: postId,
      target_type: 'POST',
      new_score: newScore,
      user_vote: value,
    });
  });

  // Dev helper to toggle global mock read-only mode on the fly
  app.post(`${base}/mock/toggle`, (req, res) => {
    globalReadOnlyState = !globalReadOnlyState;
    res.json({
      message: `Community mock readOnly is now ${globalReadOnlyState}`,
      isReadOnly: globalReadOnlyState,
    });
  });

  // POST questions
  app.post(`${base}/cohorts/:cohortId/questions`, (req, res) => {
    const { cohortId } = req.params;
    if (isReadOnly(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }
    const newPost = {
      id: `post-${randomUUID()}`,
      forum_id: req.body?.forum_id || 'f-general',
      post_type: 'QUESTION',
      title: req.body?.title || 'Nueva consulta',
      status: 'OPEN',
      author: {
        user_id: 'user-mock-123',
        display_name: 'Usuario Alumno',
        avatar_url: null,
      },
      tags: [],
      score: 0,
      answers_count: 0,
      is_featured: false,
      has_accepted_answer: false,
      created_at: new Date().toISOString(),
    };
    initialPosts.unshift(newPost);
    res.status(201).json(newPost);
  });
  // --- Cohort & Course mocks to satisfy course layout guards during local dev ---
  app.get('/api/course/students/me/pending-surveys', (req, res) => {
    res.json([]);
  });

  app.get('/api/course/course-cohorts/:cohortId/membership', (req, res) => {
    const { cohortId } = req.params;
    res.json({
      course_cohort_id: cohortId,
      role: 'STUDENT',
      can_read: true,
      can_write: true,
    });
  });

  app.get('/api/course/course-cohorts/:cohortId', (req, res) => {
    const { cohortId } = req.params;
    res.json({
      id: cohortId,
      course_base_id: 'course-base-p4',
      course_base_name: 'Programación IV',
      status: 'ACTIVE',
      start_date: '2026-03-01T00:00:00Z',
      end_date: '2026-11-30T00:00:00Z',
      is_active: true,
      short_description: 'Comisión 2K6 - 2026',
    });
  });

  app.get('/api/course/course-cohorts/me', (req, res) => {
    res.json({
      content: [
        {
          id: 'c-active',
          course_base_name: 'Programación IV',
          status: 'ACTIVE',
        },
      ],
      total_elements: 1,
    });
  });

  app.get('/api/course/course-cohorts/:cohortId/sections', (req, res) => {
    const { cohortId } = req.params;
    res.json({
      content: [
        {
          id: 'sec-1',
          course_cohort_id: cohortId,
          title: 'Unidad 1: Arquitectura y Componentes',
          description: 'Fundamentos de Angular y Single Page Applications',
          order_index: 0,
          parent_section_id: null,
          is_visible: true,
          active_activity_count: 2,
          access_state: 'AVAILABLE',
        },
      ],
      page: 0,
      size: 50,
      total_elements: 1,
      total_pages: 1,
    });
  });

  app.get('/api/course/enrollments/me', (req, res) => {
    res.json([]);
  });
}
