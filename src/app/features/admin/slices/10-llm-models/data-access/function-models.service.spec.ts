import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { FunctionModelsService } from './function-models.service';

describe('FunctionModelsService', () => {
  let service: FunctionModelsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        FunctionModelsService,
      ],
    });
    service = TestBed.inject(FunctionModelsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('platformResources_readTheAssignmentsTheEvaluatorAndTheOverrides', async () => {
    const tutor = TestBed.runInInjectionContext(() => service.tutorResource(() => true));
    const moderator = TestBed.runInInjectionContext(() =>
      service.singleResource('MODERATOR', () => true),
    );
    const active = TestBed.runInInjectionContext(() => service.activeEvaluatorResource(() => true));
    const candidate = TestBed.runInInjectionContext(() =>
      service.evaluatorCandidateResource(() => true),
    );
    const overrides = TestBed.runInInjectionContext(() => service.overridesResource(() => true));
    TestBed.tick();

    http.expectOne('/api/llm/model-assignments/tutor/candidates').flush({
      function: 'TUTOR',
      enabled: true,
      principal_model_deployment_id: 'd1',
      backups: [{ model_deployment_id: 'd3', priority: 1 }],
    });
    http.expectOne('/api/llm/model-assignments/moderator').flush({ model_deployment_id: 'd2' });
    http
      .expectOne('/api/llm/admin/evaluator-models/active')
      .flush({ id: 'd3', model_id: 'claude', credential_name: 'Anthropic' });
    http.expectOne('/api/llm/admin/evaluator-models/calibration-target').flush(null);
    http.expectOne('/api/llm/admin/course-model-overrides').flush({
      items: [{ function: 'TUTOR', course_cohort_id: 'c1', activation_state: 'ACTIVE' }],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(tutor.value()?.backups[0].modelDeploymentId).toBe('d3');
    expect(moderator.value()?.modelDeploymentId).toBe('d2');
    expect(active.value()?.credentialName).toBe('Anthropic');
    expect(candidate.value()).toBeNull();
    expect(overrides.value()[0].courseCohortId).toBe('c1');
  });

  it('generatorAndChatModeration_readTheirPlatformRoutes_withoutAnErrorToast', async () => {
    const generator = TestBed.runInInjectionContext(() =>
      service.singleResource('GENERATOR', () => true),
    );
    const moderation = TestBed.runInInjectionContext(() =>
      service.chatModerationResource(() => true),
    );
    TestBed.tick();

    const assignment = http.expectOne('/api/llm/model-assignments/generator');
    expect(assignment.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    assignment.flush({ model_deployment_id: 'd5' });
    const providers = http.expectOne('/api/llm/admin/moderation/providers');
    expect(providers.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    providers.flush({
      routing_mode: 'PRIORITY',
      providers: [
        {
          provider: 'llama-guard',
          model: 'openai/gpt-oss-safeguard-20b',
          position: 1,
          deciding: true,
          registered: true,
          breaker: 'CLOSED',
          timeout_ms: 1800,
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(generator.value()?.modelDeploymentId).toBe('d5');
    expect(moderation.value()?.routingMode).toBe('PRIORITY');
    expect(moderation.value()?.providers[0].timeoutMs).toBe(1800);
  });

  it('savingTheGenerator_putsItsSingleModel', () => {
    service.saveSingle('GENERATOR', 'd5', 'k1').subscribe();

    const put = http.expectOne('/api/llm/model-assignments/generator');
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('Idempotency-Key')).toBe('k1');
    expect(put.request.body).toEqual({ model_deployment_id: 'd5' });
    put.flush({ model_deployment_id: 'd5' });
  });

  it('platformResources_doNothingInACourse', () => {
    TestBed.runInInjectionContext(() => service.tutorResource(() => false));
    TestBed.runInInjectionContext(() => service.overridesResource(() => false));
    TestBed.tick();

    http.expectNone(() => true);
  });

  it('saves_sendTheIdempotencyKeyAndSnakeCaseBodies', () => {
    service.saveTutor('d1', ['d3'], 'k-1').subscribe();
    const tutor = http.expectOne('/api/llm/model-assignments/tutor/candidates');
    expect(tutor.request.method).toBe('PUT');
    expect(tutor.request.headers.get('Idempotency-Key')).toBe('k-1');
    expect(tutor.request.body).toEqual({
      principal_model_deployment_id: 'd1',
      backups: [{ model_deployment_id: 'd3', priority: 1 }],
    });
    tutor.flush({});

    service.saveSingle('EMBEDDING', 'd4', 'k-2').subscribe();
    const single = http.expectOne('/api/llm/model-assignments/embedding');
    expect(single.request.body).toEqual({ model_deployment_id: 'd4' });
    expect(single.request.headers.get('Idempotency-Key')).toBe('k-2');
    single.flush({});
  });

  it('evaluatorCandidate_isProposedAndDropped', () => {
    service.proposeEvaluator('d9').subscribe();
    expect(
      http.expectOne('/api/llm/admin/evaluator-models/d9/select-for-calibration').request.method,
    ).toBe('POST');

    service.dropEvaluatorCandidate('d9').subscribe();
    expect(http.expectOne('/api/llm/admin/evaluator-models/d9').request.method).toBe('DELETE');
  });

  it('courseCalls_useTheCoursePath', async () => {
    const assignments = TestBed.runInInjectionContext(() =>
      service.courseAssignmentsResource(() => 'c 1'),
    );
    const deployments = TestBed.runInInjectionContext(() =>
      service.courseDeploymentsResource(() => 'c 1'),
    );
    TestBed.tick();
    http.expectOne('/api/llm/courses/c%201/model-assignments').flush({
      items: [
        {
          function: 'EVALUATOR',
          source: 'COURSE',
          principal_model_deployment_id: 'd3',
          backups: [],
          activation_state: 'PENDING_CALIBRATION',
        },
      ],
    });
    http.expectOne('/api/llm/courses/c%201/model-deployments').flush({ items: [] });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(assignments.value()[0].activationState).toBe('PENDING_CALIBRATION');
    expect(deployments.value()).toEqual([]);

    service.saveForCourse('c 1', 'TUTOR', 'd1', ['d3']).subscribe();
    const put = http.expectOne('/api/llm/courses/c%201/model-assignments/tutor');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      principal_model_deployment_id: 'd1',
      backups: [{ model_deployment_id: 'd3', priority: 1 }],
    });
    put.flush({});

    let applied: unknown;
    service
      .applyCourseSetup(
        'c 1',
        {
          credentialId: 'k1',
          modelId: 'gpt-oss-120b',
          kind: 'chat',
          functions: ['TUTOR', 'MODERATOR'],
        },
        'attempt-1',
      )
      .subscribe(result => (applied = result));
    const setup = http.expectOne('/api/llm/courses/c%201/ai-setup');
    expect(setup.request.method).toBe('POST');
    expect(setup.request.headers.get('Idempotency-Key')).toBe('attempt-1');
    expect(setup.request.body).toEqual({
      credential_id: 'k1',
      model_id: 'gpt-oss-120b',
      kind: 'chat',
      functions: ['tutor', 'moderator'],
    });
    setup.flush({
      credential_id: 'k1',
      model: { id: 'd9', model_id: 'gpt-oss-120b', kind: 'chat' },
      functions: [],
    });
    expect(applied).toEqual({
      credentialId: 'k1',
      model: { id: 'd9', modelId: 'gpt-oss-120b', kind: 'chat' },
      functions: [],
    });

    // A new key travels as typed: baseUrl and apiKey keep their names.
    service
      .applyCourseSetup(
        'c 1',
        {
          credentialId: null,
          newCredential: {
            providerKey: 'openai-compatible',
            displayName: 'Groq personal',
            configuration: { baseUrl: 'https://api.groq.com/openai/v1' },
            secrets: { apiKey: 'gsk_test' },
          },
          modelId: 'gpt-oss-120b',
          kind: 'chat',
          functions: ['TUTOR'],
        },
        'attempt-2',
      )
      .subscribe();
    const fresh = http.expectOne('/api/llm/courses/c%201/ai-setup');
    expect(fresh.request.body).toEqual({
      new_credential: {
        provider_key: 'openai-compatible',
        display_name: 'Groq personal',
        configuration: { baseUrl: 'https://api.groq.com/openai/v1' },
        secrets: { apiKey: 'gsk_test' },
      },
      model_id: 'gpt-oss-120b',
      kind: 'chat',
      functions: ['tutor'],
    });
    fresh.flush({
      credential_id: 'k2',
      model: { id: 'd1', model_id: 'm', kind: 'chat' },
      functions: [],
    });

    service.resetForCourse('c 1', 'MODERATOR').subscribe();
    expect(
      http.expectOne('/api/llm/courses/c%201/model-assignments/moderator').request.method,
    ).toBe('DELETE');
  });
});
