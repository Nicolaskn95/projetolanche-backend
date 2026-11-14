import { comTempoLimite } from '../tempo/com-tempo-limite';

/** O que o fechamento usa do Worker do BullMQ. */
export interface WorkerFechavel {
  waitUntilReady(): Promise<unknown>;
  close(forcar: boolean): Promise<void>;
}

/**
 * Fecha o worker sem travar o desligamento da aplicação: com o Redis acessível, espera os jobs
 * em andamento; fora do ar, o fechamento normal do BullMQ esperaria a conexão para sempre, então
 * fecha à força (o job interrompido volta à fila quando o Redis voltar).
 */
export async function fecharWorker(
  worker: WorkerFechavel | undefined,
  limiteMs: number,
): Promise<void> {
  // Aplicação fechada antes de iniciar (sem onApplicationBootstrap): não há worker.
  if (worker === undefined) return;
  const conectado = await comTempoLimite(
    worker.waitUntilReady(),
    limiteMs,
  ).then(
    () => true,
    () => false,
  );
  await worker.close(!conectado);
}
