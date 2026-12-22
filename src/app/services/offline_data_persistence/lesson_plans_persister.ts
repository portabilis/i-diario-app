import { Injectable } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { LessonPlansService } from '../lesson_plans';
import { User } from '../../data/user.interface';

@Injectable()
export class LessonPlansPersisterService {
  constructor(private lessonPlans: LessonPlansService) {}

  fetch(user: User): Observable<any[]> {
    return forkJoin([this.lessonPlans.getLessonPlans(user.teacher_id)]);
  }
}
