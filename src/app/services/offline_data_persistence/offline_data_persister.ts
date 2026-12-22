import { Injectable } from '@angular/core';
import { Observable, forkJoin, from, of } from 'rxjs';
import { concatMap, map, switchMap } from 'rxjs/operators';
import { ClassroomsPersisterService } from './classrooms_persister';
import { ContentLessonPlansPersisterService } from './content_lesson_plans_persister';
import { ContentRecordsPersisterService } from './content_records_persister';
import { DisciplinesPersisterService } from './disciplines_persister';
import { ExamRulesPersisterService } from './exam_rules_persister';
import { LessonPlansPersisterService } from './lesson_plans_persister';
import { SchoolCalendarsPersisterService } from './school_calendars_persister';
import { TeachingPlansPersisterService } from './teaching_plans_persister';
import { UnitiesPersisterService } from './unities_persister';
import { User } from '../../data/user.interface';
import { StudentsPersisterService } from './students_persister';
import { FrequenciesPersisterService } from './frequencies_persister';
import { StorageService } from '../storage.service';
import { SyncError } from '../sync_error';

// Chaves do aparelho regravadas por inteiro a cada sincronização.
const PERSISTED_KEYS = [
  'unities',
  'lessonPlans',
  'contentRecords',
  'contentLessonPlans',
  'teachingPlans',
  'schoolCalendars',
  'classrooms',
  'examRules',
  'disciplines',
  'students',
  'frequencies',
] as const;

@Injectable()
export class OfflineDataPersisterService {
  constructor(
    private storage: StorageService,
    private unitiesPersister: UnitiesPersisterService,
    private classroomsPersister: ClassroomsPersisterService,
    private examRulesPersister: ExamRulesPersisterService,
    private schoolCalendarsPersister: SchoolCalendarsPersisterService,
    private disciplinesPersister: DisciplinesPersisterService,
    private lessonPlansPersister: LessonPlansPersisterService,
    private contentLessonPlansPersister: ContentLessonPlansPersisterService,
    private contentRecordsPersister: ContentRecordsPersisterService,
    private teachingPlansPersister: TeachingPlansPersisterService,
    private studentsPersister: StudentsPersisterService,
    private frequenciesPersister: FrequenciesPersisterService,
  ) {}

  // Baixa tudo antes de gravar: se um pedido falha, o aparelho continua com os
  // dados da sincronização anterior, sem misturar com os novos.
  persist(user: User): Observable<any> {
    if (!user?.teacher_id) {
      throw new SyncError('Seu usuário não possui vínculo de professor.');
    }

    return of({}).pipe(
      // As unidades (escolas), os planos e os conteúdos
      switchMap(() =>
        forkJoin({
          unities: this.unitiesPersister.fetch(user),
          lessonPlans: this.lessonPlansPersister.fetch(user),
          contentRecords: this.contentRecordsPersister.fetch(user),
          contentLessonPlans: this.contentLessonPlansPersister.fetch(user),
          teachingPlans: this.teachingPlansPersister.fetch(user),
        }),
      ),

      // Os calendários letivos e as turmas, que dependem das unidades
      switchMap((payload) =>
        forkJoin({
          schoolCalendars: this.schoolCalendarsPersister.fetch(payload.unities),
          classrooms: this.classroomsPersister.fetch(user, payload.unities),
        }).pipe(map((result) => ({ ...payload, ...result }))),
      ),

      // As regras de avaliação, as disciplinas e os alunos, que dependem das turmas
      switchMap((payload) => {
        const classroomIds: number[] = payload.classrooms
          .flatMap((classroomList: any) => classroomList.data)
          .map((classroom: { id: number }) => classroom.id);

        if (classroomIds.length === 0) {
          return of({
            ...payload,
            examRules: [],
            disciplines: [],
            students: [],
          });
        }

        return forkJoin({
          examRules: this.examRulesPersister.fetch(user, classroomIds),
          disciplines: this.disciplinesPersister.fetch(user, classroomIds),
          students: this.studentsPersister.fetch(user, classroomIds),
        }).pipe(map((result) => ({ ...payload, ...result })));
      }),

      // As frequências, que dependem das disciplinas
      switchMap((payload) =>
        this.frequenciesPersister
          .fetch(user, payload.disciplines)
          .pipe(map((frequencies) => ({ ...payload, frequencies }))),
      ),

      concatMap((payload: any) =>
        from(
          Promise.all(
            PERSISTED_KEYS.map((key) => this.storage.set(key, payload[key])),
          ),
        ).pipe(map(() => payload)),
      ),
    );
  }
}
