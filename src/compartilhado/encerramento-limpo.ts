import type { INestApplicationContext } from '@nestjs/common';

/**
 * Encerramento por SIGTERM/SIGINT (RNF12): fecha a aplicação (os consumidores esperam o job em
 * andamento por até 30 s, ver `fecharWorker`) e sai com código 0, em vez de se matar com o sinal.
 */
export function ligarEncerramentoLimpo(app: INestApplicationContext): void {
  app.enableShutdownHooks(['SIGTERM', 'SIGINT'], { useProcessExit: true });
}
