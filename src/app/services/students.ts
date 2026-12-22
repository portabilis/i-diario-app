import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api';
import { HttpClient, HttpParams } from '@angular/common/http';
import { StorageService } from './storage.service';

@Injectable()
export class StudentsService {
  constructor(
    private http: HttpClient,
    private storage: StorageService,
    private api: ApiService,
  ) {}

  // Uma entrada por turma e disciplina do professor, no formato que
  // getOfflineDisciplineStudents lê.
  getStudentsByClassrooms(
    classroomIds: number[],
    teacherId: number,
  ): Observable<any[]> {
    const params = new HttpParams({
      fromObject: { teacher_id: teacherId, 'classroom_ids[]': classroomIds },
    });

    return this.http
      .get<any>(this.api.getClassroomStudentsByClassroomsUrl(), { params })
      .pipe(
        map((response) =>
          response.classroom_students.map((item: any) => ({
            data: { classroom_students: item.classroom_students },
            classroomId: item.classroom_id,
            disciplineId: item.discipline_id,
          })),
        ),
      );
  }

  getOfflineGlobalStudents(classroomId: number): Observable<any> {
    return new Observable((observer) => {
      this.storage.get('students').then((students) => {
        if (!students) {
          observer.complete();
          return;
        }

        students.forEach((student: { classroomId: number }) => {
          if (student.classroomId == classroomId) {
            observer.next(student);
          }
        });
        observer.complete();
      });
    });
  }

  getOfflineDisciplineStudents(
    classroomId: number,
    disciplineId: number,
  ): Observable<any> {
    return new Observable((observer) => {
      this.storage.get('students').then((students) => {
        if (!students) {
          observer.complete();
          return;
        }

        students.forEach(
          (student: { classroomId: number; disciplineId: number }) => {
            if (
              student.classroomId == classroomId &&
              student.disciplineId == disciplineId
            ) {
              observer.next(student);
            }
          },
        );
        observer.complete();
      });
    });
  }
}
