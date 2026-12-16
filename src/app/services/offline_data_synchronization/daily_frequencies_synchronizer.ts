import { ApiService } from './../api';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth';
import { StorageService } from '../storage.service';
import { UploadResult, uploadQueue } from './upload_queue';

@Injectable()
export class DailyFrequenciesSynchronizer {
  constructor(
    private http: HttpClient,
    private api: ApiService,
    private auth: AuthService,
    private storage: StorageService,
  ) {}

  public sync(dailyFrequencies: any[]): Observable<UploadResult> {
    return this.auth.currentUser().pipe(
      concatMap((user) =>
        uploadQueue(
          this.storage,
          'dailyFrequenciesToSync',
          dailyFrequencies,
          (dailyFrequency) =>
            this.http.post(this.api.getDailyFrequencyUrl(), {
              unity_id: dailyFrequency.unity_id,
              classroom_id: dailyFrequency.classroom_id,
              frequency_date: dailyFrequency.frequency_date,
              discipline_id: dailyFrequency.discipline_id,
              class_number: dailyFrequency.class_number,
              teacher_id: user.teacher_id,
            }),
        ),
      ),
    );
  }
}
