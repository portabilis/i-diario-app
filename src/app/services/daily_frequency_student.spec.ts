import { Storage } from '@ionic/storage-angular';
import { firstValueFrom, lastValueFrom, of } from 'rxjs';
import { DailyFrequencyStudentService } from './daily_frequency_student';
import { uploadQueue } from './offline_data_synchronization/upload_queue';
import { StorageService } from './storage.service';

class SlowStorage {
  data: Record<string, any> = {};

  async get(key: string) {
    await this.delay();
    return structuredClone(this.data[key]);
  }

  async set(key: string, value: any) {
    await this.delay();
    this.data[key] = structuredClone(value);
  }

  private delay() {
    return new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe('DailyFrequencyStudentService', () => {
  const queueKey = 'dailyFrequencyStudentsToSync';
  const mark = (studentId: number) => ({ studentId, present: false });
  let device: SlowStorage;
  let storage: StorageService;

  beforeEach(() => {
    device = new SlowStorage();
    device.data['frequencies'] = { daily_frequencies: [] };
    storage = new StorageService(device as unknown as Storage);
  });

  it('keeps a mark made while another one is leaving the queue', async () => {
    device.data[queueKey] = [mark(1)];

    await Promise.all([
      firstValueFrom(
        new DailyFrequencyStudentService(storage).updateFrequency(mark(2)),
      ),
      lastValueFrom(uploadQueue(storage, queueKey, [mark(1)], () => of({}))),
    ]);

    expect(device.data[queueKey]).toEqual([mark(2)]);
  });

  it('removes every mark answered at the same time', async () => {
    device.data[queueKey] = [mark(1), mark(2)];

    await Promise.all(
      [mark(1), mark(2)].map((item) =>
        lastValueFrom(uploadQueue(storage, queueKey, [item], () => of({}))),
      ),
    );

    expect(device.data[queueKey]).toEqual([]);
  });
});
