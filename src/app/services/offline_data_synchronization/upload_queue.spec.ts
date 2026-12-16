import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { StorageService } from '../storage.service';
import { uploadQueue } from './upload_queue';

class MemoryStorage {
  data: Record<string, any> = {};

  async get(key: string) {
    return this.data[key];
  }

  async set(key: string, value: any) {
    this.data[key] = value;
  }
}

describe('uploadQueue', () => {
  const queueKey = 'dailyFrequencyStudentsToSync';
  let storage: MemoryStorage;

  const absence = (studentId: number, present = false) => ({
    studentId,
    present,
    frequencyDate: '2026-03-02',
  });

  const httpError = (status: number) =>
    throwError(() => new HttpErrorResponse({ status }));

  const upload = (
    items: any[],
    send: (item: any) => Observable<unknown>,
  ): Promise<any> =>
    new Promise((resolve) =>
      uploadQueue(
        storage as unknown as StorageService,
        queueKey,
        items,
        send,
      ).subscribe({
        next: (result) => resolve({ result }),
        error: (error) => resolve({ error }),
      }),
    );

  beforeEach(() => {
    storage = new MemoryStorage();
    spyOn(console, 'error');
  });

  it('removes the items the server stored and keeps the queue order of the rest', async () => {
    const items = [absence(1), absence(2), absence(3)];
    storage.data[queueKey] = [...items, absence(4)];

    const { result } = await upload(items, () => of({}));

    expect(result).toEqual({ rejected: 0 });
    expect(storage.data[queueKey]).toEqual([absence(4)]);
  });

  it('keeps the items that failed to send and ends with the error', async () => {
    const items = [absence(1), absence(2)];
    storage.data[queueKey] = items;

    const { error } = await upload(items, (item) =>
      item.studentId === 2 ? httpError(503) : of({}),
    );

    expect(error.status).toBe(503);
    expect(storage.data[queueKey]).toEqual([absence(2)]);
  });

  it('keeps the items when the server answers with an error page', async () => {
    const items = [absence(1)];
    storage.data[queueKey] = items;

    const { error } = await upload(items, () => httpError(500));

    expect(error.status).toBe(500);
    expect(storage.data[queueKey]).toEqual(items);
  });

  it('drops and counts the items the server refused for good', async () => {
    const items = [absence(1), absence(2), absence(3)];
    storage.data[queueKey] = items;

    const { result } = await upload(items, (item) =>
      item.studentId === 1
        ? of({})
        : httpError(item.studentId === 2 ? 422 : 404),
    );

    expect(result).toEqual({ rejected: 2 });
    expect(storage.data[queueKey]).toEqual([]);
  });

  it('keeps a mark changed while it was being sent', async () => {
    storage.data[queueKey] = [absence(1, false)];

    const { result } = await upload([absence(1, false)], () => {
      storage.data[queueKey] = [absence(1, false), absence(1, true)];
      return of({});
    });

    expect(result).toEqual({ rejected: 0 });
    expect(storage.data[queueKey]).toEqual([absence(1, true)]);
  });

  it('finishes without sending when the queue is empty', async () => {
    const send = jasmine.createSpy('send');

    const { result } = await upload([], send);

    expect(result).toEqual({ rejected: 0 });
    expect(send).not.toHaveBeenCalled();
  });
});
