import { Subject, lastValueFrom, of, throwError } from 'rxjs';
import { SyncProvider } from './sync';
import { SYNC_FAILED_MESSAGE } from './sync_error';

describe('SyncProvider', () => {
  const user = { teacher_id: 7 };
  let connection: { isOnline: boolean };
  let loading: { present: jasmine.Spy; dismiss: jasmine.Spy };
  let messages: Record<string, jasmine.Spy>;
  let persister: { persist: jasmine.Spy };
  let steps: string[];
  let marks: { sync: jasmine.Spy };
  let provider: SyncProvider;

  const synchronizer = (name: string) => ({
    sync: jasmine.createSpy(name).and.callFake(() => {
      steps.push(name);
      return of(undefined);
    }),
  });

  const execute = () =>
    lastValueFrom(provider.execute(), { defaultValue: undefined });

  beforeEach(() => {
    steps = [];
    connection = { isOnline: true };
    loading = {
      present: jasmine.createSpy('present').and.resolveTo(),
      dismiss: jasmine.createSpy('dismiss').and.resolveTo(),
    };
    messages = {
      showAlert: jasmine.createSpy('showAlert').and.resolveTo(),
      showError: jasmine.createSpy('showError').and.resolveTo(),
      showToast: jasmine.createSpy('showToast').and.resolveTo(),
    };
    persister = {
      persist: jasmine.createSpy('persist').and.callFake(() => {
        steps.push('download');
        return of({ schoolCalendars: [] });
      }),
    };
    marks = synchronizer('marks');
    const storage = {
      get: async (key: string) => (key === 'user' ? user : null),
      set: async () => {},
    };

    spyOn(console, 'error');
    spyOn(SyncProvider.prototype as any, 'verifySyncDate');
    provider = new SyncProvider(
      {} as any,
      connection as any,
      { create: async () => loading } as any,
      messages as any,
      storage as any,
      { getCurrentDate: () => new Date() } as any,
      synchronizer('frequencies') as any,
      marks as any,
      synchronizer('contents') as any,
      persister as any,
    );
  });

  it('uploads the pending records before downloading the data', async () => {
    await execute();

    expect(steps).toEqual(['frequencies', 'marks', 'contents', 'download']);
    expect(persister.persist).toHaveBeenCalledWith(user);
    expect(loading.dismiss).toHaveBeenCalled();
  });

  it('does not download when a record fails to upload', async () => {
    marks.sync.and.returnValue(throwError(() => new Error('falhou')));

    await execute();
    await Promise.resolve();

    expect(persister.persist).not.toHaveBeenCalled();
    expect(loading.dismiss).toHaveBeenCalled();
    expect(messages['showError']).toHaveBeenCalledWith(
      SYNC_FAILED_MESSAGE,
      'Erro',
    );
    expect(messages['showAlert']).not.toHaveBeenCalled();
  });

  it('ignores a tap while another sync is running and accepts the next one', async () => {
    const download = new Subject<any>();
    persister.persist.and.returnValue(download);
    const running = execute();

    await execute();
    download.next({ schoolCalendars: [] });
    download.complete();
    await running;

    expect(persister.persist).toHaveBeenCalledTimes(1);

    persister.persist.and.returnValue(of({ schoolCalendars: [] }));
    await execute();

    expect(persister.persist).toHaveBeenCalledTimes(2);
  });

  it('warns instead of starting when the device is offline', async () => {
    connection.isOnline = false;

    await execute();

    expect(messages['showToast']).toHaveBeenCalled();
    expect(loading.present).not.toHaveBeenCalled();
    expect(steps).toEqual([]);
  });
});
