import { WorkerHost } from '@nestjs/bullmq';
import type {
  BeforeApplicationShutdown,
  OnApplicationBootstrap,
} from '@nestjs/common';

import { comTempoLimite } from '../tempo/com-tempo-limite';
import {
  agendarVarredura,
  type FilaVarredura,
  type VarreduraRepetida,
} from './filas';

const LIMITE_CONEXAO_MS = 1000;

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

/**
 * Base dos consumidores que registram uma varredura repetida ao subir e fecham o worker sem
 * travar o desligamento quando o Redis estiver fora do ar.
 */
export abstract class ConsumidorComVarredura
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private workerIniciado: WorkerFechavel | undefined;

  constructor(
    private readonly filaVarredura: FilaVarredura,
    private readonly agendaVarredura: VarreduraRepetida,
  ) {
    super();
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
    agendarVarredura(this.filaVarredura, this.agendaVarredura);
  }

  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
