import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DisciplinesService } from '../disciplines';
import { User } from '../../data/user.interface';

@Injectable()
export class DisciplinesPersisterService {
  constructor(private disciplines: DisciplinesService) {}

  fetch(user: User, classroomIds: number[]): Observable<any[]> {
    return this.disciplines.getOnlineDisciplinesByClassrooms(
      user.teacher_id,
      classroomIds,
    );
  }
}
