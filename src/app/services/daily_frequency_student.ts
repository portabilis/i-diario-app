import { Injectable } from '@angular/core';
import { Observable, Subject, from, forkJoin, defaultIfEmpty } from 'rxjs';
import { finalize, mergeMap } from 'rxjs/operators';
import { StorageService } from './storage.service';

@Injectable()
export class DailyFrequencyStudentService {
  private trigger: Subject<any> | undefined;

  constructor(private storage: StorageService) {}

  obsQueue(frequency: any): Observable<any> {
    if (!this.trigger || this.trigger.closed) {
      this.trigger = new Subject<any>();
      return this.createObservable(this.trigger, frequency);
    } else {
      const lastTrigger = this.trigger;
      const newTrigger = (this.trigger = new Subject<any>());
      return lastTrigger.pipe(
        defaultIfEmpty(null),
        mergeMap(() => this.createObservable(newTrigger, frequency)),
      );
    }
  }

  createObservable(trigger: Subject<any>, frequency: any): Observable<any> {
    return this._updateFrequency(frequency).pipe(
      finalize(() => {
        trigger.next(frequency);
        trigger.complete();
      }),
    );
  }

  updateFrequency(frequency: any): Observable<any> {
    return this.obsQueue(frequency);
  }

  private _updateFrequency(frequency: any): Observable<any> {
    return new Observable((observer) => {
      forkJoin([
        from(
          this.storage.update('dailyFrequencyStudentsToSync', (queue) =>
            (queue || []).concat(frequency),
          ),
        ),
        from(this.storage.get('frequencies')),
      ]).subscribe((results) => {
        const frequencies: any = results[1] || [];
        this.updateLocalFrequency(frequency, frequencies);

        setTimeout(() => {
          observer.next([frequency]);
          observer.complete();
        }, 100);
      });
    });
  }

  private updateLocalFrequency(
    frequency: {
      classroomId: any;
      frequencyDate: any;
      disciplineId: any;
      classNumber: any;
      studentId: any;
      present: any;
    },
    localFrequencies: { daily_frequencies: any[] },
  ) {
    localFrequencies.daily_frequencies.forEach(
      (localFrequency, localFrequencyIndex) => {
        if (
          localFrequency.classroom_id === frequency.classroomId &&
          localFrequency.frequency_date === frequency.frequencyDate &&
          localFrequency.discipline_id === frequency.disciplineId &&
          localFrequency.class_number === frequency.classNumber
        ) {
          const newLocalFrequency = this.clone(localFrequency);

          newLocalFrequency.students.forEach(
            (student: { student: { id: any }; present: any }) => {
              if (student.student.id === frequency.studentId) {
                student.present = frequency.present;
              }
            },
          );

          localFrequencies.daily_frequencies[localFrequencyIndex] =
            newLocalFrequency;

          this.storage.set('frequencies', localFrequencies);
        }
      },
    );
  }

  private clone(object: any) {
    return JSON.parse(JSON.stringify(object));
  }
}
