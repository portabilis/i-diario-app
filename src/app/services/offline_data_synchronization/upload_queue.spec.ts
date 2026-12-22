import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { Storage } from '@ionic/storage-angular';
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
    keyOf?: (item: any) => string,
  ): Promise<any> =>
    new Promise((resolve) =>
      uploadQueue(
        new StorageService(storage as unknown as Storage),
        queueKey,
        items,
        send,
        keyOf,
      ).subscribe({
        next: (result) => resolve({ result }),
        complete: () => resolve({}),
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

    expect(result).toBeUndefined();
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

  it('drops the items the server refused for good and finishes without error', async () => {
    const items = [absence(1), absence(2), absence(3)];
    storage.data[queueKey] = items;

    const { result, error } = await upload(items, (item) =>
      item.studentId === 1
        ? of({})
        : httpError(item.studentId === 2 ? 422 : 404),
    );

    expect(error).toBeUndefined();
    expect(result).toBeUndefined();
    expect(storage.data[queueKey]).toEqual([]);
  });

  it('keeps a mark changed while it was being sent', async () => {
    storage.data[queueKey] = [absence(1, false)];

    const { result } = await upload([absence(1, false)], () => {
      storage.data[queueKey] = [absence(1, false), absence(1, true)];
      return of({});
    });

    expect(result).toBeUndefined();
    expect(storage.data[queueKey]).toEqual([absence(1, true)]);
  });

  describe('with versions of the same mark', () => {
    const byStudent = (item: any) => String(item.studentId);

    it('sends only the latest version and removes the older ones with it', async () => {
      const items = [absence(1, false), absence(2), absence(1, true)];
      storage.data[queueKey] = items;
      const sent: any[] = [];

      const { result } = await upload(
        items,
        (item) => {
          sent.push(item);
          return of({});
        },
        byStudent,
      );

      expect(result).toBeUndefined();
      expect(sent).toEqual([absence(1, true), absence(2)]);
      expect(storage.data[queueKey]).toEqual([]);
    });

    it('removes an older version that failed when a newer one is sent', async () => {
      storage.data[queueKey] = [absence(1, false), absence(1, true)];

      const { result } = await upload(
        [absence(1, true)],
        () => of({}),
        byStudent,
      );

      expect(result).toBeUndefined();
      expect(storage.data[queueKey]).toEqual([]);
    });

    it('keeps a newer version added while the older one was being sent', async () => {
      storage.data[queueKey] = [absence(1, false)];

      await upload(
        [absence(1, false)],
        () => {
          storage.data[queueKey] = [absence(1, false), absence(1, true)];
          return of({});
        },
        byStudent,
      );

      expect(storage.data[queueKey]).toEqual([absence(1, true)]);
    });
  });

  it('finishes without sending when the queue is empty', async () => {
    const send = jasmine.createSpy('send');

    const { result } = await upload([], send);

    expect(result).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });
});
