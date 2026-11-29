import { Processor, WorkerHost } from '@nestjs/bullmq';
import type {
  BeforeApplicationShutdown,
  OnApplicationBootstrap,
} from '@nestjs/common';
import type { Job } from 'bullmq';

import {
  fecharWorker,
  type WorkerFechavel,
} from '../../../../compartilhado/filas/fechar-worker';
import { FILA_WEBHOOKS_ASSINATURA } from '../../../../compartilhado/filas/filas';
import { ProcessarNotificacaoAssinatura } from '../../aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import type { NotificacaoAssinatura } from '../../aplicacao/portas/cobranca-assinatura.porta';

const LIMITE_CONEXAO_MS = 1000;

/**
 * Consumidor da fila `webhooks-assinatura` (seção 11.41): job `notificacao-assinatura`. Mercado Pago
 * fora lança, e o BullMQ repete o job (RNF02).
 */
@Processor(FILA_WEBHOOKS_ASSINATURA)
export class ConsumidorWebhooksAssinatura
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private workerIniciado: WorkerFechavel | undefined;

  constructor(private readonly processar: ProcessarNotificacaoAssinatura) {
    super();
  }

  process(job: Job<NotificacaoAssinatura>): Promise<void> {
    return this.processar.executar(job.data);
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
