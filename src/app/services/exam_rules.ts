import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api';
import { StorageService } from './storage.service';

@Injectable()
export class ExamRulesService {
  constructor(
    private http: HttpClient,
    private storage: StorageService,
    private api: ApiService,
  ) {}

  // Uma entrada por turma, no formato que getOfflineExamRules lê.
  getOnlineExamRulesByClassrooms(
    teacherId: number,
    classroomIds: number[],
  ): Observable<{ data: any; classroomId: number }[]> {
    const params = new HttpParams({
      fromObject: { teacher_id: teacherId, 'classroom_ids[]': classroomIds },
    });

    return this.http
      .get<any>(this.api.getExamRulesByClassroomsUrl(), { params })
      .pipe(
        map((response) =>
          response.exam_rules.map((item: any) => ({
            data: { exam_rule: item.exam_rule },
            classroomId: item.classroom_id,
          })),
        ),
      );
  }

  getOfflineExamRules(classroomId: number) {
    return new Observable((observer) => {
      this.storage.get('examRules').then((examRules) => {
        if (!examRules) {
          observer.complete();
          return;
        }

        examRules.forEach((examRule: any) => {
          if (examRule.classroomId == classroomId) {
            observer.next(examRule);
            observer.complete();
          }
        });
      });
    });
  }
}
