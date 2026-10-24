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
    TestBed.tick();

    const assignment = http.expectOne('/api/llm/model-assignments/generator');
    expect(assignment.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    assignment.flush({ model_deployment_id: 'd5' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(generator.value()?.modelDeploymentId).toBe('d5');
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

    service.saveChatModeration('d7', 'd8', 'k-3').subscribe();
    const moderation = http.expectOne('/api/llm/model-assignments/social_moderation/candidates');
    expect(moderation.request.method).toBe('PUT');
    expect(moderation.request.headers.get('Idempotency-Key')).toBe('k-3');
    expect(moderation.request.body).toEqual({
      principal_model_deployment_id: 'd7',
      backups: [{ model_deployment_id: 'd8', priority: 1 }],
    });
    moderation.flush({});

    service.saveChatModeration('d7', null, 'k-4').subscribe();
    const alone = http.expectOne('/api/llm/model-assignments/social_moderation/candidates');
    expect(alone.request.body).toEqual({ principal_model_deployment_id: 'd7', backups: [] });
    alone.flush({});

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

    service.saveForCourse('c 1', 'TUTOR', 'd1', []).subscribe();
    const putEmpty = http.expectOne('/api/llm/courses/c%201/model-assignments/tutor');
    expect(putEmpty.request.body).toEqual({ principal_model_deployment_id: 'd1', backups: [] });
    putEmpty.flush({});

    service.saveForCourse('c 1', 'AUTHORING', 'd2', []).subscribe();
    const putAuthoring = http.expectOne('/api/llm/courses/c%201/model-assignments/authoring');
    expect(putAuthoring.request.method).toBe('PUT');
    expect(putAuthoring.request.body).toEqual({
      principal_model_deployment_id: 'd2',
    });
    putAuthoring.flush({});

    service.saveForCourse('c 1', 'MODERATOR', 'd2', []).subscribe();
    const putModerator = http.expectOne('/api/llm/courses/c%201/model-assignments/moderator');
    expect(putModerator.request.body).toEqual({ principal_model_deployment_id: 'd2' });
    putModerator.flush({});

    service.resetForCourse('c 1', 'MODERATOR').subscribe();
    expect(
      http.expectOne('/api/llm/courses/c%201/model-assignments/moderator').request.method,
    ).toBe('DELETE');
  });

  it('personalKeys_readActivateAndDeactivateOnTheCoursePath', async () => {
    const activations = TestBed.runInInjectionContext(() =>
      service.personalKeysResource(() => 'c 1'),
    );
    TestBed.tick();
    http.expectOne('/api/llm/courses/c%201/personal-keys').flush({
      items: [
        {
          function: 'tutor',
          owner_user_id: 'u2',
          mine: false,
          status: 'ACTIVE',
          updated_at: '2026-10-21T12:00:00Z',
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(activations.value()[0].ownerUserId).toBe('u2');

    service.activatePersonalKey('c 1', 'generator', 'd9').subscribe();
    const put = http.expectOne('/api/llm/courses/c%201/personal-keys/generator');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ model_deployment_id: 'd9' });
    put.flush({});

    service.deactivatePersonalKey('c 1', 'tutor').subscribe();
    expect(http.expectOne('/api/llm/courses/c%201/personal-keys/tutor').request.method).toBe(
      'DELETE',
    );
  });

  it('readsTheChatModerationChainQuietly_andNotWhenItIsNotAsked', async () => {
    const chain = TestBed.runInInjectionContext(() =>
      service.chatModerationChainResource(() => true),
    );
    const off = TestBed.runInInjectionContext(() =>
      service.chatModerationChainResource(() => false),
    );
    TestBed.tick();

    const request = http.expectOne('/api/llm/model-assignments/social_moderation/candidates');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ principal_model_deployment_id: 'd7', backups: [] });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(chain.value()).toEqual({ principalModelDeploymentId: 'd7', backups: [] });
    expect(off.value()).toBeUndefined();
  });

  it('courseAgent_startsOffAndIsSwitchedOnTheCoursePath', async () => {
    const setting = TestBed.runInInjectionContext(() => service.courseAgentResource(() => 'c 1'));
    expect(setting.value()).toEqual({ enabled: false });
    TestBed.tick();
    const get = http.expectOne('/api/llm/courses/c%201/agent');
    expect(get.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    get.flush({ enabled: true, updated_at: '2026-10-22T12:00:00Z', updated_by: 'u1' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(setting.value()).toEqual({
      enabled: true,
      updatedAt: '2026-10-22T12:00:00Z',
      updatedBy: 'u1',
    });

    service.setCourseAgent('c 1', false).subscribe();
    const put = http.expectOne('/api/llm/courses/c%201/agent');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ enabled: false });
    put.flush({ enabled: false });
  });
});
