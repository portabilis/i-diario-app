// Erro com mensagem escrita para o professor: a sincronização mostra o texto
// como está. Qualquer outra falha, do servidor, da conexão ou do código,
// mostra a mensagem genérica, e o detalhe técnico fica só no log.
export class SyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncError';
  }
}

export const SYNC_FAILED_MESSAGE =
  'Não foi possível sincronizar. Tente novamente em alguns instantes.';

export function syncErrorMessage(error: unknown): string {
  if (error instanceof SyncError) {
    return error.message;
  }

  return SYNC_FAILED_MESSAGE;
}
