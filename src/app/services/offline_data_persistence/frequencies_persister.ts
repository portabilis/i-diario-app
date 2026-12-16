import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { DailyFrequencyService } from '../daily_frequency';
import { User } from '../../data/user.interface';

@Injectable()
export class FrequenciesPersisterService {
  constructor(private frequencies: DailyFrequencyService) {}

  // Um pedido por turma, com todas as disciplinas do professor nela: o servidor
  // decide se a turma é de frequência geral ou por disciplina.
  fetch(
    user: User,
    disciplines: { data: { id: number }[]; classroomId: number }[],
  ): Observable<{ daily_frequencies: any[] }> {
    if (disciplines.length === 0) {
      return of({ daily_frequencies: [] });
    }

    return forkJoin(
      disciplines.map((classroomDisciplines) =>
        this.frequencies.getClassroomFrequencies(
          classroomDisciplines.classroomId,
          classroomDisciplines.data.map((discipline) => discipline.id),
          user.teacher_id,
        ),
      ),
    ).pipe(
      map((dailyFrequencies) => ({
        daily_frequencies: dailyFrequencies.flat(),
      })),
    );
  }
}
