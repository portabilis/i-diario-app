import { firstValueFrom, of, throwError } from 'rxjs';
import { OfflineDataPersisterService } from './offline_data_persister';

describe('OfflineDataPersisterService', () => {
  const user = { teacher_id: 7 } as any;
  let storage: { set: jasmine.Spy };
  let fetchers: Record<string, { fetch: jasmine.Spy }>;

  const service = () =>
    new OfflineDataPersisterService(
      storage as any,
      fetchers['unities'] as any,
      fetchers['classrooms'] as any,
      fetchers['examRules'] as any,
      fetchers['schoolCalendars'] as any,
      fetchers['disciplines'] as any,
      fetchers['lessonPlans'] as any,
      fetchers['contentLessonPlans'] as any,
      fetchers['contentRecords'] as any,
      fetchers['teachingPlans'] as any,
      fetchers['students'] as any,
      fetchers['frequencies'] as any,
    );

  const fetcher = (value: unknown) => ({
    fetch: jasmine.createSpy('fetch').and.returnValue(of(value)),
  });

  beforeEach(() => {
    storage = { set: jasmine.createSpy('set').and.resolveTo() };
    fetchers = {
      unities: fetcher([{ id: 1 }]),
      lessonPlans: fetcher([]),
      contentRecords: fetcher([]),
      contentLessonPlans: fetcher([]),
      teachingPlans: fetcher([]),
      schoolCalendars: fetcher([{ data: { year: 2026 }, unityId: 1 }]),
      classrooms: fetcher([{ data: [{ id: 10 }, { id: 11 }], unityId: 1 }]),
      examRules: fetcher([]),
      disciplines: fetcher([{ data: [{ id: 5 }], classroomId: 10 }]),
      students: fetcher([]),
      frequencies: fetcher({ daily_frequencies: [{ id: 99 }] }),
    };
  });

  it('stores every key once all the data is downloaded', async () => {
    await firstValueFrom(service().persist(user));

    expect(fetchers['examRules'].fetch).toHaveBeenCalledWith(user, [10, 11]);
    expect(fetchers['frequencies'].fetch).toHaveBeenCalledWith(user, [
      { data: [{ id: 5 }], classroomId: 10 },
    ]);
    expect(storage.set).toHaveBeenCalledWith('frequencies', {
      daily_frequencies: [{ id: 99 }],
    });
    expect(storage.set).toHaveBeenCalledTimes(11);
  });

  it('keeps the stored data when a download fails', async () => {
    fetchers['students'].fetch.and.returnValue(
      throwError(() => new Error('falhou')),
    );

    await expectAsync(firstValueFrom(service().persist(user))).toBeRejected();

    expect(storage.set).not.toHaveBeenCalled();
  });

  it('finishes when the teacher has no school in the posting period', async () => {
    fetchers['unities'].fetch.and.returnValue(of([]));
    fetchers['classrooms'].fetch.and.returnValue(of([]));

    await firstValueFrom(service().persist(user));

    expect(fetchers['examRules'].fetch).not.toHaveBeenCalled();
    expect(storage.set).toHaveBeenCalledWith('students', []);
  });

  it('refuses a user without a teacher', () => {
    expect(() => service().persist({} as any)).toThrowError(
      'Seu usuário não possui vínculo de professor.',
    );
  });
});
