/**
 * Community API mock (Tema 08 - Comunidad) for local frontend development.
 *
 * Implements endpoints for:
 *   - Cohort community status & auto-provisioning: GET /api/community/cohorts/:cohortId
 *   - Contextual permissions & role: GET /api/community/cohorts/:cohortId/me
 *   - Official forums: GET/POST /api/community/cohorts/:cohortId/forums, PATCH /api/community/forums/:forumId
 *   - Feed / questions: GET /api/community/cohorts/:cohortId/posts
 *   - Question details & thread: GET /api/community/posts/:postId
 *   - Publishing & answers: POST /api/community/forums/:forumId/posts, POST /api/community/posts/:postId/answers
 *   - Voting: PUT /api/community/posts/:postId/vote, PUT /api/community/answers/:answerId/vote
 *   - Mock control: POST /api/community/mock/toggle
 *
 * Scenarios supported:
 *   1. Active community (default): "Comisión 1W1 - Programación IV"
 *      - Status ACTIVE, can_create_posts = true, "+ Preguntar" visible, no read-only callout.
 *   2. Read-only / archived community (cohortId containing "archivada", "archived", "readonly" or query ?readonly=true):
 *      - "Comisión 1W1 - 2025 (Comunidad Archivada)"
 *      - Status READ_ONLY, can_create_posts = false, "+ Preguntar" hidden, read-only warning callout visible.
 *   3. 409 Conflict scenario (cohortId = "c-409" or "read-only-error"):
 *      - Returns RFC 7807 ProblemDetails with slug "community-read-only" to test guard error handling.
 */

let globalReadOnly = false;

function isReadOnlyCohort(cohortId, req) {
  if (req?.query?.readonly === 'true') return true;
  if (req?.query?.readonly === 'false') return false;
  const lower = String(cohortId).toLowerCase();
  if (
    lower.includes('archived') ||
    lower.includes('archivada') ||
    lower.includes('read-only') ||
    lower.includes('readonly')
  ) {
    return true;
  }
  return globalReadOnly;
}

function sendCommunityReadOnlyProblem(res, detail) {
  res
    .status(409)
    .type('application/problem+json')
    .json({
      type: 'https://tpi.utn.edu.ar/errors/community-read-only',
      title: 'community-read-only',
      status: 409,
      slug: 'community-read-only',
      detail:
        detail ||
        'No se pueden realizar modificaciones porque la comunidad de la cohorte se encuentra en modo solo lectura.',
    });
}

export function registerCommunityMock(app, { requireSession } = {}) {
  // In-memory forums
  const forums = [
    {
      id: 'f-general',
      cohort_id: 'default',
      title: 'General',
      description: 'Consultas generales de la cátedra, anuncios y avisos importantes.',
      display_order: 0,
      is_official: true,
      is_archived: false,
      created_by_user_id: 'profesor-1',
      created_at: '2026-03-01T08:00:00Z',
    },
    {
      id: 'f-tps',
      cohort_id: 'default',
      title: 'Trabajos Prácticos',
      description: 'Dudas sobre los enunciados del TPI, entregas de sprints y rúbricas.',
      display_order: 1,
      is_official: true,
      is_archived: false,
      created_by_user_id: 'profesor-1',
      created_at: '2026-03-01T08:00:00Z',
    },
    {
      id: 'f-parciales',
      cohort_id: 'default',
      title: 'Exámenes y Parciales',
      description: 'Espacio para discutir ejercicios de parciales y finales anteriores.',
      display_order: 2,
      is_official: true,
      is_archived: false,
      created_by_user_id: 'profesor-1',
      created_at: '2026-03-01T08:00:00Z',
    },
  ];

  // In-memory feed posts
  const posts = [
    {
      id: 'p-1',
      forum_id: 'f-general',
      post_type: 'QUESTION',
      title: '¿Cómo configurar el proxy de Angular para pegarle al mock local?',
      content_markdown:
        'Buenas tardes gente, ¿alguien sabe cómo enrutar las peticiones `/api/community` directamente al puerto del mock server local en vez de pasar por Docker? ¡Gracias!',
      status: 'OPEN',
      author: {
        user_id: 'user-lucas',
        display_name: 'Lucas Benítez',
        avatar_url: null,
      },
      tags: [
        { id: 't-1', name: 'angular', normalized_name: 'angular', usage_count: 12 },
        { id: 't-2', name: 'proxy', normalized_name: 'proxy', usage_count: 4 },
      ],
      score: 5,
      upvotes_count: 5,
      downvotes_count: 0,
      my_vote: 0,
      answers_count: 1,
      views_count: 24,
      is_featured: true,
      is_teacher_validated: true,
      has_accepted_answer: true,
      is_deleted: false,
      created_at: '2026-10-22T14:30:00Z',
      updated_at: '2026-10-22T15:00:00Z',
      answers: [
        {
          id: 'ans-1',
          post_id: 'p-1',
          author_user_id: 'user-profe',
          author: {
            user_id: 'user-profe',
            display_name: 'Prof. Martín González',
            avatar_url: null,
          },
          content_markdown:
            '¡Hola Lucas! Podés configurar `proxy.conf.json` agregando la clave `"/api/community"` con destino a `http://localhost:8001`. El mock de `npm run mock:auth` ya responde todo.',
          status: 'PUBLISHED',
          score: 4,
          upvotes_count: 4,
          downvotes_count: 0,
          my_vote: 0,
          is_accepted: true,
          is_teacher_validated: true,
          is_deleted: false,
          created_at: '2026-10-22T15:00:00Z',
          updated_at: '2026-10-22T15:00:00Z',
          comments: [],
        },
      ],
      comments: [],
      attachments: [],
    },
    {
      id: 'p-2',
      forum_id: 'f-tps',
      post_type: 'QUESTION',
      title: 'Duda con la validación de permisos en el backend de Spring Boot',
      content_markdown:
        'Hola a todos. En la HU-C1.2 tenemos que validar si una cohorte está en modo solo lectura. ¿El backend devuelve un HTTP 409 con el slug `community-read-only`?',
      status: 'OPEN',
      author: {
        user_id: 'user-camila',
        display_name: 'Camila Gómez',
        avatar_url: null,
      },
      tags: [
        { id: 't-3', name: 'spring-boot', normalized_name: 'spring-boot', usage_count: 18 },
        { id: 't-4', name: 'seguridad', normalized_name: 'seguridad', usage_count: 7 },
      ],
      score: 3,
      upvotes_count: 3,
      downvotes_count: 0,
      my_vote: 0,
      answers_count: 0,
      views_count: 11,
      is_featured: false,
      is_teacher_validated: false,
      has_accepted_answer: false,
      is_deleted: false,
      created_at: '2026-10-23T10:15:00Z',
      updated_at: '2026-10-23T10:15:00Z',
      answers: [],
      comments: [],
      attachments: [],
    },
  ];

  // Helper to toggle mock read-only on the fly
  app.post('/api/community/mock/toggle', (req, res) => {
    if (typeof req.body?.readOnly === 'boolean') {
      globalReadOnly = req.body.readOnly;
    } else {
      globalReadOnly = !globalReadOnly;
    }
    res.json({ ok: true, readOnly: globalReadOnly });
  });

  app.get('/api/community/mock/status', (_req, res) => {
    res.json({ readOnly: globalReadOnly });
  });

  // 1. GET Cohort Community info
  app.get('/api/community/cohorts/:cohortId', (req, res) => {
    const { cohortId } = req.params;

    // Simulate 409 error scenario if requested by ID
    if (cohortId === 'c-409' || cohortId === 'read-only-error') {
      return sendCommunityReadOnlyProblem(res);
    }

    const readOnly = isReadOnlyCohort(cohortId, req);

    res.json({
      id: `comm-${cohortId}`,
      cohort_id: cohortId,
      course_base_id: 'course-p4',
      name: readOnly
        ? 'Comisión 1W1 - 2025 (Comunidad Archivada)'
        : 'Comisión 1W1 - Programación IV',
      status: readOnly ? 'READ_ONLY' : 'ACTIVE',
      created_at: '2026-03-01T08:00:00Z',
      archived_at: readOnly ? '2026-10-01T00:00:00Z' : null,
      cohort_color: readOnly ? '#64748b' : '#0d9488',
    });
  });

  // 2. GET Caller Context & Permissions (GET /api/community/cohorts/:cohortId/me)
  app.get('/api/community/cohorts/:cohortId/me', (req, res) => {
    const { cohortId } = req.params;

    if (cohortId === 'c-409' || cohortId === 'read-only-error') {
      return sendCommunityReadOnlyProblem(res);
    }

    const readOnly = isReadOnlyCohort(cohortId, req);

    res.json({
      user_id: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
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

  // 3. GET Official Forums
  app.get('/api/community/cohorts/:cohortId/forums', (req, res) => {
    const { cohortId } = req.params;
    if (cohortId === 'c-409' || cohortId === 'read-only-error') {
      return sendCommunityReadOnlyProblem(res);
    }

    res.json(forums.map(f => ({ ...f, cohort_id: cohortId })));
  });

  // 4. POST Create Forum
  app.post('/api/community/cohorts/:cohortId/forums', (req, res) => {
    const { cohortId } = req.params;
    if (isReadOnlyCohort(cohortId, req)) {
      return sendCommunityReadOnlyProblem(
        res,
        'No se pueden crear foros porque la comunidad está en modo solo lectura.',
      );
    }

    const newForum = {
      id: `f-${Date.now()}`,
      cohort_id: cohortId,
      title: req.body?.title || 'Nuevo Foro',
      description: req.body?.description || null,
      display_order: forums.length,
      is_official: true,
      is_archived: false,
      created_by_user_id: 'profesor-1',
      created_at: new Date().toISOString(),
    };
    forums.push(newForum);
    res.status(201).json(newForum);
  });

  // 5. PATCH Update Forum
  app.patch('/api/community/forums/:forumId', (req, res) => {
    const { forumId } = req.params;
    const forum = forums.find(f => f.id === forumId);
    if (!forum) {
      return res.status(404).json({ error: 'Foro no encontrado' });
    }
    if (isReadOnlyCohort(forum.cohort_id, req)) {
      return sendCommunityReadOnlyProblem(
        res,
        'No se pueden modificar foros porque la comunidad está en modo solo lectura.',
      );
    }

    if (req.body?.title !== undefined) forum.title = req.body.title;
    if (req.body?.description !== undefined) forum.description = req.body.description;
    if (req.body?.is_archived !== undefined) forum.is_archived = req.body.is_archived;
    if (req.body?.display_order !== undefined) forum.display_order = req.body.display_order;

    res.json(forum);
  });

  // 6. GET Feed Posts (GET /api/community/cohorts/:cohortId/posts)
  app.get('/api/community/cohorts/:cohortId/posts', (req, res) => {
    const { cohortId } = req.params;
    if (cohortId === 'c-409' || cohortId === 'read-only-error') {
      return sendCommunityReadOnlyProblem(res);
    }

    const forumId = req.query.forum_id;
    let filtered = posts;
    if (forumId) {
      filtered = filtered.filter(p => p.forum_id === forumId);
    }
    if (req.query.q) {
      const q = String(req.query.q).toLowerCase();
      filtered = filtered.filter(
        p => p.title.toLowerCase().includes(q) || p.content_markdown.toLowerCase().includes(q),
      );
    }

    const page = parseInt(req.query.page, 10) || 0;
    const size = parseInt(req.query.size, 10) || 20;

    res.json({
      items: filtered.slice(page * size, (page + 1) * size),
      page,
      size,
      total: filtered.length,
    });
  });

  // 7. POST Create Question (POST /api/community/forums/:forumId/posts)
  app.post('/api/community/forums/:forumId/posts', (req, res) => {
    const { forumId } = req.params;
    const forum = forums.find(f => f.id === forumId) || forums[0];

    if (isReadOnlyCohort(forum?.cohort_id, req)) {
      return sendCommunityReadOnlyProblem(
        res,
        'No se pueden publicar preguntas porque la comunidad está en modo solo lectura.',
      );
    }

    const newPost = {
      id: `p-${Date.now()}`,
      forum_id: forumId,
      post_type: req.body?.post_type || 'QUESTION',
      title: req.body?.title || 'Nueva pregunta',
      content_markdown: req.body?.content_markdown || '',
      status: 'OPEN',
      author: {
        user_id: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
        display_name: 'Alumno Actual',
        avatar_url: null,
      },
      tags: (req.body?.tags || []).map((t, i) => ({
        id: `t-new-${i}`,
        name: t,
        normalized_name: String(t).toLowerCase(),
        usage_count: 1,
      })),
      score: 0,
      upvotes_count: 0,
      downvotes_count: 0,
      my_vote: 0,
      answers_count: 0,
      views_count: 1,
      is_featured: false,
      is_teacher_validated: false,
      has_accepted_answer: false,
      is_deleted: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      answers: [],
      comments: [],
      attachments: [],
    };

    posts.unshift(newPost);
    res.status(201).json(newPost);
  });

  // 8. GET Post Details & Thread (GET /api/community/posts/:postId)
  app.get('/api/community/posts/:postId', (req, res) => {
    const { postId } = req.params;
    const post = posts.find(p => p.id === postId);
    if (!post) {
      return res.status(404).json({ error: 'Pregunta no encontrada' });
    }

    res.json({
      id: post.id,
      cohort_id: 'default',
      forum_id: post.forum_id,
      author_user_id: post.author.user_id,
      author: post.author,
      post_type: post.post_type,
      title: post.title,
      content_markdown: post.content_markdown,
      status: post.status,
      score: post.score,
      upvotes_count: post.upvotes_count,
      downvotes_count: post.downvotes_count,
      my_vote: post.my_vote,
      answers_count: post.answers.length,
      views_count: post.views_count,
      is_featured: post.is_featured,
      is_teacher_validated: post.is_teacher_validated,
      is_deleted: post.is_deleted,
      created_at: post.created_at,
      updated_at: post.updated_at,
      tags: post.tags,
      attachments: post.attachments,
      comments: post.comments,
      answers: post.answers,
      page: 0,
      size: 50,
      total_answers: post.answers.length,
      total_pages: 1,
    });
  });

  // 9. POST Answer to Post (POST /api/community/posts/:postId/answers)
  app.post('/api/community/posts/:postId/answers', (req, res) => {
    const { postId } = req.params;
    const post = posts.find(p => p.id === postId);
    if (!post) {
      return res.status(404).json({ error: 'Pregunta no encontrada' });
    }

    if (isReadOnlyCohort('default', req)) {
      return sendCommunityReadOnlyProblem(
        res,
        'No se pueden enviar respuestas porque la comunidad está en modo solo lectura.',
      );
    }

    const newAnswer = {
      id: `ans-${Date.now()}`,
      post_id: postId,
      author_user_id: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
      author: {
        user_id: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
        display_name: 'Alumno Actual',
        avatar_url: null,
      },
      content_markdown: req.body?.content_markdown || '',
      status: 'PUBLISHED',
      score: 0,
      upvotes_count: 0,
      downvotes_count: 0,
      my_vote: 0,
      is_accepted: false,
      is_teacher_validated: false,
      is_deleted: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      comments: [],
    };

    post.answers.push(newAnswer);
    post.answers_count = post.answers.length;
    res.status(201).json(newAnswer);
  });

  // 10. PUT Vote Post
  app.put('/api/community/posts/:postId/vote', (req, res) => {
    const { postId } = req.params;
    const post = posts.find(p => p.id === postId);
    if (!post) {
      return res.status(404).json({ error: 'Post no encontrado' });
    }
    const val = req.body?.value === 1 ? 1 : req.body?.value === -1 ? -1 : 0;
    post.my_vote = post.my_vote === val ? 0 : val;
    res.json({
      score: post.score + post.my_vote,
      upvotes_count: post.upvotes_count,
      downvotes_count: post.downvotes_count,
      user_vote: post.my_vote,
    });
  });
}
