import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { SchoolCalendarsService } from '../school_calendars';

@Injectable()
export class SchoolCalendarsPersisterService {
  constructor(private schoolCalendars: SchoolCalendarsService) {}

  fetch(unities: any[]): Observable<any[]> {
    if (unities.length === 0) {
      return of([]);
    }

    return forkJoin(
      unities.map((unity) =>
        this.schoolCalendars.getOnlineSchoolCalendar(unity.id),
      ),
    );
  }
}
