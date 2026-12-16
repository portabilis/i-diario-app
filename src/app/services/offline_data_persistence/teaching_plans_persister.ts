import { Injectable } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { TeachingPlansService } from '../teaching_plans';
import { User } from '../../data/user.interface';

@Injectable()
export class TeachingPlansPersisterService {
  constructor(private teachingPlans: TeachingPlansService) {}

  fetch(user: User): Observable<any[]> {
    return forkJoin([this.teachingPlans.getTeachingPlans(user.teacher_id)]);
  }
}
