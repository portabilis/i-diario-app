import { Storage } from '@ionic/storage-angular';
import { firstValueFrom, of } from 'rxjs';
import { StorageService } from '../storage.service';
import { DailyFrequencyStudentsSynchronizer } from './daily_frequency_students_synchronizer';

describe('DailyFrequencyStudentsSynchronizer', () => {
  const mark = {
    present: false,
    userId: 1,
    classroomId: 10,
    disciplineId: 5,
    studentId: 100,
    classNumber: '1',
    frequencyDate: '2026-03-02',
  };

  it('sends the latest mark of each student, class, discipline and date', async () => {
    const http = { post: jasmine.createSpy('post').and.returnValue(of({})) };
    const api = { getDailyFrequencyStudentsUpdateOrCreateUrl: () => 'url' };
    const device = { get: async () => [], set: async () => {} };
    const storage = new StorageService(device as unknown as Storage);
    const auth = { currentUser: () => of({ teacher_id: 7 }) };
    const others = [
      { ...mark, classroomId: 11 },
      { ...mark, disciplineId: 6 },
      { ...mark, studentId: 101 },
      { ...mark, classNumber: '2' },
      { ...mark, frequencyDate: '2026-03-03' },
    ];

    await firstValueFrom(
      new DailyFrequencyStudentsSynchronizer(
        http as any,
        api as any,
        storage,
        auth as any,
      ).sync([mark, ...others, { ...mark, present: true }]),
    );

    const sent = http.post.calls.allArgs().map(([, body]) => body);
    expect(sent.length).toBe(others.length + 1);
    expect(sent.filter((body) => body.present)).toEqual([
      {
        present: true,
        user_id: 1,
        classroom_id: 10,
        discipline_id: 5,
        student_id: 100,
        class_number: '1',
        frequency_date: '2026-03-02',
        teacher_id: 7,
      },
    ]);
  });
});
