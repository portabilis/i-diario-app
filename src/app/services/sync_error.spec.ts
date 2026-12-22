import { HttpErrorResponse } from '@angular/common/http';
import { SYNC_FAILED_MESSAGE, SyncError, syncErrorMessage } from './sync_error';

describe('syncErrorMessage', () => {
  it('shows the message written for the teacher', () => {
    expect(
      syncErrorMessage(
        new SyncError('Seu usuário não possui vínculo de professor.'),
      ),
    ).toBe('Seu usuário não possui vínculo de professor.');
  });

  it('hides the technical message of an unexpected error', () => {
    const error = new TypeError(
      "Cannot read properties of undefined (reading 'data')",
    );

    expect(syncErrorMessage(error)).toBe(SYNC_FAILED_MESSAGE);
  });

  it('hides why the server or the connection failed', () => {
    [0, 500, 503].forEach((status) => {
      expect(syncErrorMessage(new HttpErrorResponse({ status }))).toBe(
        SYNC_FAILED_MESSAGE,
      );
    });
  });
});
