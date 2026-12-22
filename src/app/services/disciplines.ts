import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, from } from 'rxjs';
import { map } from 'rxjs/operators';
import { ConnectionService } from './connection';
import { ApiService } from './api';
import { StorageService } from './storage.service';

@Injectable()
export class DisciplinesService {
  constructor(
    private http: HttpClient,
    private storage: StorageService,
    private connection: ConnectionService,
    private api: ApiService,
  ) {}

  // Uma entrada por turma, no formato que getOfflineDisciplines lê.
  getOnlineDisciplinesByClassrooms(
    teacherId: number,
    classroomIds: number[],
  ): Observable<{ data: any; classroomId: number }[]> {
    const params = new HttpParams({
      fromObject: { teacher_id: teacherId, 'classroom_ids[]': classroomIds },
    });

    return this.http
      .get<any>(this.api.getTeacherDisciplinesByClassroomsUrl(), { params })
      .pipe(
        map((response) =>
          response.teacher_disciplines.map((item: any) => ({
            data: item.disciplines,
            classroomId: item.classroom_id,
          })),
        ),
      );
  }

  getOfflineDisciplines(classroomId: number) {
    return new Observable((observer) => {
      this.storage.get('disciplines').then((disciplines) => {
        if (!disciplines) {
          observer.complete();
          return;
        }

        disciplines.forEach((discipline: any) => {
          if (discipline.classroomId == classroomId) {
            observer.next(discipline);
            observer.complete();
          }
        });
      });
    });
  }
}
