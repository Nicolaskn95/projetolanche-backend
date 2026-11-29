import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Inject,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Job } from 'bullmq';

import { fecharWorker, type WorkerFechavel } from '../filas/fechar-worker';
import { FILA_ENVIO_EMAIL } from '../filas/filas';
import { ENVIO_EMAIL, type EnvioEmail } from './envio-email.porta';
import { MONTAGEM_EMAIL, type MontagemEmail } from './montagem-email.porta';

/** Espera pela conexão com o Redis no desligamento. */
const LIMITE_CONEXAO_MS = 1000;

/**
 * Consumidor da fila `envio-email`: a `MontagemEmail` dá a mensagem de cada job e o envio é o mesmo
 * para qualquer job. Se o envio falhar, o erro devolve o job à fila para nova tentativa. Registrado
 * pelo módulo que fornece a montagem (autenticacao), porque um job (`aviso-assinatura`) lê o
 * e-mail do lojista na hora (seção 11.37).
 */
@Processor(FILA_ENVIO_EMAIL)
export class ConsumidorEnvioEmail
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  /** O worker só existe depois que o BullModule o registra, no início da aplicação. */
  private workerIniciado: WorkerFechavel | undefined;

  constructor(
    @Inject(ENVIO_EMAIL) private readonly envioEmail: EnvioEmail,
    @Inject(MONTAGEM_EMAIL) private readonly montagem: MontagemEmail,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const mensagem = await this.montagem.montar(job.name, job.data);
    if (mensagem !== null) await this.envioEmail.enviar(mensagem);
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  /** Antes do fechamento sem força que o BullModule faz, que trava com o Redis fora do ar. */
  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
