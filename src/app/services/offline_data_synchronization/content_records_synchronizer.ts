import { ApiService } from './../api';
import { Observable } from 'rxjs';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { StorageService } from '../storage.service';
import { UploadResult, uploadQueue } from './upload_queue';

@Injectable()
export class ContentRecordsSynchronizer {
  constructor(
    private http: HttpClient,
    private api: ApiService,
    private storage: StorageService,
  ) {}

  public sync(
    contentRecords: any[],
    teacherId: number,
  ): Observable<UploadResult> {
    return uploadQueue(
      this.storage,
      'contentRecordsToSync',
      contentRecords,
      (contentRecord) =>
        this.http.post(this.api.getContentRecordsSyncUrl(), {
          ...contentRecord,
          teacher_id: teacherId,
        }),
    );
  }
}
