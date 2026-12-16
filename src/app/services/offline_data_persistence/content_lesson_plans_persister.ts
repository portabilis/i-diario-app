import { Injectable } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { ContentLessonPlansService } from '../content_lesson_plans';
import { User } from '../../data/user.interface';

@Injectable()
export class ContentLessonPlansPersisterService {
  constructor(private contentLessonPlansService: ContentLessonPlansService) {}

  fetch(user: User): Observable<any[]> {
    return forkJoin([
      this.contentLessonPlansService.getContentLessonPlans(user.teacher_id),
    ]);
  }
}
