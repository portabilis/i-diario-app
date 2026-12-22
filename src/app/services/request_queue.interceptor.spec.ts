import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import {
  HTTP_INTERCEPTORS,
  HttpClient,
  HttpHeaders,
  provideHttpClient,
  withInterceptorsFromDi,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  MAX_API_RETRIES,
  MAX_CONCURRENT_API_REQUESTS,
  RequestQueueInterceptor,
} from './request_queue.interceptor';

describe('RequestQueueInterceptor', () => {
  const apiUrl = 'https://server.test/api/v2/teacher_unities.json';
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HTTP_INTERCEPTORS,
          useClass: RequestQueueInterceptor,
          multi: true,
        },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    spyOn(Math, 'random').and.returnValue(0);
  });

  afterEach(() => httpMock.verify());

  const pending = (url = apiUrl) => httpMock.match(url);

  it('sends at most the concurrency limit and starts the next one when a request finishes', () => {
    for (let i = 0; i < MAX_CONCURRENT_API_REQUESTS + 2; i++) {
      http.get(apiUrl).subscribe();
    }

    const first = pending();
    expect(first.length).toBe(MAX_CONCURRENT_API_REQUESTS);

    first[0].flush([]);
    const second = pending();
    expect(second.length).toBe(1);

    first.slice(1).forEach((request) => request.flush([]));
    const third = pending();
    expect(third.length).toBe(1);

    [...second, ...third].forEach((request) => request.flush([]));
  });

  it('frees the slot when a request fails or is cancelled', () => {
    const subscriptions = [];
    for (let i = 0; i < MAX_CONCURRENT_API_REQUESTS + 2; i++) {
      subscriptions.push(http.get(apiUrl).subscribe({ error: () => {} }));
    }

    const first = pending();
    first[0].flush('invalid', { status: 422, statusText: 'Unprocessable' });
    subscriptions[1].unsubscribe();

    const next = pending();
    expect(next.length).toBe(2);

    [...first.slice(2), ...next].forEach((request) => request.flush([]));
  });

  it('does not queue requests outside the API', () => {
    const url = 'https://server.test/usuarios/logar.json';
    for (let i = 0; i < MAX_CONCURRENT_API_REQUESTS + 2; i++) {
      http.get(url).subscribe();
    }

    const requests = pending(url);
    expect(requests.length).toBe(MAX_CONCURRENT_API_REQUESTS + 2);
    requests.forEach((request) => request.flush([]));
  });

  it('retries a busy server with a growing wait and returns the response', fakeAsync(() => {
    let response: unknown;
    http.get(apiUrl).subscribe((body) => (response = body));

    pending()[0].flush('', { status: 503, statusText: 'Unavailable' });
    tick(999);
    expect(pending().length).toBe(0);
    tick(1);

    pending()[0].flush('', { status: 429, statusText: 'Too Many' });
    tick(1999);
    expect(pending().length).toBe(0);
    tick(1);

    pending()[0].flush(['ok']);
    expect(response).toEqual(['ok']);
  }));

  it('waits for the time the server asks for in Retry-After', fakeAsync(() => {
    http.get(apiUrl).subscribe();

    pending()[0].flush('', {
      status: 503,
      statusText: 'Unavailable',
      headers: new HttpHeaders({ 'Retry-After': '5' }),
    });
    tick(4999);
    expect(pending().length).toBe(0);
    tick(1);

    pending()[0].flush([]);
  }));

  it('retries a request that never reached the server', fakeAsync(() => {
    http.get(apiUrl).subscribe();

    pending()[0].error(new ProgressEvent('error'), { status: 0 });
    tick(1000);

    pending()[0].flush([]);
  }));

  it('gives up after the retry limit and returns the error', fakeAsync(() => {
    let status: number | undefined;
    http.get(apiUrl).subscribe({ error: (error) => (status = error.status) });

    for (let attempt = 0; attempt <= MAX_API_RETRIES; attempt++) {
      pending()[0].flush('', { status: 503, statusText: 'Unavailable' });
      tick(30000);
    }

    expect(pending().length).toBe(0);
    expect(status).toBe(503);
  }));

  it('does not retry a send, which stays in the device queue', () => {
    let status: number | undefined;
    http
      .post(apiUrl, {})
      .subscribe({ error: (error) => (status = error.status) });

    pending()[0].flush('', { status: 503, statusText: 'Unavailable' });

    expect(pending().length).toBe(0);
    expect(status).toBe(503);
  });

  it('does not retry a request the server refused', () => {
    let status: number | undefined;
    http.get(apiUrl).subscribe({ error: (error) => (status = error.status) });

    pending()[0].flush('', { status: 422, statusText: 'Unprocessable' });

    expect(pending().length).toBe(0);
    expect(status).toBe(422);
  });
});
