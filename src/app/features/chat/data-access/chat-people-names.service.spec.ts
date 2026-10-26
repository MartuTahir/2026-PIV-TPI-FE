import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CHAT_PEOPLE_PAGE, ChatPeopleNamesService } from './chat-people-names.service';

const TEACHER = '11111111-1111-4111-8111-111111111111';
const STUDENT = '22222222-2222-4222-8222-222222222222';

function settle(): Promise<void> {
  return Promise.resolve();
}

describe('ChatPeopleNamesService', () => {
  let service: ChatPeopleNamesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ChatPeopleNamesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks the chat directory once for the ids of one tick and reads the names', async () => {
    service.request([TEACHER, '']);
    service.request([STUDENT, TEACHER]);
    await settle();

    const request = http.expectOne(req => req.url === '/api/notifications/chat/directory/people');
    expect(request.request.params.get('ids')).toBe(`${TEACHER},${STUDENT}`);
    request.flush([
      {
        user_id: TEACHER,
        first_names: 'Profesor 1',
        last_names: 'Demo',
        full_name: 'Profesor 1 Demo',
        role: 'PROFESSOR',
      },
    ]);

    expect(service.nameOf(TEACHER)).toBe('Profesor 1 Demo');
    expect(service.nameOf(STUDENT)).toBeNull();

    service.request([TEACHER, STUDENT]);
    await settle();
    http.expectNone(req => req.url.endsWith('/directory/people'));
  });

  it('splits a long list into pages the backend accepts', async () => {
    const ids = Array.from(
      { length: CHAT_PEOPLE_PAGE + 1 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );

    service.request(ids);
    await settle();

    const requests = http.match(req => req.url.endsWith('/directory/people'));
    expect(requests.length).toBe(2);
    expect(requests[0].request.params.get('ids')?.split(',').length).toBe(CHAT_PEOPLE_PAGE);
    requests.forEach(request => request.flush([]));
  });

  it('asks again later for ids whose request failed', async () => {
    service.request([TEACHER]);
    await settle();
    http
      .expectOne(req => req.url.endsWith('/directory/people'))
      .flush(null, { status: 503, statusText: 'Unavailable' });

    service.request([TEACHER]);
    await settle();

    http.expectOne(req => req.url.endsWith('/directory/people')).flush([]);
    expect(service.nameOf(TEACHER)).toBeNull();
  });
});
