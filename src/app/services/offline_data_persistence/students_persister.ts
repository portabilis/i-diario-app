import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StudentsService } from '../students';
import { User } from '../../data/user.interface';

@Injectable()
export class StudentsPersisterService {
  constructor(private students: StudentsService) {}

  fetch(user: User, classroomIds: number[]): Observable<any[]> {
    return this.students.getStudentsByClassrooms(classroomIds, user.teacher_id);
  }
}
