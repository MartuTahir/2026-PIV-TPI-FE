/**
 * The prompt of the AI criteria in the grading plan: one document, the platform rules editable and
 * the rest locked, and an explicit approval that is only open for a saved prompt.
 *
 * Browser flow with a simulated backend (auth mock plus `page.route`); it needs the dev server with
 * the grading plan on (`npm run dev:grading-plan`-style configuration).
 */
import { expect, test, type Page } from '@playwright/test';

import { loginAsTeacher } from './roadmap-teacher.fixtures';

const CHALLENGE_ID = 'challenge-plan-1';
const COHORT_ID = '550e8400-e29b-41d4-a716-446655440000';
const PLAN_ID = 'plan-v1';
const PRACTICAL = `/api/practical-challenge/challenges/${CHALLENGE_ID}`;

import { POLICY_ORIGINAL } from '../src/app/features/challenges/practical-challenges/data-access/llm-grading-prompt.policy';

/** The rules the platform ships, as the backend sends them: the whole text, and its editable part. */
const PLATFORM_RULES = POLICY_ORIGINAL.editable;
const PLATFORM_TEXT = POLICY_ORIGINAL.base;

const AI_ITEM = {
  item_id: 'hola',
  source: 'NON_DETERMINISTIC',
  ref_type: 'LLM_CRITERION',
  ref_id: 'hola',
  weight: 40,
  priority: 30,
  minimum: null,
  configuration: { label: 'hola', description: 'hola mundo', params: {} },
};
const SYSTEM_ITEM = {
  item_id: 'correctness',
  source: 'DETERMINISTIC',
  ref_type: 'DIMENSION',
  ref_id: 'CORRECTNESS',
  weight: 60,
  priority: 100,
  minimum: null,
  configuration: { label: 'CORRECTNESS', description: '', params: {} },
};

interface FakeState {
  promptInstructions: string | null;
  approved: boolean;
  saves: unknown[];
  previews: unknown[];
  approvals: unknown[];
}

function documentOf(promptInstructions: string | null): Record<string, unknown> {
  return {
    schema_version: 1,
    language: 'JAVA',
    passing_threshold: 60,
    items: [SYSTEM_ITEM, AI_ITEM],
    instruction_sections: [],
    ...(promptInstructions ? { prompt_instructions: promptInstructions } : {}),
  };
}

function planState(state: FakeState): Record<string, unknown> {
  const version = {
    plan_version_id: PLAN_ID,
    version: 1,
    created_at: '2026-10-27T00:00:00Z',
    document: documentOf(state.promptInstructions),
  };
  return {
    candidate: version,
    active: state.approved ? version : null,
    pending_prompt_item_ids: state.approved ? [] : ['hola'],
  };
}

function promptOf(state: FakeState, approvalStatus: string): Record<string, unknown> {
  return {
    rubric_version_id: 'rubric-1',
    prompt_template_version: 'practical-grading-v1',
    preview_sha256: 'a'.repeat(64),
    system_instructions: state.promptInstructions
      ? `${state.promptInstructions}\n\n(sandbox, score and format rules)`
      : PLATFORM_TEXT,
    input_json: JSON.stringify({
      criteria: [{ criterion_id: 'hola', label: 'hola', description: 'hola mundo', weight: 100 }],
      private_instruction_sections: [],
      submission: { language: '{{attempt.language}}' },
    }),
    output_schema_json: JSON.stringify({ required: ['criteria', 'summary'] }),
    approval_status: approvalStatus,
    approved_by: approvalStatus === 'APPROVED' ? 'profesor' : null,
    approved_at: approvalStatus === 'APPROVED' ? '2026-10-27T00:00:00Z' : null,
  };
}

async function installBackend(page: Page, state: FakeState, seen: string[]): Promise<void> {
  const json = (body: unknown, status = 200) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    seen.push(`${method} ${pathname}`);
    if (pathname.startsWith('/api/users')) return route.fallback();
    if (pathname === '/api/notifications/stream') return route.fulfill({ status: 204, body: '' });
    if (
      pathname.startsWith('/api/notifications') ||
      pathname === '/api/backoffice/system-settings'
    ) {
      return route.fulfill(json(pathname.endsWith('unread-count') ? { count: 0 } : []));
    }
    if (pathname === PRACTICAL) {
      return route.fulfill(
        json({
          id: CHALLENGE_ID,
          title: 'Desafío de prueba',
          statement: 'Resolver',
          difficulty: 'MEDIUM',
          type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
          language: 'JAVA',
          repository_url: 'local://e2e',
          version_commit_sha: 'a'.repeat(40),
          course_cohort_id: COHORT_ID,
        }),
      );
    }
    if (pathname === `${PRACTICAL}/template/files`) return route.fulfill(json([]));
    if (pathname === `${PRACTICAL}/grading-plan`) {
      if (method === 'PUT') {
        const body = request.postDataJSON() as {
          document?: { prompt_instructions?: string | null };
        };
        state.saves.push(body);
        state.promptInstructions = body.document?.prompt_instructions ?? null;
        state.approved = false;
      }
      return route.fulfill(json(planState(state)));
    }
    if (pathname === `${PRACTICAL}/grading-plan/prompt-previews`) {
      const body = request.postDataJSON() as { document?: { prompt_instructions?: string | null } };
      state.previews.push(body);
      const custom = body.document?.prompt_instructions ?? null;
      return route.fulfill(
        json([
          {
            item_id: 'hola',
            system_instructions: custom
              ? `${custom}\n\n(sandbox, score and format rules)`
              : PLATFORM_TEXT,
            input_json: promptOf(state, 'DRAFT')['input_json'],
            output_schema_json: promptOf(state, 'DRAFT')['output_schema_json'],
            editable_instructions: custom ?? PLATFORM_RULES,
            default_instructions: PLATFORM_RULES,
          },
        ]),
      );
    }
    if (pathname === `${PRACTICAL}/grading-plan/versions/${PLAN_ID}/prompts`) {
      return route.fulfill(
        json([
          {
            plan_version_id: PLAN_ID,
            item_id: 'hola',
            prompt: promptOf(state, state.approved ? 'APPROVED' : 'PENDING'),
          },
        ]),
      );
    }
    if (pathname === `${PRACTICAL}/grading-plan/versions/${PLAN_ID}/items/hola/prompt/approval`) {
      state.approvals.push(request.postDataJSON());
      state.approved = true;
      return route.fulfill(
        json({ plan_version_id: PLAN_ID, item_id: 'hola', prompt: promptOf(state, 'APPROVED') }),
      );
    }
    if (pathname === `/api/course/course-cohorts/${COHORT_ID}`) {
      return route.fulfill(json({ id: COHORT_ID, status: 'ACTIVE', ai_enabled: true }));
    }
    return route.fulfill(json({}, 404));
  });
}

const editUrl = `/challenges/practical/edit/${CHALLENGE_ID}?origin=course&courseCohortId=${COHORT_ID}&usesAi=true&aiEvaluator=LLM`;

async function openPlan(page: Page): Promise<FakeState> {
  await loginAsTeacher(page);
  const state: FakeState = {
    promptInstructions: null,
    approved: false,
    saves: [],
    previews: [],
    approvals: [],
  };
  await installBackend(page, state, []);
  await page.goto(editUrl, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: /Rúbrica/i }).click({ timeout: 60_000 });
  await expect(page.locator('app-grading-plan-prompt')).toBeVisible({ timeout: 60_000 });
  return state;
}

const panel = (page: Page) => page.locator('app-grading-plan-prompt');
const approve = (page: Page) => page.getByTestId('prompt-approve').locator('button');
const edit = (page: Page) => page.getByTestId('prompt-edit').locator('button');

test.describe('the prompt of the AI criteria', () => {
  test.setTimeout(180_000);

  test('shows one document with the system part locked, and a saved prompt can be approved', async ({
    page,
  }) => {
    await openPlan(page);

    await expect(panel(page).locator('.frame')).toHaveCount(1);
    await expect(panel(page)).toContainText('Falta aprobar');
    await expect(panel(page).locator('.locked')).toContainText('no se puede editar');
    await expect(panel(page).locator('.locked')).toContainText('1. **hola**');
    await expect(panel(page).locator('.frame textarea')).toHaveCount(0);
    await expect(approve(page)).toBeEnabled();
    await expect(page.getByTestId('prompt-approve-hint')).toHaveCount(0);

    await panel(page).scrollIntoViewIfNeeded();
    await panel(page).screenshot({ path: 'D:/Temp/claude/prompt-saved.png' });
  });

  test('editing the rules makes a draft that cannot be approved until it is saved', async ({
    page,
  }) => {
    const state = await openPlan(page);

    await edit(page).click();
    const editor = panel(page).locator('.frame textarea');
    // The platform rules open in the language of the screen, without the contract with the model.
    await expect(editor).toHaveValue(/Evaluás soluciones de programación en repositorios/);
    await expect(editor).not.toHaveValue(/Devolvé solo el objeto JSON/);
    // Only the rules are a field: the locked part has none.
    await expect(panel(page).locator('.frame textarea')).toHaveCount(1);
    await expect(panel(page).locator('.locked textarea')).toHaveCount(0);

    await editor.fill('Grade only the supplied criteria and be strict.');

    await expect(panel(page)).toContainText('Borrador');
    await expect(approve(page)).toBeDisabled();
    await expect(page.getByTestId('prompt-approve-hint')).toContainText('Guardá los cambios');
    await expect(panel(page)).toContainText('Reglas propias');
    await expect.poll(() => state.previews.length, { timeout: 15_000 }).toBeGreaterThan(0);
    const last = state.previews.at(-1) as { document: { prompt_instructions: string } };
    expect(last.document.prompt_instructions).toBe(
      'Grade only the supplied criteria and be strict.',
    );

    await panel(page).scrollIntoViewIfNeeded();
    await panel(page).screenshot({ path: 'D:/Temp/claude/prompt-draft-editing.png' });
  });

  test('save, then approve for good after confirming', async ({ page }) => {
    const state = await openPlan(page);
    await edit(page).click();
    await panel(page)
      .locator('.frame textarea')
      .fill('Grade only the supplied criteria and be strict.');
    await expect(approve(page)).toBeDisabled();

    await page.getByRole('button', { name: 'Guardar cambios' }).first().click();
    await expect.poll(() => state.saves.length, { timeout: 15_000 }).toBe(1);
    const saved = state.saves[0] as { document: { prompt_instructions: string } };
    expect(saved.document.prompt_instructions).toBe(
      'Grade only the supplied criteria and be strict.',
    );

    // Saved: the same panel now offers the approval, and nothing was approved by the save itself.
    await expect(panel(page)).toContainText('Falta aprobar');
    await expect(approve(page)).toBeEnabled();
    expect(state.approvals).toHaveLength(0);

    await approve(page).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('definitivamente');
    expect(state.approvals).toHaveLength(0);
    await confirm.screenshot({ path: 'D:/Temp/claude/prompt-confirm.png' });

    await confirm.getByRole('button', { name: 'Aprobar' }).click();
    await expect.poll(() => state.approvals.length, { timeout: 15_000 }).toBe(1);
    await expect(panel(page)).toContainText('Aprobado');
    await expect(page.getByTestId('prompt-approve')).toHaveCount(0);

    await panel(page).scrollIntoViewIfNeeded();
    await panel(page).screenshot({ path: 'D:/Temp/claude/prompt-approved.png' });
  });

  test('backing out of the confirmation approves nothing', async ({ page }) => {
    const state = await openPlan(page);

    await approve(page).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Seguir revisando' }).click();

    expect(state.approvals).toHaveLength(0);
    await expect(approve(page)).toBeEnabled();
  });
});
