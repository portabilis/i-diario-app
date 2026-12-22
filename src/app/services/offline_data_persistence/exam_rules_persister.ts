import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ExamRulesService } from '../exam_rules';
import { User } from '../../data/user.interface';

@Injectable()
export class ExamRulesPersisterService {
  constructor(private examRules: ExamRulesService) {}

  fetch(user: User, classroomIds: number[]): Observable<any[]> {
    return this.examRules.getOnlineExamRulesByClassrooms(
      user.teacher_id,
      classroomIds,
    );
  }
}
