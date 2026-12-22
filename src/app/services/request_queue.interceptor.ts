import { Injectable } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Observable, Subscription, throwError, timer } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';

// Os aparelhos de uma escola costumam sair pelo mesmo endereço, e o servidor
// limita as requisições por endereço: poucas por vez evitam a recusa em massa.
export const MAX_CONCURRENT_API_REQUESTS = 4;
export const MAX_API_RETRIES = 3;

const API_PATH = '/api/v2/';
const BASE_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30000;

// Status 0 é a resposta que não chegou: sem rede ou recusada antes de chegar
// à aplicação, sem os headers de CORS que deixariam o WebView ler o status.
const TRANSIENT_STATUSES = [0, 408, 429, 502, 503, 504];

export function isTransientHttpError(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    TRANSIENT_STATUSES.includes(error.status)
  );
}

@Injectable()
export class RequestQueueInterceptor implements HttpInterceptor {
  private activeRequests = 0;
  private waitingRequests: (() => void)[] = [];

  intercept(
    req: HttpRequest<any>,
    next: HttpHandler,
  ): Observable<HttpEvent<any>> {
    if (!req.url.includes(API_PATH)) {
      return next.handle(req);
    }

    return this.send(req, next, 0);
  }

  // Só GET é repetido: um envio repetido pode chegar depois de uma correção
  // mais nova do mesmo lançamento. O envio que falha fica na fila do aparelho.
  private send(
    req: HttpRequest<any>,
    next: HttpHandler,
    attempt: number,
  ): Observable<HttpEvent<any>> {
    return this.queued(next.handle(req)).pipe(
      catchError((error) => {
        if (
          req.method !== 'GET' ||
          !isTransientHttpError(error) ||
          attempt >= MAX_API_RETRIES
        ) {
          return throwError(() => error);
        }

        // A espera acontece fora da fila, para não segurar a vez de outro pedido.
        return timer(this.retryDelay(error, attempt)).pipe(
          switchMap(() => this.send(req, next, attempt + 1)),
        );
      }),
    );
  }

  private queued<T>(request: Observable<T>): Observable<T> {
    return new Observable<T>((subscriber) => {
      let subscription: Subscription | undefined;
      let released = false;

      const release = () => {
        if (released) {
          return;
        }

        released = true;
        this.activeRequests--;
        this.waitingRequests.shift()?.();
      };

      const start = () => {
        this.activeRequests++;
        subscription = request.pipe(finalize(release)).subscribe(subscriber);
      };

      if (this.activeRequests < MAX_CONCURRENT_API_REQUESTS) {
        start();
      } else {
        this.waitingRequests.push(start);
      }

      return () => {
        if (subscription) {
          subscription.unsubscribe();
        } else {
          this.waitingRequests = this.waitingRequests.filter(
            (waiting) => waiting !== start,
          );
        }
      };
    });
  }

  private retryDelay(error: HttpErrorResponse, attempt: number): number {
    const retryAfterSeconds = Number(error.headers?.get('Retry-After'));

    if (retryAfterSeconds > 0) {
      return Math.min(retryAfterSeconds * 1000, MAX_RETRY_DELAY_MS);
    }

    const backoff = BASE_RETRY_DELAY_MS * 2 ** attempt;
    const jitter = Math.random() * BASE_RETRY_DELAY_MS;

    return Math.min(backoff + jitter, MAX_RETRY_DELAY_MS);
  }
}
