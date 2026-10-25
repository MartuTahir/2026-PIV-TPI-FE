/**
 * Mock server module for Community & Teacher Validation (HU-C4.3-T2).
 *
 * Provides endpoints for /api/community:
 * - Cohort access & permissions (GET /cohorts/:cohortId/me, /cohorts/:cohortId, /cohorts/:cohortId/forums)
 * - Thread details with answers (GET /posts/:postId)
 * - Teacher validation toggle for posts (POST/DELETE /posts/:postId/validation)
 * - Teacher validation toggle for answers (POST/DELETE /answers/:answerId/validation)
 * - Interaction mocks: votes and answers
 */

const posts = new Map();

function createDefaultPost(postId, cohortId = 'cohort-1') {
  return {
    id: postId,
    cohort_id: cohortId,
    forum_id: 'forum-1',
    author_user_id: '00000000-0000-4000-8000-000000000004',
    author: {
      user_id: '00000000-0000-4000-8000-000000000004',
      display_name: 'Estudiante Demo',
      avatar_url: null,
    },
    post_type: 'CHALLENGE_RESOLUTION',
    challenge_id: 'challenge-101',
    title: 'Resolución: Optimización de consultas con índices B-Tree',
    content_markdown:
      '¡Buenas! Comparto mi resolución para el desafío de SQL con índices compuestos:\n\n' +
      '```sql\n' +
      '-- Creación del índice para acelerar el filtrado por cohorte y fecha\n' +
      'CREATE INDEX idx_orders_cohort_date ON orders(cohort_id, created_at DESC);\n\n' +
      'EXPLAIN ANALYZE\n' +
      'SELECT * FROM orders WHERE cohort_id = 1 ORDER BY created_at DESC LIMIT 10;\n' +
      '```\n\n' +
      '¿Qué les parece? ¿Cumple con las restricciones de costo del motor?',
    status: 'OPEN',
    score: 12,
    upvotes_count: 12,
    downvotes_count: 0,
    my_vote: 0,
    answers_count: 1,
    views_count: 48,
    is_featured: false,
    is_teacher_validated: false,
    is_deleted: false,
    created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    tags: [
      { id: 1, name: 'sql', slug: 'sql' },
      { id: 2, name: 'desafío', slug: 'desafio' },
      { id: 3, name: 'índices', slug: 'indices' },
    ],
    attachments: [],
    comments: [],
    answers: [
      {
        id: 'answer-1',
        post_id: postId,
        author_user_id: '00000000-0000-4000-8000-000000000004',
        author: {
          user_id: '00000000-0000-4000-8000-000000000004',
          display_name: 'Compañero Ayudante',
          avatar_url: null,
        },
        content_markdown:
          '¡Excelente solución! Al colocar primero la columna de igualdad (`cohort_id`) y luego la de ordenamiento (`created_at DESC`), el planificador de PostgreSQL hace un **Index Scan** directo sin Sort en memoria.\n\n' +
          'Cumple perfectamente con el criterio de aceptación del desafío.',
        score: 6,
        upvotes_count: 6,
        downvotes_count: 0,
        my_vote: 0,
        is_accepted: false,
        is_teacher_validated: false,
        is_hidden: false,
        is_deleted: false,
        created_at: new Date(Date.now() - 3600000 * 12).toISOString(),
        updated_at: new Date(Date.now() - 3600000 * 12).toISOString(),
        comments: [],
      },
    ],
    agent_notes: [],
    page: 0,
    size: 50,
    total_answers: 1,
    total_pages: 1,
  };
}

function getOrCreatePost(postId, cohortId = 'cohort-1') {
  if (!posts.has(postId)) {
    posts.set(postId, createDefaultPost(postId, cohortId));
  }
  return posts.get(postId);
}

export function registerCommunityMock(app) {
  // 1. Current cohort caller role & permissions
  app.get('/api/community/cohorts/:cohortId/me', (req, res) => {
    const cohortId = req.params.cohortId;
    res.status(200).json({
      user_id: '00000000-0000-4000-8000-000000000002',
      cohort_id: cohortId,
      cohort_role: 'PROFESSOR',
      is_cohort_moderator: true,
      is_read_only: false,
      permissions: {
        can_create_posts: true,
        can_reply: true,
        can_vote: true,
        can_edit_tags_and_titles: true,
        can_close_questions: true,
        can_mark_duplicates: true,
        can_hide_content: true,
        can_manage_reports: true,
        can_validate_officially: true,
        can_lock_posts: true,
        can_feature_posts: true,
        can_assign_moderators: true,
        can_view_audit: true,
        can_create_forums: true,
      },
    });
  });

  // 2. Cohort community details
  app.get('/api/community/cohorts/:cohortId', (req, res) => {
    const cohortId = req.params.cohortId;
    res.status(200).json({
      id: `community-${cohortId}`,
      cohort_id: cohortId,
      course_base_id: 'course-1',
      name: 'Comunidad Programación IV',
      status: 'ACTIVE',
      created_at: '2026-01-01T00:00:00Z',
      archived_at: null,
      cohort_color: '#2563EB',
    });
  });

  // 3. Cohort official forums
  app.get('/api/community/cohorts/:cohortId/forums', (req, res) => {
    const cohortId = req.params.cohortId;
    res.status(200).json([
      {
        id: 'forum-1',
        cohort_id: cohortId,
        title: 'Consultas y Desafíos',
        description: 'Foro oficial de la materia para resolución de desafíos prácticos',
        display_order: 1,
        is_official: true,
        is_archived: false,
        created_by_user_id: '00000000-0000-4000-8000-000000000002',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
  });

  // 4. Cohort feed
  app.get('/api/community/cohorts/:cohortId/posts', (req, res) => {
    const cohortId = req.params.cohortId;
    const post = getOrCreatePost('post-1', cohortId);
    res.status(200).json({
      items: [
        {
          id: post.id,
          forum_id: post.forum_id,
          post_type: post.post_type,
          title: post.title,
          status: post.status,
          author: post.author,
          tags: post.tags,
          score: post.score,
          answers_count: post.answers_count,
          is_featured: post.is_featured,
          has_accepted_answer: false,
          created_at: post.created_at,
        },
      ],
      page: 0,
      size: 20,
      total: 1,
    });
  });

  // 5. Post thread details
  app.get('/api/community/posts/:postId', (req, res) => {
    const post = getOrCreatePost(req.params.postId);
    res.status(200).json(post);
  });

  // 6. Teacher validate main post (HU-C4.3-T2)
  app.post('/api/community/posts/:postId/validation', (req, res) => {
    const post = getOrCreatePost(req.params.postId);
    post.is_teacher_validated = true;
    res.status(200).json({ ok: true });
  });

  // 7. Teacher invalidate main post (HU-C4.3-T2)
  app.delete('/api/community/posts/:postId/validation', (req, res) => {
    const post = getOrCreatePost(req.params.postId);
    post.is_teacher_validated = false;
    res.status(200).json({ ok: true });
  });

  // 8. Teacher validate answer (HU-C4.3-T2)
  app.post('/api/community/answers/:answerId/validation', (req, res) => {
    const answerId = req.params.answerId;
    for (const p of posts.values()) {
      const ans = p.answers?.find(a => a.id === answerId);
      if (ans) {
        ans.is_teacher_validated = true;
        break;
      }
    }
    res.status(200).json({ ok: true });
  });

  // 9. Teacher invalidate answer (HU-C4.3-T2)
  app.delete('/api/community/answers/:answerId/validation', (req, res) => {
    const answerId = req.params.answerId;
    for (const p of posts.values()) {
      const ans = p.answers?.find(a => a.id === answerId);
      if (ans) {
        ans.is_teacher_validated = false;
        break;
      }
    }
    res.status(200).json({ ok: true });
  });

  // 10. Post vote toggle
  app.post('/api/community/posts/:postId/votes', (req, res) => {
    const post = getOrCreatePost(req.params.postId);
    const val = Number(req.body?.value ?? 1);
    post.my_vote = post.my_vote === val ? 0 : val;
    post.score += post.my_vote === 0 ? -val : val;
    res.status(200).json({
      score: post.score,
      upvotes_count: post.score,
      downvotes_count: 0,
      my_vote: post.my_vote,
    });
  });

  // 11. Answer vote toggle
  app.post('/api/community/answers/:answerId/votes', (req, res) => {
    const answerId = req.params.answerId;
    for (const p of posts.values()) {
      const ans = p.answers?.find(a => a.id === answerId);
      if (ans) {
        const val = Number(req.body?.value ?? 1);
        ans.my_vote = ans.my_vote === val ? 0 : val;
        ans.score += ans.my_vote === 0 ? -val : val;
        return res.status(200).json({
          score: ans.score,
          upvotes_count: ans.score,
          downvotes_count: 0,
          my_vote: ans.my_vote,
        });
      }
    }
    res.status(404).json({ detail: 'Answer not found' });
  });

  // 12. Add answer
  app.post('/api/community/posts/:postId/answers', (req, res) => {
    const post = getOrCreatePost(req.params.postId);
    const content = req.body?.content_markdown ?? req.body?.contentMarkdown ?? '';
    const newAnswer = {
      id: `answer-${Date.now()}`,
      post_id: post.id,
      author_user_id: '00000000-0000-4000-8000-000000000002',
      author: {
        user_id: '00000000-0000-4000-8000-000000000002',
        display_name: 'Profesor Demo',
        avatar_url: null,
      },
      content_markdown: content,
      score: 0,
      upvotes_count: 0,
      downvotes_count: 0,
      my_vote: 0,
      is_accepted: false,
      is_teacher_validated: false,
      is_hidden: false,
      is_deleted: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      comments: [],
    };
    post.answers.push(newAnswer);
    post.answers_count = post.answers.length;
    post.total_answers = post.answers.length;
    res.status(201).json(newAnswer);
  });
}
