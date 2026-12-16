import { Injectable, EventEmitter } from '@angular/core';
import { AlertController, LoadingController } from '@ionic/angular';
import { HttpErrorResponse } from '@angular/common/http';
import {
  EMPTY,
  Observable,
  defer,
  from,
  interval,
  concat,
  forkJoin,
  of,
} from 'rxjs';
import {
  catchError,
  concatMap,
  finalize,
  map,
  reduce,
  switchMap,
  tap,
} from 'rxjs/operators';
import { ConnectionService } from './connection';
import { UtilsService } from './utils';
import { ContentRecordsSynchronizer } from './offline_data_synchronization/content_records_synchronizer';
import { DailyFrequencyStudentsSynchronizer } from './offline_data_synchronization/daily_frequency_students_synchronizer';
import { DailyFrequenciesSynchronizer } from './offline_data_synchronization/daily_frequencies_synchronizer';
import { OfflineDataPersisterService } from './offline_data_persistence/offline_data_persister';
import { MessagesService } from './messages';
import { StorageService } from './storage.service';
import { isTransientHttpError } from './request_queue.interceptor';
import { User } from '../data/user.interface';

@Injectable()
export class SyncProvider {
  private isSyncingStatus = false;
  private syncInProgress = false;
  private loadingSync!: HTMLIonLoadingElement;
  public tooltipEvent: EventEmitter<any> = new EventEmitter();

  constructor(
    private alert: AlertController,
    private connectionService: ConnectionService,
    private loadingCtrl: LoadingController,
    private messages: MessagesService,
    private storage: StorageService,
    private utilsService: UtilsService,
    private dailyFrequenciesSynchronizer: DailyFrequenciesSynchronizer,
    private dailyFrequencyStudentsSynchronizer: DailyFrequencyStudentsSynchronizer,
    private contentRecordsSynchronizer: ContentRecordsSynchronizer,
    private offlineDataPersister: OfflineDataPersisterService,
  ) {
    this.verifySyncDate();
  }

  private async showLoading() {
    this.loadingSync = await this.loadingCtrl.create({
      message: 'Estamos sincronizando os seus dados, aguarde por favor.',
    });
    await this.loadingSync.present();
  }

  private hideLoading() {
    if (this.loadingSync) {
      return this.loadingSync.dismiss();
    }

    return Promise.resolve();
  }

  async startSyncProcess() {
    this.isSyncingStatus = true;
    await this.showLoading();
  }

  async completeSync(rejected = 0) {
    this.isSyncingStatus = false;
    await this.hideLoading();

    if (rejected > 0) {
      await this.messages.showAlert(
        `Sincronização concluída, mas o servidor recusou ${rejected} lançamento(s) feito(s) no aparelho, que foram descartados. Confira as frequências e os conteúdos das últimas aulas.`,
        'Fim da sincronização',
      );
      return;
    }

    await this.messages.showAlert(
      'Sincronização concluída com sucesso.',
      'Fim da sincronização',
    );
  }

  async handleError(errorMessage?: string) {
    this.isSyncingStatus = false;
    await this.hideLoading();
    await this.messages.showError(
      errorMessage || 'Não foi possível concluir a sincronização.',
      'Erro',
    );
  }

  isSyncing() {
    return this.isSyncingStatus;
  }

  private verifyWifi(): Observable<boolean> {
    return new Observable((observer) => {
      if (
        this.connectionService.getNetworkType() !== 'wifi' &&
        this.connectionService.isOnline
      ) {
        this.alert
          .create({
            header: 'Rede móvel',
            message:
              '<p>Você está conectado em uma rede móvel. A sincronização pode ser mais lenta que em uma rede Wi-Fi e poderá consumir seu plano de dados.</p><p><strong>Você deseja continuar a sincronização mesmo assim?</strong></p>',
            buttons: [
              {
                text: 'Cancelar',
                role: 'cancel',
                handler: () => observer.next(false),
              },
              { text: 'Sincronizar', handler: () => observer.next(true) },
            ],
          })
          .then((alertEl) => {
            alertEl.present();
            alertEl.onDidDismiss().then(() => observer.complete());
          });
      } else {
        observer.next(true);
        observer.complete();
      }
    });
  }

  private async getLastSyncDate(): Promise<Date> {
    return this.storage
      .get('lastSyncDate')
      .then(
        (lastSyncDate) => lastSyncDate || this.utilsService.getCurrentDate(),
      );
  }

  public async isSyncDelayed() {
    return this.getLastSyncDate()
      .then((lastSyncDate) => {
        const daysDifference = Math.round(
          (this.utilsService.getCurrentDate().getTime() -
            lastSyncDate.getTime()) /
            (1000 * 60 * 60 * 24),
        );

        if (daysDifference >= 5) {
          this.callDelayedSyncAlert(daysDifference);
        }
      })
      .catch(() => this.callSyncTooltip());
  }

  private verifySyncDate() {
    const hourInMs = 1000 * 60 * 60;
    interval(hourInMs * 12)
      .pipe(switchMap(() => from(this.isSyncDelayed())))
      .subscribe();
  }

  private callSyncTooltip() {
    this.tooltipEvent.emit({
      seconds: 5,
      text: 'Clique neste ícone para sincronizar',
    });
  }

  private callDelayedSyncAlert(delayedDays: number) {
    this.alert
      .create({
        header: 'Sincronização',
        message: `Você está há ${delayedDays} dias sem sincronizar o aplicativo. Acesse uma rede de internet sem fio e clique no botão de sincronização para evitar perder seus dados.`,
        backdropDismiss: false,
        buttons: [{ text: 'OK' }],
      })
      .then((alertEl) => alertEl.present());
  }

  private setSyncDate() {
    const syncDate: Date = this.utilsService.getCurrentDate();
    this.storage.set('lastSyncDate', syncDate);
  }

  syncAll(): Observable<any> {
    return new Observable((observer) => {
      this.verifyWifi()
        .pipe(
          switchMap((continueSync) => {
            if (!continueSync) {
              observer.error('Sincronização cancelada.');
              return of(null);
            }

            return from(this.utilsService.hasAvailableStorage()).pipe(
              switchMap((available) => {
                if (!available) {
                  this.messages.showError(
                    this.messages.insuficientStorageErrorMessage(
                      'sincronizar frequências',
                    ),
                  );
                  return of(null);
                }

                if (!this.connectionService.isOnline) {
                  this.messages.showToast(
                    'Sem conexão! Verifique sua conexão com a internet e tente novamente.',
                  );
                  return of(null);
                }

                this.startSyncProcess();

                return forkJoin({
                  user: from(this.storage.get('user')),
                  dailyFrequenciesToSync: from(
                    this.storage.get('dailyFrequenciesToSync') || [],
                  ),
                  dailyFrequencyStudentsToSync: from(
                    this.storage.get('dailyFrequencyStudentsToSync') || [],
                  ),
                  contentRecordsToSync: from(
                    this.storage.get('contentRecordsToSync') || [],
                  ),
                }).pipe(
                  switchMap((results) => {
                    if (!results) {
                      observer.error('Nenhum resultado retornado.');
                      return of(null);
                    }

                    const {
                      user,
                      dailyFrequenciesToSync,
                      dailyFrequencyStudentsToSync,
                      contentRecordsToSync,
                    } = results;

                    // Tratamento seguro para sincronizações
                    const dailyFrequenciesObservable =
                      dailyFrequenciesToSync?.length
                        ? this.dailyFrequenciesSynchronizer.sync(
                            dailyFrequenciesToSync,
                          )
                        : of(null);

                    const dailyFrequencyStudentsObservable =
                      dailyFrequencyStudentsToSync?.length
                        ? this.dailyFrequencyStudentsSynchronizer.sync(
                            dailyFrequencyStudentsToSync,
                          )
                        : of(null);

                    const contentRecordsObservable =
                      contentRecordsToSync?.length
                        ? this.contentRecordsSynchronizer.sync(
                            contentRecordsToSync,
                            user?.['teacher_id'],
                          )
                        : of(null);

                    // Garantimos que todos os observables sejam válidos para o concat
                    return concat(
                      dailyFrequenciesObservable,
                      dailyFrequencyStudentsObservable,
                      contentRecordsObservable,
                    ).pipe(
                      switchMap(() =>
                        forkJoin([
                          this.storage.remove('dailyFrequencyStudentsToSync'),
                          this.storage.remove('dailyFrequenciesToSync'),
                        ]),
                      ),
                      catchError((error) => {
                        this.handleError(
                          'Erro durante o processo de sincronização.',
                        );
                        observer.error(error);
                        return of(null); // Continua o fluxo em caso de erro
                      }),
                    );
                  }),
                );
              }),
            );
          }),
        )
        .subscribe({
          next: () => {
            this.completeSync();
            this.setSyncDate();
            observer.next(); // Notifica o sucesso
            observer.complete(); // Conclui o observable
          },
          error: (error) => {
            console.log(error);
            this.handleError(error);
            observer.error(error); // Notifica o erro
          },
        });
    });
  }

  // Uma sincronização por vez: o toque feito enquanto outra roda é ignorado.
  execute(): Observable<any> {
    return defer(() => {
      if (this.syncInProgress) {
        return EMPTY;
      }

      if (!this.connectionService.isOnline) {
        this.messages.showToast(
          'Sem conexão! Verifique sua conexão com a internet e tente novamente.',
        );
        return EMPTY;
      }

      this.syncInProgress = true;

      return this.runSync();
    });
  }

  private runSync(): Observable<any> {
    return from(this.startSyncProcess()).pipe(
      switchMap(() => from(this.storage.get('user'))),

      // Envia o que foi lançado no aparelho. Se algum envio falhar, a
      // sincronização para aqui: baixar os dados do servidor cobriria o
      // lançamento que ainda não chegou lá.
      concatMap((user) =>
        this.uploadPending(user).pipe(map((rejected) => ({ user, rejected }))),
      ),

      // Baixa os dados do servidor
      concatMap(({ user, rejected }) =>
        this.offlineDataPersister
          .persist(user)
          .pipe(map((result) => ({ ...result, rejected }))),
      ),

      // Encerra o loading e define a data da última sincronização
      tap(({ rejected }) => {
        this.completeSync(rejected).then(() => {});
        this.setSyncDate();
      }),

      // Valida se há ano letivo em aberto sem ser o ano atual
      tap(({ schoolCalendars }) => {
        const year = new Date().getFullYear();
        const years: number[] = [];

        schoolCalendars.forEach(
          (calendar: { data: { year: number }; unityId: number }) => {
            if (calendar.data.year < year) {
              years.push(calendar.data.year);
            }
          },
        );

        if (years.length === 0) {
          return;
        }

        this.messages.showAlert(
          'Existem escolas com o ano letivo em aberto para os anos de: ' +
            years.filter((x, i, a) => a.indexOf(x) == i).join(', '),
          'Ano letivo em aberto',
        );
      }),

      catchError((error) => {
        console.error(error);
        this.handleError(this.errorMessage(error)).then(() => {});
        return EMPTY;
      }),

      finalize(() => (this.syncInProgress = false)),
    );
  }

  // Devolve quantos lançamentos o servidor recusou de vez.
  private uploadPending(user: User): Observable<number> {
    return forkJoin({
      dailyFrequenciesToSync: from(this.storage.get('dailyFrequenciesToSync')),
      dailyFrequencyStudentsToSync: from(
        this.storage.get('dailyFrequencyStudentsToSync'),
      ),
      contentRecordsToSync: from(this.storage.get('contentRecordsToSync')),
    }).pipe(
      // O diário precisa existir no servidor antes das faltas dos alunos.
      concatMap((queues) =>
        concat(
          this.dailyFrequenciesSynchronizer.sync(
            queues.dailyFrequenciesToSync || [],
          ),
          this.dailyFrequencyStudentsSynchronizer.sync(
            queues.dailyFrequencyStudentsToSync || [],
          ),
          this.contentRecordsSynchronizer.sync(
            queues.contentRecordsToSync || [],
            user?.teacher_id,
          ),
        ),
      ),
      reduce((rejected, result) => rejected + result.rejected, 0),
    );
  }

  private errorMessage(error: unknown): string {
    if (isTransientHttpError(error)) {
      return 'O servidor está ocupado ou a conexão caiu. O que você lançou continua salvo no aparelho; tente sincronizar de novo em alguns minutos.';
    }

    if (error instanceof HttpErrorResponse) {
      return 'Não foi possível sincronizar com o servidor. O que você lançou continua salvo no aparelho; tente de novo mais tarde.';
    }

    if (error instanceof Error && error.message) {
      return error.message;
    }

    return 'Não foi possível concluir a sincronização.';
  }
}
