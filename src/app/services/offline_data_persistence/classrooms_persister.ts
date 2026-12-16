import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { ClassroomsService } from '../classrooms';
import { User } from '../../data/user.interface';

@Injectable()
export class ClassroomsPersisterService {
  constructor(private classrooms: ClassroomsService) {}

  fetch(user: User, unities: any[]): Observable<any[]> {
    if (unities.length === 0) {
      return of([]);
    }

    return forkJoin(
      unities.map((unity) =>
        this.classrooms.getOnlineClassrooms(user.teacher_id, unity.id),
      ),
    );
  }
}
