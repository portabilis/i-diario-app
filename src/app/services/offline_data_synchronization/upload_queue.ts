import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin, from, of, throwError } from 'rxjs';
import { catchError, concatMap, map } from 'rxjs/operators';
import { StorageService } from '../storage.service';

export interface UploadResult {
  rejected: number;
}

// Respostas em que o servidor recusa o lançamento de vez: reenviar não muda o
// resultado. Qualquer outra falha pode passar e mantém o item na fila.
const REJECTED_STATUSES = [400, 404, 422];

type Outcome<T> = {
  item: T;
  outcome: 'sent' | 'rejected' | 'failed';
  error?: unknown;
};

export function isRejectedByServer(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    REJECTED_STATUSES.includes(error.status)
  );
}

// Envia cada item da fila e tira dela só o que o servidor respondeu: o que ele
// gravou e o que ele recusou de vez. O item comparado é o inteiro, então uma
// marcação alterada enquanto o envio acontecia continua na fila. Se algum envio
// falhou por outro motivo, o item fica e o envio termina com esse erro.
export function uploadQueue<T>(
  storage: StorageService,
  queueKey: string,
  items: T[],
  send: (item: T) => Observable<unknown>,
): Observable<UploadResult> {
  if (!items?.length) {
    return of({ rejected: 0 });
  }

  const attempts = items.map(
    (item): Observable<Outcome<T>> =>
      send(item).pipe(
        map(() => ({ item, outcome: 'sent' as const })),
        catchError((error) => {
          console.error('Erro ao enviar o lançamento:', item, error);

          return of({
            item,
            outcome: isRejectedByServer(error)
              ? ('rejected' as const)
              : ('failed' as const),
            error,
          });
        }),
      ),
  );

  return forkJoin(attempts).pipe(
    concatMap((outcomes) =>
      from(
        removeFromQueue(
          storage,
          queueKey,
          outcomes
            .filter(({ outcome }) => outcome !== 'failed')
            .map(({ item }) => item),
        ),
      ).pipe(map(() => outcomes)),
    ),
    concatMap((outcomes) => {
      const failure = outcomes.find(({ outcome }) => outcome === 'failed');

      if (failure) {
        return throwError(() => failure.error);
      }

      return of({
        rejected: outcomes.filter(({ outcome }) => outcome === 'rejected')
          .length,
      });
    }),
  );
}

async function removeFromQueue<T>(
  storage: StorageService,
  queueKey: string,
  answeredItems: T[],
): Promise<void> {
  if (answeredItems.length === 0) {
    return;
  }

  const answered = new Set(answeredItems.map((item) => JSON.stringify(item)));
  const queue: T[] = (await storage.get(queueKey)) || [];

  await storage.set(
    queueKey,
    queue.filter((item) => !answered.has(JSON.stringify(item))),
  );
}
