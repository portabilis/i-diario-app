import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { ApiService } from '../api';
import { AuthService } from '../auth';
import { HttpClient } from '@angular/common/http';
import { StorageService } from '../storage.service';
import { UploadResult, uploadQueue } from './upload_queue';

@Injectable()
export class DailyFrequencyStudentsSynchronizer {
  constructor(
    private http: HttpClient,
    private api: ApiService,
    private storage: StorageService,
    private auth: AuthService,
  ) {}

  public sync(dailyFrequencyStudents: any[]): Observable<UploadResult> {
    return this.auth.currentUser().pipe(
      concatMap((user) =>
        uploadQueue(
          this.storage,
          'dailyFrequencyStudentsToSync',
          dailyFrequencyStudents,
          (dfs) =>
            this.http.post(
              this.api.getDailyFrequencyStudentsUpdateOrCreateUrl(),
              {
                present: dfs.present,
                user_id: dfs.userId,
                classroom_id: dfs.classroomId,
                discipline_id: dfs.disciplineId,
                student_id: dfs.studentId,
                class_number: dfs.classNumber,
                frequency_date: dfs.frequencyDate,
                teacher_id: user.teacher_id,
              },
            ),
          (dfs) =>
            [
              dfs.classroomId,
              dfs.disciplineId,
              dfs.studentId,
              dfs.classNumber,
              dfs.frequencyDate,
            ].join('|'),
        ),
      ),
    );
  }
}
