import { Injectable } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { map } from 'rxjs/operators';
import { ContentRecordsService } from '../content_records';
import { User } from '../../data/user.interface';

@Injectable()
export class ContentRecordsPersisterService {
  constructor(private contentRecordsService: ContentRecordsService) {}

  fetch(user: User): Observable<any[]> {
    return forkJoin([
      this.contentRecordsService.getContentRecords(user.teacher_id),
    ]).pipe(
      map((contentRecords: any) =>
        contentRecords.flatMap((record: any) => record.content_records),
      ),
    );
  }
}
