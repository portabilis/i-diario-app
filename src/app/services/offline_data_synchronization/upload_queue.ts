import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin, from, of, throwError } from 'rxjs';
import { catchError, concatMap, map } from 'rxjs/operators';
import { StorageService } from '../storage.service';

// Respostas em que o servidor recusa o lançamento de vez, como a turma que não
// existe mais: reenviar não muda o resultado e o professor não tem o que
// corrigir, então o item sai da fila sem aviso. Qualquer outra falha pode
// passar e mantém o item na fila.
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
//
// Com keyOf, os itens da mesma chave são versões do mesmo lançamento: só a mais
// recente é enviada, e quando ela é respondida as anteriores saem junto. A
// garantia vale dentro de uma chamada: duas chamadas simultâneas podem chegar ao
// servidor fora de ordem.
export function uploadQueue<T>(
  storage: StorageService,
  queueKey: string,
  items: T[],
  send: (item: T) => Observable<unknown>,
  keyOf?: (item: T) => string,
): Observable<void> {
  if (!items?.length) {
    return of(undefined);
  }

  const attempts = latestVersions(items, keyOf).map(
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
          keyOf,
        ),
      ).pipe(map(() => outcomes)),
    ),
    concatMap((outcomes) => {
      const failure = outcomes.find(({ outcome }) => outcome === 'failed');

      if (failure) {
        return throwError(() => failure.error);
      }

      return of(undefined);
    }),
  );
}

function latestVersions<T>(items: T[], keyOf?: (item: T) => string): T[] {
  if (!keyOf) {
    return items;
  }

  return [...new Map(items.map((item) => [keyOf(item), item])).values()];
}

// Tira cada item respondido e, com keyOf, as versões anteriores a ele do mesmo
// lançamento; versões posteriores ficam.
function removeFromQueue<T>(
  storage: StorageService,
  queueKey: string,
  answeredItems: T[],
  keyOf?: (item: T) => string,
): Promise<void> {
  if (answeredItems.length === 0) {
    return Promise.resolve();
  }

  return storage.update(queueKey, (queue) =>
    withoutAnswered<T>(queue || [], answeredItems, keyOf),
  );
}

function withoutAnswered<T>(
  queue: T[],
  answeredItems: T[],
  keyOf?: (item: T) => string,
): T[] {
  const removed = new Set<number>();

  answeredItems.forEach((answered) => {
    const serialized = JSON.stringify(answered);
    const position = queue
      .map((item) => JSON.stringify(item))
      .lastIndexOf(serialized);

    if (position === -1) {
      return;
    }

    queue.slice(0, position + 1).forEach((item, index) => {
      const sameItem = index === position;
      const olderVersion = keyOf && keyOf(item) === keyOf(answered);

      if (sameItem || olderVersion) {
        removed.add(index);
      }
    });
  });

  return queue.filter((_, index) => !removed.has(index));
}
