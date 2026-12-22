import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { UnitiesService } from '../unities';
import { User } from '../../data/user.interface';
import { Unity } from '../../data/unity.interface';

@Injectable()
export class UnitiesPersisterService {
  constructor(private unities: UnitiesService) {}

  fetch(user: User): Observable<Unity[]> {
    return this.unities.getOnlineUnities(user.teacher_id);
  }
}
